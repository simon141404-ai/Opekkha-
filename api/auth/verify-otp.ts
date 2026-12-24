import {
  EMAIL_REGEX,
  OTP_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_MS,
  buildCookie,
  clearCookie,
  clientIp,
  csrfOk,
  methodNotAllowed,
  newReaderSession,
  noStore,
  normalizeEmail,
  readCookie,
  readJson,
  readerProfile,
  setCookies,
  signSession,
  verifyOtpCookie,
} from '../_lib/auth.js';
import type { ApiRequest, ApiResponse } from '../_lib/auth.js';

const MAX_ATTEMPTS = 5;
const attempts = new Map<string, number>();

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  noStore(res);
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!csrfOk(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }

  const body = await readJson(req);
  const email = normalizeEmail(body.email);
  const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
  if (!EMAIL_REGEX.test(email) || code.length !== 6) {
    res.status(400).json({ error: 'Please enter a valid 6-digit code.' });
    return;
  }

  const ip = clientIp(req);
  const used = attempts.get(ip) || 0;
  if (used >= MAX_ATTEMPTS) {
    res.status(429).json({ error: 'Too many invalid attempts. Please request a new code.' });
    return;
  }

  const result = verifyOtpCookie(readCookie(req, OTP_COOKIE), email, code);
  if (result !== 'ok') {
    attempts.set(ip, used + 1);
    const remaining = MAX_ATTEMPTS - (used + 1);
    const error =
      result === 'expired'
        ? 'This code has expired. Please request a new one.'
        : result === 'missing'
          ? 'No active code found. Please request a new code.'
          : remaining > 0
            ? `Incorrect code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
            : 'Too many invalid attempts. Please request a new code.';
    res.status(result === 'expired' || result === 'missing' ? 400 : 401).json({ error });
    return;
  }

  attempts.delete(ip);
  const session = newReaderSession(email);
  setCookies(res, [
    clearCookie(req, OTP_COOKIE),
    buildCookie(req, SESSION_COOKIE, signSession(session), Math.floor(SESSION_TTL_MS / 1000)),
  ]);
  res.status(200).json({ ok: true, user: readerProfile(session) });
}
