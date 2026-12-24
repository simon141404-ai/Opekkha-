import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import nodemailer from 'nodemailer';
import { createServer as createViteServer } from 'vite';
import { handleTts } from './api/_lib/tts.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE = 'opekkha_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const OTP_TTL_MS = 5 * 60 * 1000; // 5 minutes
const OTP_COOLDOWN_MS = 30 * 1000; // 30 seconds between sends
const OTP_MAX_ATTEMPTS = 5;
const IP_WINDOW_MS = 15 * 60 * 1000;
const IP_MAX_SENDS = 10;

// Ephemeral in-memory fallback signing secret when SESSION_SECRET env var is unset
const SIGNING_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

interface OtpRecord {
  hash: string;
  expiresAt: number;
  lastSentAt: number;
  attempts: number;
  demo: boolean;
}

interface SessionPayload {
  uid: string;
  email: string;
  displayName: string;
  provider: 'email-otp';
  role: 'reader';
  exp: number;
}

const otpStore = new Map<string, OtpRecord>();
const ipSendLog = new Map<string, number[]>();
const recentDeliveryFailures = new Map<string, number>();
const DELIVERY_FAILURE_WINDOW_MS = 5 * 60 * 1000;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().slice(0, 254);
}

function hmacDigest(value: string): string {
  return crypto.createHmac('sha256', SIGNING_SECRET).update(value).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signSessionToken(payload: SessionPayload): string {
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

function verifySessionToken(token: string | undefined): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(data)
    .digest('base64url');
  if (!safeEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed || parsed.provider !== 'email-otp' || parsed.role !== 'reader') return null;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getEmailProvider(): 'resend' | 'smtp' | 'none' {
  if (process.env.RESEND_API_KEY?.trim()) return 'resend';
  if (
    process.env.SMTP_HOST?.trim() &&
    process.env.SMTP_USER?.trim() &&
    process.env.SMTP_PASS?.trim()
  ) {
    return 'smtp';
  }
  return 'none';
}

function buildOtpEmailHtml(code: string): string {
  const safeCode = code.replace(/\D/g, '').slice(0, 6);
  return `<!DOCTYPE html>
<html lang="en">
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background:#f5f7f6; margin:0; padding:32px 16px;">
  <div style="max-width:420px; margin:0 auto; background:#ffffff; border:1px solid #d7e5dd; border-radius:16px; padding:28px;">
    <h2 style="margin:0 0 8px; color:#1f2937; font-size:20px;">Your sign-in code</h2>
    <p style="margin:0 0 20px; color:#6b7280; font-size:14px; line-height:1.5;">
      Enter this 6-digit verification code to sign in to অপেক্ষা (Opekkha). This code expires in 5 minutes.
    </p>
    <div style="background:#eef5f0; border:1px solid #cde0d3; border-radius:12px; padding:16px; text-align:center; letter-spacing:8px; font-size:28px; font-weight:700; color:#2e6b54;">
      ${safeCode}
    </div>
    <p style="margin:20px 0 0; color:#9ca3af; font-size:12px;">
      If you did not request this code, you can safely ignore this email.
    </p>
  </div>
</body>
</html>`;
}

class EmailDeliveryError extends Error {
  status: number;
  userMessage: string;
  constructor(message: string, status: number, userMessage: string) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.status = status;
    this.userMessage = userMessage;
  }
}

async function sendOtpEmail(to: string, code: string): Promise<void> {
  const provider = getEmailProvider();
  const from = process.env.EMAIL_FROM?.trim() || 'Opekkha <onboarding@resend.dev>';
  const html = buildOtpEmailHtml(code);
  const text = `Your Opekkha sign-in code is: ${code} (expires in 5 minutes).`;

  if (provider === 'resend') {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: `${code} is your sign-in code`,
        html,
        text,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) {
      let detail = '';
      try {
        const errBody = (await res.json()) as { message?: string; name?: string };
        detail = typeof errBody?.message === 'string' ? errBody.message.slice(0, 240) : '';
      } catch {
        // ignore unparseable error body
      }
      const lower = detail.toLowerCase();
      let userMessage = 'Could not send email right now. Please try again or use Google.';
      if (res.status === 401 || lower.includes('api key is invalid')) {
        userMessage =
          'Email service key is invalid or expired. Please continue with Google or use a demo code below.';
      } else if (
        res.status === 403 &&
        (lower.includes('only send testing emails') ||
          lower.includes('verify a domain') ||
          !process.env.EMAIL_FROM?.trim())
      ) {
        userMessage =
          'Email sender is not verified yet for this address. Add a verified EMAIL_FROM domain in secrets, continue with Google, or use a demo code below.';
      } else if (res.status === 422 || lower.includes('from')) {
        userMessage =
          'Sender address (EMAIL_FROM) is invalid or unverified. Please continue with Google or use a demo code below.';
      } else if (res.status === 429) {
        userMessage = 'Email service rate limit reached. Please wait a moment or continue with Google.';
      }
      throw new EmailDeliveryError(
        `Resend HTTP ${res.status}: ${detail || 'request failed'}`,
        res.status,
        userMessage
      );
    }
    return;
  }

  if (provider === 'smtp') {
    const port = Number(process.env.SMTP_PORT) || 587;
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      connectionTimeout: 10000,
      socketTimeout: 10000,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });
    await transporter.sendMail({
      from,
      to,
      subject: `${code} is your sign-in code`,
      html,
      text,
    });
    return;
  }

  throw new EmailDeliveryError(
    'No email provider configured.',
    503,
    'Email delivery is not configured yet. Please continue with Google or use a demo code below.'
  );
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').toLowerCase();
  const isSecure = proto === 'https' || req.secure;
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isSecure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'http').toLowerCase();
  const isSecure = proto === 'https' || req.secure;
  const attrs = [`${SESSION_COOKIE}=`, 'HttpOnly', 'Path=/', 'Max-Age=0'];
  if (isSecure) {
    attrs.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    attrs.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function checkCsrf(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }
  // Allow same-origin requests marked with X-Requested-With or matching Origin/Host
  const requestedWith = req.get('x-requested-with');
  if (requestedWith === 'fetch' || requestedWith === 'XMLHttpRequest') {
    next();
    return;
  }
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'Invalid request origin.' });
}

function checkIpRateLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (ipSendLog.get(ip) || []).filter((ts) => now - ts < IP_WINDOW_MS);
  if (recent.length >= IP_MAX_SENDS) return false;
  recent.push(now);
  ipSendLog.set(ip, recent);
  return true;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));
  app.use(cookieParser());

  // Health/config probe (never reveals secret values)
  app.get('/api/auth/config', (_req, res) => {
    const provider = getEmailProvider();
    const demoEnabled = process.env.OTP_DEMO_MODE !== 'false';
    res.json({
      emailConfigured: provider !== 'none',
      provider,
      senderConfigured: Boolean(process.env.EMAIL_FROM?.trim()),
      demoAvailable: demoEnabled && provider === 'none',
      demoFallbackAllowed: demoEnabled,
    });
  });

  // Step 1: Generate & send 6-digit OTP
  app.post('/api/auth/send-otp', checkCsrf, async (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const wantDemo = Boolean(req.body?.demoMode);
    const demoAllowed = process.env.OTP_DEMO_MODE !== 'false';

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }

    const ip = req.ip || 'unknown';
    if (!checkIpRateLimit(ip)) {
      res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
      return;
    }

    const existing = otpStore.get(email);
    const now = Date.now();
    // Allow immediate explicit demo fallback right after a failed email delivery attempt
    if (existing && now - existing.lastSentAt < OTP_COOLDOWN_MS && !(wantDemo && demoAllowed && !existing.demo)) {
      const waitSec = Math.ceil((OTP_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
      res.status(429).json({ error: `Please wait ${waitSec}s before requesting another code.` });
      return;
    }

    const provider = getEmailProvider();
    const failedRecently =
      (recentDeliveryFailures.get(email) || 0) > now - DELIVERY_FAILURE_WINDOW_MS;
    const useDemo = wantDemo && demoAllowed && (provider === 'none' || failedRecently);

    if (wantDemo && provider !== 'none' && !failedRecently) {
      res.status(403).json({
        error: 'Please request the verification code via email first.',
        canUseDemo: false,
      });
      return;
    }

    if (provider === 'none' && !useDemo) {
      res.status(503).json({
        error:
          'Email delivery is not configured yet. Add RESEND_API_KEY or SMTP settings in secrets, continue with Google, or use a demo code below.',
        needsConfig: true,
        canUseDemo: demoAllowed,
      });
      return;
    }

    const code = String(crypto.randomInt(100000, 1000000));
    otpStore.set(email, {
      hash: hmacDigest(`${email}:${code}`),
      expiresAt: now + OTP_TTL_MS,
      lastSentAt: now,
      attempts: 0,
      demo: useDemo,
    });

    if (provider !== 'none' && !useDemo) {
      try {
        await sendOtpEmail(email, code);
        recentDeliveryFailures.delete(email);
      } catch (err) {
        otpStore.delete(email);
        if (demoAllowed) {
          recentDeliveryFailures.set(email, now);
        }
        const msg = err instanceof Error ? err.message : 'Unknown error';
        const isTimeout =
          err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
        const userMessage =
          err instanceof EmailDeliveryError
            ? err.userMessage
            : isTimeout
              ? 'Email server timed out. Please continue with Google or use a demo code below.'
              : 'Could not reach the email service right now. Please continue with Google or use a demo code below.';
        console.error('OTP email error:', msg);
        res.status(502).json({
          error: userMessage,
          canUseDemo: demoAllowed,
        });
        return;
      }
      res.json({ ok: true, demoMode: false, expiresInSec: Math.floor(OTP_TTL_MS / 1000) });
      return;
    }

    recentDeliveryFailures.delete(email);
    // Explicit Demo Mode fallback (never grants admin privileges; role stays strictly 'reader')
    res.json({
      ok: true,
      demoMode: true,
      demoCode: code,
      expiresInSec: Math.floor(OTP_TTL_MS / 1000),
    });
  });

  // Step 2: Verify 6-digit OTP and issue signed HttpOnly session cookie
  app.post('/api/auth/verify-otp', checkCsrf, (req, res) => {
    const email = normalizeEmail(req.body?.email);
    const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\D/g, '') : '';

    if (!EMAIL_REGEX.test(email) || code.length !== 6) {
      res.status(400).json({ error: 'Please enter a valid 6-digit code.' });
      return;
    }

    const record = otpStore.get(email);
    if (!record) {
      res.status(400).json({ error: 'No active code found. Please request a new code.' });
      return;
    }
    if (Date.now() > record.expiresAt) {
      otpStore.delete(email);
      res.status(400).json({ error: 'This code has expired. Please request a new one.' });
      return;
    }
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      otpStore.delete(email);
      res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
      return;
    }

    const candidateHash = hmacDigest(`${email}:${code}`);
    if (!safeEqual(candidateHash, record.hash)) {
      record.attempts += 1;
      const remaining = OTP_MAX_ATTEMPTS - record.attempts;
      res.status(401).json({
        error:
          remaining > 0
            ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many invalid attempts. Please request a new code.',
      });
      return;
    }

    // Consume OTP immediately (one-time use)
    otpStore.delete(email);

    const displayName = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
    const uid = `otp_${crypto.createHash('sha256').update(email).digest('hex').slice(0, 24)}`;
    const session: SessionPayload = {
      uid,
      email,
      displayName: displayName || 'Reader',
      provider: 'email-otp',
      role: 'reader', // Never grants admin privileges; Admin stays strictly locked to verified Google Sign-In
      exp: Date.now() + SESSION_TTL_MS,
    };

    const token = signSessionToken(session);
    setSessionCookie(req, res, token);

    res.json({
      ok: true,
      user: {
        uid: session.uid,
        email: session.email,
        displayName: session.displayName,
        provider: session.provider,
        role: session.role,
      },
    });
  });

  // Restore verified OTP session on page reload
  app.get('/api/auth/session', (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE] as string | undefined;
    const session = verifySessionToken(token);
    if (!session) {
      res.json({ user: null });
      return;
    }
    res.json({
      user: {
        uid: session.uid,
        email: session.email,
        displayName: session.displayName,
        provider: session.provider,
        role: session.role,
      },
    });
  });

  // Clear OTP session cookie
  app.post('/api/auth/logout', checkCsrf, (req, res) => {
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Article reader fallback voice: same handler Vercel runs from api/tts.ts
  app.get('/api/tts', (req, res) => {
    void handleTts(req, res);
  });

  // Periodically purge expired OTP records and IP rate-limit windows
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of otpStore.entries()) {
      if (now > v.expiresAt) otpStore.delete(k);
    }
    for (const [ip, timestamps] of ipSendLog.entries()) {
      const recent = timestamps.filter((ts) => now - ts < IP_WINDOW_MS);
      if (recent.length === 0) ipSendLog.delete(ip);
      else ipSendLog.set(ip, recent);
    }
    for (const [em, ts] of recentDeliveryFailures.entries()) {
      if (now - ts > DELIVERY_FAILURE_WINDOW_MS) recentDeliveryFailures.delete(em);
    }
  }, 60 * 1000).unref();

  // Mount Vite middleware in dev or static build in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT} (email provider: ${getEmailProvider()})`);
  });
}

void startServer();
