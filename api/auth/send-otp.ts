import crypto from 'node:crypto';
import {
  EMAIL_REGEX,
  OTP_COOKIE,
  OTP_TTL_MS,
  EmailDeliveryError,
  buildCookie,
  clientIp,
  csrfOk,
  demoAllowed,
  emailProvider,
  methodNotAllowed,
  noStore,
  normalizeEmail,
  readJson,
  sendOtpEmail,
  setCookies,
  signOtpCookie,
} from '../_lib/auth.js';
import type { ApiRequest, ApiResponse } from '../_lib/auth.js';

const WINDOW_MS = 15 * 60 * 1000;
const MAX_SENDS = 10;
const COOLDOWN_MS = 30 * 1000;
const sendLog = new Map<string, number[]>();

function allowedByRateLimit(ip: string): boolean {
  const now = Date.now();
  const recent = (sendLog.get(ip) || []).filter((ts) => now - ts < WINDOW_MS);
  if (recent.length >= MAX_SENDS) return false;
  if (recent.length > 0 && now - recent[recent.length - 1] < COOLDOWN_MS) return false;
  recent.push(now);
  sendLog.set(ip, recent);
  return true;
}

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  noStore(res);
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!csrfOk(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const body = await readJson(req);
  const email = normalizeEmail(body.email);
  if (!EMAIL_REGEX.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const demo = demoAllowed();
  const wantsDemo = Boolean(body.demoMode);
  const provider = emailProvider();
  const useDemo = wantsDemo && demo;

  if (provider === 'none' && !useDemo) {
    res.status(503).json({
      error:
        'Email delivery is not configured yet. Add RESEND_API_KEY or SMTP settings, continue with Google, or use a demo code.',
      needsConfig: true,
      canUseDemo: demo,
    });
    return;
  }

  if (!allowedByRateLimit(clientIp(req))) {
    res.status(429).json({ error: 'Too many requests. Please wait a few minutes and try again.' });
    return;
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const exp = Date.now() + OTP_TTL_MS;
  const otpCookie = buildCookie(req, OTP_COOKIE, signOtpCookie(email, code, exp), Math.floor(OTP_TTL_MS / 1000));

  if (useDemo) {
    setCookies(res, [otpCookie]);
    res.status(200).json({ ok: true, demoMode: true, demoCode: code, expiresInSec: Math.floor(OTP_TTL_MS / 1000) });
    return;
  }

  try {
    await sendOtpEmail(email, code);
  } catch (err) {
    const message =
      err instanceof EmailDeliveryError
        ? err.userMessage
        : 'Could not reach the email service right now. Please continue with Google or use a demo code.';
    console.error('OTP email error:', err instanceof Error ? err.message : err);
    res.status(502).json({ error: message, canUseDemo: demo });
    return;
  }

  setCookies(res, [otpCookie]);
  res.status(200).json({ ok: true, demoMode: false, expiresInSec: Math.floor(OTP_TTL_MS / 1000) });
}
