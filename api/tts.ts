import { handleTts } from './_lib/tts.js';
import type { TtsRequest, TtsResponse } from './_lib/tts.js';

export default function handler(req: TtsRequest, res: TtsResponse): Promise<void> {
  return handleTts(req, res);
}
