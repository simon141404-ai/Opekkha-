/**
 * Language detection and voice resolution for the article audio reader.
 *
 * The reader must work for Bangla, English and anything else a CMS entry may
 * contain, on browsers that load voices lazily (Chrome) or not at all
 * (Firefox on Linux, older mobile browsers).
 */

export interface DetectedLanguage {
  /** BCP-47 tag handed to SpeechSynthesisUtterance.lang, e.g. `bn-BD`. */
  code: string;
  /** Primary subtag, e.g. `bn`. */
  base: string;
  /** Bengali name shown in the player UI. */
  label: string;
  /** Latin name, used to match voice names when langs are missing. */
  englishName: string;
}

interface ScriptRule {
  code: string;
  base: string;
  label: string;
  englishName: string;
  test: RegExp;
  voiceHint: RegExp;
}

const DEFAULT_LANGUAGE: DetectedLanguage = {
  code: 'bn-BD',
  base: 'bn',
  label: 'বাংলা',
  englishName: 'Bangla',
};

const SCRIPTS: ScriptRule[] = [
  { code: 'bn-BD', base: 'bn', label: 'বাংলা', englishName: 'Bangla', test: /[\u0980-\u09FF]/, voiceHint: /bengali|bangla|bangladesh/i },
  { code: 'hi-IN', base: 'hi', label: 'হিন্দি', englishName: 'Hindi', test: /[\u0900-\u097F]/, voiceHint: /hindi|devanagari/i },
  { code: 'ar-SA', base: 'ar', label: 'আরবি', englishName: 'Arabic', test: /[\u0600-\u06FF\u0750-\u077F]/, voiceHint: /arabic|العربية/i },
  { code: 'ur-PK', base: 'ur', label: 'উর্দু', englishName: 'Urdu', test: /[\u0679\u0688\u0691\u06BA\u06BE\u06C1\u06D2]/, voiceHint: /urdu/i },
  { code: 'he-IL', base: 'he', label: 'হিব্রু', englishName: 'Hebrew', test: /[\u0590-\u05FF]/, voiceHint: /hebrew/i },
  { code: 'ta-IN', base: 'ta', label: 'তামিল', englishName: 'Tamil', test: /[\u0B80-\u0BFF]/, voiceHint: /tamil/i },
  { code: 'te-IN', base: 'te', label: 'তেলুগু', englishName: 'Telugu', test: /[\u0C00-\u0C7F]/, voiceHint: /telugu/i },
  { code: 'kn-IN', base: 'kn', label: 'কন্নড়', englishName: 'Kannada', test: /[\u0C80-\u0CFF]/, voiceHint: /kannada/i },
  { code: 'ml-IN', base: 'ml', label: 'মালায়ালাম', englishName: 'Malayalam', test: /[\u0D00-\u0D7F]/, voiceHint: /malayalam/i },
  { code: 'gu-IN', base: 'gu', label: 'গুজরাটি', englishName: 'Gujarati', test: /[\u0A80-\u0AFF]/, voiceHint: /gujarati/i },
  { code: 'pa-IN', base: 'pa', label: 'পাঞ্জাবি', englishName: 'Punjabi', test: /[\u0A00-\u0A7F]/, voiceHint: /punjabi|gurmukhi/i },
  { code: 'or-IN', base: 'or', label: 'ওড়িয়া', englishName: 'Odia', test: /[\u0B00-\u0B7F]/, voiceHint: /odia|oriya/i },
  { code: 'si-LK', base: 'si', label: 'সিংহলি', englishName: 'Sinhala', test: /[\u0D80-\u0DFF]/, voiceHint: /sinhala/i },
  { code: 'th-TH', base: 'th', label: 'থাই', englishName: 'Thai', test: /[\u0E00-\u0E7F]/, voiceHint: /thai/i },
  { code: 'ru-RU', base: 'ru', label: 'রুশ', englishName: 'Russian', test: /[\u0400-\u04FF]/, voiceHint: /russian/i },
  { code: 'el-GR', base: 'el', label: 'গ্রিক', englishName: 'Greek', test: /[\u0370-\u03FF]/, voiceHint: /greek/i },
  { code: 'ka-GE', base: 'ka', label: 'জর্জিয়ান', englishName: 'Georgian', test: /[\u10A0-\u10FF]/, voiceHint: /georgian/i },
  { code: 'hy-AM', base: 'hy', label: 'আর্মেনিয়ান', englishName: 'Armenian', test: /[\u0530-\u058F]/, voiceHint: /armenian/i },
  { code: 'zh-CN', base: 'zh', label: 'চীনা', englishName: 'Chinese', test: /[\u4E00-\u9FFF]/, voiceHint: /chinese|mandarin/i },
  { code: 'ja-JP', base: 'ja', label: 'জাপানি', englishName: 'Japanese', test: /[\u3040-\u30FF]/, voiceHint: /japanese/i },
  { code: 'ko-KR', base: 'ko', label: 'কোরিয়ান', englishName: 'Korean', test: /[\uAC00-\uD7AF]/, voiceHint: /korean/i },
];

const LATIN_LANGUAGE: DetectedLanguage = {
  code: 'en-US',
  base: 'en',
  label: 'ইংরেজি',
  englishName: 'English',
};

const LATIN_LETTER = /[A-Za-z\u00C0-\u024F]/;

/** Bengali display name for a BCP-47 tag, falling back to the tag itself. */
export function languageLabel(code: string): string {
  const base = code.toLowerCase().split('-')[0];
  const known = SCRIPTS.find((rule) => rule.base === base);
  if (known) return known.label;
  if (base === 'en') return LATIN_LANGUAGE.label;
  return code;
}

export function languageEnglishName(code: string): string {
  const base = code.toLowerCase().split('-')[0];
  const known = SCRIPTS.find((rule) => rule.base === base);
  if (known) return known.englishName;
  if (base === 'en') return LATIN_LANGUAGE.englishName;
  return code;
}

/**
 * Pick the language of a sample by counting letters per script.
 * Bangla, Hindi, Arabic and friends win on their own script; Latin text is
 * treated as English because that is what the overwhelming majority of our
 * Latin-script content is.
 */
export function detectLanguage(sample: string): DetectedLanguage {
  const text = (sample || '').replace(/<[^>]+>/g, ' ');
  if (!text.trim()) return DEFAULT_LANGUAGE;

  let latin = 0;
  const counts = new Map<string, number>();
  for (const char of text) {
    if (LATIN_LETTER.test(char)) {
      latin += 1;
      continue;
    }
    if (char.charCodeAt(0) < 0x0370) continue;
    for (const rule of SCRIPTS) {
      if (rule.test.test(char)) {
        counts.set(rule.code, (counts.get(rule.code) || 0) + 1);
        break;
      }
    }
  }

  let winner: ScriptRule | null = null;
  let winnerCount = 0;
  for (const rule of SCRIPTS) {
    const count = counts.get(rule.code) || 0;
    if (count > winnerCount) {
      winner = rule;
      winnerCount = count;
    }
  }

  if (winner && winnerCount >= Math.max(3, latin * 0.2)) {
    return {
      code: winner.code,
      base: winner.base,
      label: winner.label,
      englishName: winner.englishName,
    };
  }
  if (latin > 0) return LATIN_LANGUAGE;
  return winner
    ? { code: winner.code, base: winner.base, label: winner.label, englishName: winner.englishName }
    : DEFAULT_LANGUAGE;
}

function scoreVoice(voice: SpeechSynthesisVoice, language: DetectedLanguage): number {
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  const base = language.base;
  let score = 0;
  if (lang === language.code.toLowerCase()) score = 100;
  else if (lang.startsWith(`${base}-`)) score = 70;
  else if (lang === base) score = 60;
  else if (!lang && new RegExp(language.englishName, 'i').test(voice.name)) score = 30;
  else if (new RegExp(`\\b${language.englishName}\\b`, 'i').test(voice.name)) score = 25;
  if (score && voice.localService) score += 4;
  if (score && voice.default) score += 2;
  return score;
}

export interface RankedVoices {
  /** Voices for the detected language, best first. */
  matching: SpeechSynthesisVoice[];
  /** Everything else, so the reader still works if the user prefers another. */
  others: SpeechSynthesisVoice[];
  best: SpeechSynthesisVoice | null;
}

export function rankVoices(voices: SpeechSynthesisVoice[], language: DetectedLanguage): RankedVoices {
  const scored = voices.map((voice) => ({ voice, score: scoreVoice(voice, language) }));
  const matching = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.voice.name.localeCompare(b.voice.name))
    .map((item) => item.voice);
  const others = scored
    .filter((item) => item.score === 0)
    .sort((a, b) => a.voice.lang.localeCompare(b.voice.lang) || a.voice.name.localeCompare(b.voice.name))
    .map((item) => item.voice);
  return { matching, others, best: matching[0] || null };
}

/**
 * `getVoices()` is empty until the engine finishes loading, and Chrome only
 * fires `voiceschanged` on some platforms. Resolve on whichever comes first:
 * a non-empty list, the event, or the 5s polling deadline.
 */
export function loadVoices(timeoutMs = 5000, intervalMs = 300): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return Promise.resolve([]);
  const synth = window.speechSynthesis;
  const current = () => {
    try {
      return synth.getVoices() || [];
    } catch {
      return [];
    }
  };
  const ready = current();
  if (ready.length > 0) return Promise.resolve(ready);

  return new Promise((resolve) => {
    let settled = false;
    let poll = 0;
    let deadline = 0;

    const finish = (list: SpeechSynthesisVoice[]) => {
      if (settled) return;
      settled = true;
      window.clearInterval(poll);
      window.clearTimeout(deadline);
      synth.removeEventListener?.('voiceschanged', check);
      if (synth.onvoiceschanged === check) synth.onvoiceschanged = null;
      resolve(list);
    };

    function check() {
      const list = current();
      if (list.length > 0) finish(list);
    }

    if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', check);
    else synth.onvoiceschanged = check;

    poll = window.setInterval(check, intervalMs);
    deadline = window.setTimeout(() => finish(current()), timeoutMs);
  });
}
