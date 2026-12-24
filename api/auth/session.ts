import { SESSION_COOKIE, methodNotAllowed, noStore, readCookie, readerProfile, verifySession } from '../_lib/auth.js';
import type { ApiRequest, ApiResponse } from '../_lib/auth.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  noStore(res);
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  const session = verifySession(readCookie(req, SESSION_COOKIE));
  res.status(200).json({ user: session ? readerProfile(session) : null });
}
