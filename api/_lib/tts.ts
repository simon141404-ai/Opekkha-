/**
 * Server-side text-to-speech proxy used when a browser has no local voice for
 * the article language (Firefox, Linux desktops, many mobile browsers).
 *
 * The audio comes from Google Translate's public read-aloud endpoint, which
 * covers Bangla, English, Hindi, Arabic and ~60 other locales without an API
 * key. Requests are small (<= 190 characters) because the reader already
 * splits the article into sentence-sized chunks.
 */

export interface TtsRequest {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}

export interface TtsResponse {
  status: (code: number) => TtsResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string | string[]) => void;
  end: (body?: unknown) => void;
}

export const MAX_TTS_CHARS = 190;

const GOOGLE_HOSTS = [
  'https://translate.google.com/translate_tts',
  'https://translate.googleapis.com/translate_tts',
];

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

function first(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] || '';
  return typeof value === 'string' ? value : '';
}

/** `bn-BD` -> `bn`; unknown or empty values fall back to English. */
export function providerLanguage(raw: string): string {
  const primary = raw.trim().toLowerCase().split(/[-_]/)[0];
  return /^[a-z]{2,3}$/.test(primary) ? primary : 'en';
}

export function cleanText(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function queryFromUrl(url: string): Record<string, string> {
  const out: Record<string, string> = {};
  const index = url.indexOf('?');
  if (index < 0) return out;
  for (const pair of url.slice(index + 1).split('&')) {
    if (!pair) continue;
    const [key, value = ''] = pair.split('=');
    try {
      out[decodeURIComponent(key)] = decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
      out[key] = value;
    }
  }
  return out;
}

async function fetchAudio(lang: string, text: string): Promise<Buffer | null> {
  for (const host of GOOGLE_HOSTS) {
    const url = `${host}?ie=UTF-8&client=tw-ob&ttsspeed=1&tl=${encodeURIComponent(lang)}&q=${encodeURIComponent(text)}`;
    try {
      const response = await fetch(url, {
        headers: {
          'User-Agent': BROWSER_UA,
          Referer: 'https://translate.google.com/',
          Accept: 'audio/mpeg,*/*',
        },
        signal: AbortSignal.timeout(9000),
      });
      if (!response.ok) continue;
      const type = response.headers.get('content-type') || '';
      if (!type.includes('audio')) continue;
      const buffer = Buffer.from(await response.arrayBuffer());
      if (buffer.byteLength > 512) return buffer;
    } catch {
      // try the next host
    }
  }
  return null;
}

export async function handleTts(req: TtsRequest, res: TtsResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method && req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }

  const params = { ...queryFromUrl(req.url || ''), ...(req.query as Record<string, string>) };
  const text = cleanText(first(params.text));
  const lang = providerLanguage(first(params.lang) || 'en');

  if (!text) {
    res.status(400).json({ error: 'missing_text' });
    return;
  }
  if (text.length > MAX_TTS_CHARS) {
    res.status(413).json({ error: 'text_too_long', max: MAX_TTS_CHARS });
    return;
  }

  const audio = await fetchAudio(lang, text);
  if (!audio) {
    res.status(502).json({ error: 'tts_unavailable' });
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', String(audio.byteLength));
  // Chunk text is part of the URL, so a long cache makes replays instant.
  res.setHeader('Cache-Control', 'public, max-age=604800, s-maxage=604800, immutable');
  res.end(audio);
}
