import { SESSION_COOKIE, clearCookie, csrfOk, methodNotAllowed, noStore, setCookies } from '../_lib/auth.js';
import type { ApiRequest, ApiResponse } from '../_lib/auth.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  noStore(res);
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST']);
  if (!csrfOk(req)) {
    res.status(403).json({ error: 'Invalid request origin.' });
    return;
  }
  setCookies(res, [clearCookie(req, SESSION_COOKIE)]);
  res.status(200).json({ ok: true });
}
