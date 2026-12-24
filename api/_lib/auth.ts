import crypto from 'node:crypto';

export const SESSION_COOKIE = 'opekkha_session';
export const OTP_COOKIE = 'opekkha_otp';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const OTP_TTL_MS = 5 * 60 * 1000;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ReaderSession {
  uid: string;
  email: string;
  displayName: string;
  provider: 'email-otp';
  role: 'reader';
  exp: number;
}

// Signatures are verified by whichever serverless instance answers the request,
// so the key must come from the environment rather than process memory.
function signingSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) throw new Error('SESSION_SECRET is not configured');
  return secret;
}

export function hmac(value: string): string {
  return crypto.createHmac('sha256', signingSecret()).update(value).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase().slice(0, 254) : '';
}

export function signSession(payload: ReaderSession): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  return `${data}.${hmac(data)}`;
}

export function verifySession(token: string | undefined): ReaderSession | null {
  if (!token) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;
  if (!safeEqual(sig, hmac(data))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as ReaderSession;
    if (!parsed || parsed.provider !== 'email-otp' || parsed.role !== 'reader') return null;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

// The pending code lives in an HttpOnly cookie instead of server memory, because
// send-otp and verify-otp may land on different serverless instances.
export function signOtpCookie(email: string, code: string, exp: number): string {
  const data = Buffer.from(`${email}|${exp}`, 'utf8').toString('base64url');
  return `${data}.${hmac(`${email}|${code}|${exp}`)}`;
}

export function verifyOtpCookie(
  token: string | undefined,
  email: string,
  code: string,
): 'ok' | 'expired' | 'invalid' | 'missing' {
  if (!token) return 'missing';
  const [data, sig] = token.split('.');
  if (!data || !sig) return 'missing';
  let decoded = '';
  try {
    decoded = Buffer.from(data, 'base64url').toString('utf8');
  } catch {
    return 'missing';
  }
  const [cookieEmail, expRaw] = decoded.split('|');
  const exp = Number(expRaw);
  if (!cookieEmail || !exp) return 'missing';
  if (cookieEmail !== email) return 'invalid';
  if (Date.now() > exp) return 'expired';
  return safeEqual(sig, hmac(`${email}|${code}|${exp}`)) ? 'ok' : 'invalid';
}

type ApiRequest = {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  on?: (event: string, cb: (chunk?: unknown) => void) => void;
};

type ApiResponse = {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  end: (body?: string) => void;
};

export function readCookie(req: ApiRequest, name: string): string | undefined {
  const raw = req.headers?.cookie;
  const header = Array.isArray(raw) ? raw.join('; ') : raw;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function headerValue(req: ApiRequest, name: string): string {
  const raw = req.headers?.[name];
  return (Array.isArray(raw) ? raw[0] : raw) || '';
}

function isSecureRequest(req: ApiRequest): boolean {
  return headerValue(req, 'x-forwarded-proto').split(',')[0].trim() === 'https';
}

export function buildCookie(req: ApiRequest, name: string, value: string, maxAgeSec: number): string {
  const attrs = [`${name}=${encodeURIComponent(value)}`, 'HttpOnly', 'Path=/', `Max-Age=${maxAgeSec}`];
  if (isSecureRequest(req)) attrs.push('Secure', 'SameSite=Lax');
  else attrs.push('SameSite=Lax');
  return attrs.join('; ');
}

export function setCookies(res: ApiResponse, cookies: string[]): void {
  // One header per cookie: browsers drop or mangle a comma-joined Set-Cookie.
  res.setHeader('Set-Cookie', cookies);
}

export function clearCookie(req: ApiRequest, name: string): string {
  return buildCookie(req, name, '', 0);
}

// Mirrors the dev server: fetch/XHR callers or same-origin callers only.
export function csrfOk(req: ApiRequest): boolean {
  const requestedWith = headerValue(req, 'x-requested-with');
  if (requestedWith === 'fetch' || requestedWith === 'XMLHttpRequest') return true;
  const origin = headerValue(req, 'origin');
  const host = headerValue(req, 'x-forwarded-host') || headerValue(req, 'host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function clientIp(req: ApiRequest): string {
  const forwarded = headerValue(req, 'x-forwarded-for');
  return forwarded.split(',')[0].trim() || headerValue(req, 'x-real-ip') || 'unknown';
}

export async function readJson(req: ApiRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (typeof req.on !== 'function') return {};
  const chunks: Buffer[] = [];
  await new Promise<void>((resolve, reject) => {
    req.on!('data', (chunk) => chunks.push(Buffer.from(chunk as Buffer)));
    req.on!('end', () => resolve());
    req.on!('error', reject);
  });
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function emailProvider(): 'resend' | 'smtp' | 'none' {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  if (process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return 'smtp';
  }
  return 'none';
}

export function demoAllowed(): boolean {
  return process.env.OTP_DEMO_MODE !== 'false';
}

function otpEmailHtml(code: string): string {
  const safeCode = code.replace(/\D/g, '').slice(0, 6);
  return `<!DOCTYPE html><html lang="en"><body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;background:#f5f7f6;margin:0;padding:32px 16px;">
  <div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #d7e5dd;border-radius:16px;padding:28px;">
    <h2 style="margin:0 0 8px;color:#1f2937;font-size:20px;">Your sign-in code</h2>
    <p style="margin:0 0 20px;color:#6b7280;font-size:14px;line-height:1.5;">Enter this 6-digit verification code to sign in to অপেক্ষা (Opekkha). This code expires in 5 minutes.</p>
    <div style="background:#eef5f0;border:1px solid #cde0d3;border-radius:12px;padding:16px;text-align:center;letter-spacing:8px;font-size:28px;font-weight:700;color:#2e6b54;">${safeCode}</div>
    <p style="margin:20px 0 0;color:#9ca3af;font-size:12px;">If you did not request this code, you can safely ignore this email.</p>
  </div></body></html>`;
}

export class EmailDeliveryError extends Error {
  userMessage: string;
  constructor(message: string, userMessage: string) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.userMessage = userMessage;
  }
}

export async function sendOtpEmail(to: string, code: string): Promise<void> {
  const provider = emailProvider();
  const from = process.env.EMAIL_FROM?.trim() || 'Opekkha <onboarding@resend.dev>';
  const text = `Your Opekkha sign-in code is: ${code} (expires in 5 minutes).`;

  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject: `${code} is your sign-in code`, html: otpEmailHtml(code), text }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return;
    let detail = '';
    try {
      const body = (await res.json()) as { message?: string };
      detail = typeof body?.message === 'string' ? body.message.slice(0, 240) : '';
    } catch {
      // ignore unparseable error bodies
    }
    const lower = detail.toLowerCase();
    let userMessage = 'Could not send email right now. Please try again or use Google.';
    if (res.status === 401 || lower.includes('api key is invalid')) {
      userMessage = 'Email service key is invalid or expired. Please continue with Google or use a demo code.';
    } else if (res.status === 403 || res.status === 422 || lower.includes('from')) {
      userMessage = 'Email sender is not verified yet. Please continue with Google or use a demo code.';
    } else if (res.status === 429) {
      userMessage = 'Email service rate limit reached. Please wait a moment or continue with Google.';
    }
    throw new EmailDeliveryError(`Resend HTTP ${res.status}: ${detail || 'request failed'}`, userMessage);
  }

  if (provider === 'smtp') {
    const { default: nodemailer } = await import('nodemailer');
    const port = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      connectionTimeout: 10000,
      socketTimeout: 10000,
      auth: { user: process.env.SMTP_USER!.trim(), pass: process.env.SMTP_PASS!.trim() },
    });
    await transporter.sendMail({ from, to, subject: `${code} is your sign-in code`, html: otpEmailHtml(code), text });
    return;
  }

  throw new EmailDeliveryError('No email provider configured.', 'Email delivery is not configured yet.');
}

export function readerProfile(session: ReaderSession) {
  return {
    uid: session.uid,
    email: session.email,
    displayName: session.displayName,
    provider: session.provider,
    role: session.role,
  };
}

export function newReaderSession(email: string): ReaderSession {
  const local = email.split('@')[0].replace(/[._-]+/g, ' ');
  const displayName = local.replace(/\b\w/g, (c) => c.toUpperCase()) || 'Reader';
  return {
    uid: `otp_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`,
    email,
    displayName,
    provider: 'email-otp',
    role: 'reader',
    exp: Date.now() + SESSION_TTL_MS,
  };
}

export function noStore(res: ApiResponse): void {
  res.setHeader('Cache-Control', 'no-store');
}

export function methodNotAllowed(res: ApiResponse, allowed: string[]): void {
  res.setHeader('Allow', allowed.join(', '));
  res.status(405).json({ error: 'Method not allowed.' });
}

export type { ApiRequest, ApiResponse };
