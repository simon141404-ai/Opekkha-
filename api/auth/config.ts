import { demoAllowed, emailProvider, methodNotAllowed, noStore } from '../_lib/auth.js';
import type { ApiRequest, ApiResponse } from '../_lib/auth.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  noStore(res);
  if (req.method !== 'GET') return methodNotAllowed(res, ['GET']);
  const provider = emailProvider();
  const demo = demoAllowed();
  res.status(200).json({
    emailConfigured: provider !== 'none',
    provider,
    senderConfigured: Boolean(process.env.EMAIL_FROM?.trim()),
    demoAvailable: demo && provider === 'none',
    demoFallbackAllowed: demo,
  });
}
