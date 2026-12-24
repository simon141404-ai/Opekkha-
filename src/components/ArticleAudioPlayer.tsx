import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronDown,
  Moon,
  Pause,
  Play,
  Printer,
  RotateCcw,
  RotateCw,
  Share2,
} from 'lucide-react';
import { toBnNum } from '../utils/helpers';
import { detectLanguage, languageEnglishName, languageLabel, loadVoices, rankVoices } from '../utils/ttsVoice';

const WORDS_PER_MINUTE = 130;
const SKIP_SECONDS = 15;
const RATES = [1, 1.25, 1.5, 2];
const CHUNK_CHARS = 170;

type PlayerStatus = 'idle' | 'playing' | 'paused' | 'ended';
type Engine = 'native' | 'server';

/** Dropdown value that forces the server proxy instead of a local voice. */
const SERVER_VOICE = '__server__';

/** Zero-length WAV used to unlock <audio> playback inside the first tap (iOS). */
const SILENT_WAV =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

function hasSpeech(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

const FALLBACK_THUMB = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="#1b5e43"/><stop offset="1" stop-color="#0f3d2c"/>' +
    '</linearGradient></defs><rect width="160" height="160" fill="url(#g)"/>' +
    '<text x="80" y="106" font-size="78" font-family="Georgia,serif" text-anchor="middle" fill="#e8f5ee">অ</text>' +
    '</svg>'
)}`;

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&hellip;/gi, '…')
    .replace(/&mdash;/gi, '—');
}

/** Turn a CMS body (HTML or markdown) into ordered, speakable blocks. */
function extractSpeakableBlocks(body: string): string[] {
  let text = body || '';
  if (/<\/?[a-z][^>]*>/i.test(text)) {
    text = text
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|h[1-6]|li|blockquote|figure|figcaption|section|article)>/gi, '\n\n')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ');
    text = decodeEntities(text);
  }
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((block) =>
      block
        .replace(/^#{1,6}\s*/gm, '')
        .replace(/^>\s?/gm, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/^\s*[-*+]\s+/gm, '')
        .replace(/[*_`~]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter((block) => block.length > 1);
}

/** Hard-split a long sentence so no chunk outgrows the server TTS limit. */
function splitLongText(text: string, max: number): string[] {
  if (text.length <= max) return [text];
  const parts: string[] = [];
  let buffer = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (buffer && (buffer + ' ' + word).length > max) {
      parts.push(buffer);
      buffer = word;
    } else {
      buffer = buffer ? `${buffer} ${word}` : word;
    }
  }
  if (buffer) parts.push(buffer);
  return parts;
}

/** Split blocks into sentence-sized chunks so seeking and rate changes stay snappy. */
function chunkBlocks(blocks: string[]): string[] {
  const chunks: string[] = [];
  for (const block of blocks) {
    const sentences = block.split(/(?<=[।!?])\s+/);
    let buffer = '';
    for (const sentence of sentences) {
      if (buffer && (buffer + ' ' + sentence).length > CHUNK_CHARS) {
        chunks.push(...splitLongText(buffer, CHUNK_CHARS));
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }
    if (buffer) chunks.push(...splitLongText(buffer, CHUNK_CHARS));
  }
  return chunks;
}

function countWords(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  return words.length;
}

/** ২:৫৭ — Bangla digits, unpadded minutes. */
function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${toBnNum(Math.floor(total / 60))}:${toBnNum(String(total % 60).padStart(2, '0'))}`;
}

function formatRate(rate: number): string {
  const label = rate === 1 ? '১' : rate === 1.25 ? '১.২৫' : rate === 1.5 ? '১.৫' : '২';
  return `${label}x`;
}

interface ArticleAudioPlayerProps {
  articleId: string;
  title: string;
  subtitle?: string;
  image?: string;
  body: string;
  saved: boolean;
  fontScaleLabel: string;
  onShare: () => void;
  onToggleBookmark: () => void;
  onCycleFontSize: () => void;
  onNotify?: (message: string) => void;
}

export const ArticleAudioPlayer: React.FC<ArticleAudioPlayerProps> = ({
  articleId,
  title,
  subtitle,
  image,
  body,
  saved,
  fontScaleLabel,
  onShare,
  onToggleBookmark,
  onCycleFontSize,
  onNotify,
}) => {
  const chunks = useMemo(() => {
    const blocks = extractSpeakableBlocks(body);
    return chunkBlocks([title, subtitle || '', ...blocks].filter(Boolean));
  }, [title, subtitle, body]);

  const { total, starts } = useMemo(() => {
    const offsets: number[] = [];
    let acc = 0;
    for (const chunk of chunks) {
      offsets.push(acc);
      acc += (countWords(chunk) / WORDS_PER_MINUTE) * 60;
    }
    return { total: Math.max(1, acc), starts: offsets };
  }, [chunks]);

  const language = useMemo(
    () => detectLanguage([title, subtitle || '', body].filter(Boolean).join('\n')),
    [title, subtitle, body]
  );

  const [status, setStatus] = useState<PlayerStatus>('idle');
  const [position, setPosition] = useState(0);
  const [rate, setRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [voiceURI, setVoiceURI] = useState('');
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepAtEnd, setSleepAtEnd] = useState(false);
  const [sleepLeft, setSleepLeft] = useState(0);
  const [thumbSrc, setThumbSrc] = useState(image || FALLBACK_THUMB);

  const ranked = useMemo(() => rankVoices(voices, language), [voices, language]);
  const selectedVoice = useMemo(
    () => voices.find((voice) => voice.voiceURI === voiceURI) || null,
    [voices, voiceURI]
  );
  // No local voice object means the server proxy reads the article instead.
  const engine: Engine = selectedVoice ? 'native' : 'server';

  const statusRef = useRef<PlayerStatus>('idle');
  const positionRef = useRef(0);
  const rateRef = useRef(1);
  const chunksRef = useRef(chunks);
  const startsRef = useRef(starts);
  const totalRef = useRef(total);
  const genRef = useRef(0);
  const resumeRef = useRef(false);
  const sleepAtEndRef = useRef(false);
  const startedRef = useRef(false);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const engineRef = useRef<Engine>('native');
  const languageRef = useRef(language);
  const pickedRef = useRef(false);
  const serverFailRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef(false);
  const cacheRef = useRef(new Map<string, string>());
  const inflightRef = useRef(new Map<string, Promise<string>>());

  chunksRef.current = chunks;
  startsRef.current = starts;
  totalRef.current = total;
  sleepAtEndRef.current = sleepAtEnd;
  voiceRef.current = selectedVoice;
  engineRef.current = engine;
  languageRef.current = language;

  const setStatusSafe = useCallback((next: PlayerStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const cancelSpeech = useCallback(() => {
    if (hasSpeech()) window.speechSynthesis.cancel();
  }, []);

  const stopAudio = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.onended = null;
    audio.ontimeupdate = null;
    audio.onloadedmetadata = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    } catch {
      // detached media elements throw on teardown; nothing to recover
    }
  }, []);

  const stopEngines = useCallback(() => {
    cancelSpeech();
    stopAudio();
  }, [cancelSpeech, stopAudio]);

  const finish = useCallback(() => {
    genRef.current += 1;
    resumeRef.current = false;
    stopEngines();
    positionRef.current = totalRef.current;
    setPosition(totalRef.current);
    setStatusSafe('ended');
    if (sleepAtEndRef.current) {
      setSleepAtEnd(false);
      onNotify?.('প্রবন্ধ শেষ — স্লিপ টাইমার পাঠ থামিয়েছে');
    }
  }, [onNotify, setStatusSafe, stopEngines]);

  const findChunkAt = useCallback((seconds: number) => {
    const list = startsRef.current;
    let index = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] <= seconds) index = i;
      else break;
    }
    return index;
  }, []);

  /** Server audio for one chunk, cached per language so replays are instant. */
  const chunkAudioUrl = useCallback((index: number): Promise<string> => {
    const list = chunksRef.current;
    if (index < 0 || index >= list.length) return Promise.reject(new Error('chunk_out_of_range'));
    const key = `${languageRef.current.code}#${index}`;
    const cached = cacheRef.current.get(key);
    if (cached) return Promise.resolve(cached);
    const pending = inflightRef.current.get(key);
    if (pending) return pending;

    const request = fetch(
      `/api/tts?lang=${encodeURIComponent(languageRef.current.code)}&text=${encodeURIComponent(list[index])}`
    )
      .then(async (response) => {
        if (!response.ok) throw new Error(`tts_${response.status}`);
        const blob = await response.blob();
        if (blob.size < 256) throw new Error('tts_empty');
        const url = URL.createObjectURL(blob);
        cacheRef.current.set(key, url);
        return url;
      })
      .finally(() => {
        inflightRef.current.delete(key);
      });

    inflightRef.current.set(key, request);
    return request;
  }, []);

  const failServer = useCallback(() => {
    genRef.current += 1;
    resumeRef.current = false;
    stopEngines();
    setStatusSafe('paused');
    if (!serverFailRef.current) {
      serverFailRef.current = true;
      onNotify?.('সার্ভার ভয়েস পাওয়া যাচ্ছে না — ইন্টারনেট সংযোগ দেখুন');
    }
  }, [onNotify, setStatusSafe, stopEngines]);

  const snapPosition = useCallback((seconds: number) => {
    if (seconds > positionRef.current) {
      positionRef.current = seconds;
      setPosition(seconds);
    }
  }, []);

  const startServerChunk = useCallback(
    (index: number, gen: number, offset: number): void => {
      if (gen !== genRef.current) return;
      if (index >= chunksRef.current.length) {
        finish();
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;

      void chunkAudioUrl(index)
        .then((url) => {
          if (gen !== genRef.current) return;
          audio.onended = () => {
            if (gen !== genRef.current) return;
            const next = index + 1;
            if (next >= chunksRef.current.length) {
              finish();
              return;
            }
            snapPosition(startsRef.current[next] || 0);
            startServerChunk(next, gen, 0);
          };
          audio.onloadedmetadata = () => {
            if (gen !== genRef.current || offset <= 0.05) return;
            try {
              const duration = Number.isFinite(audio.duration) ? audio.duration : offset;
              audio.currentTime = Math.max(0, Math.min(offset, duration - 0.15));
            } catch {
              // seeking before metadata is harmless
            }
          };
          audio.ontimeupdate = () => {
            if (gen !== genRef.current) return;
            const chunkStart = startsRef.current[index] || 0;
            const next = chunkStart + (audio.currentTime || 0);
            if (next >= positionRef.current - 0.4) {
              positionRef.current = next;
              setPosition(next);
            }
          };
          audio.onerror = () => {
            if (gen === genRef.current) failServer();
          };
          audio.src = url;
          audio.playbackRate = rateRef.current;
          void audio.play().catch(() => {
            if (gen === genRef.current) failServer();
          });
          // Warm the next chunk so playback does not stall between sentences.
          void chunkAudioUrl(index + 1).catch(() => {});
        })
        .catch(() => {
          if (gen === genRef.current) failServer();
        });
    },
    [chunkAudioUrl, failServer, finish, snapPosition]
  );

  const startSpeechChunk = useCallback(
    (index: number, gen: number): void => {
      if (gen !== genRef.current) return;
      if (index >= chunksRef.current.length) {
        finish();
        return;
      }
      if (!hasSpeech()) {
        failServer();
        return;
      }
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(chunksRef.current[index]);
      const voice = voiceRef.current;
      // Always state the detected language, even when no matching voice exists.
      utterance.lang = voice?.lang || languageRef.current.code;
      if (voice) utterance.voice = voice;
      utterance.rate = rateRef.current;
      utterance.pitch = 1;
      startedRef.current = false;

      const advance = () => {
        if (gen !== genRef.current) return;
        const next = index + 1;
        if (next >= chunksRef.current.length) {
          finish();
          return;
        }
        snapPosition(startsRef.current[next] || 0);
        startSpeechChunk(next, gen);
      };

      utterance.onstart = () => {
        if (gen === genRef.current) startedRef.current = true;
      };
      utterance.onend = advance;
      utterance.onerror = (event) => {
        if (gen !== genRef.current) return;
        const reason = (event as SpeechSynthesisErrorEvent).error;
        if (reason === 'interrupted' || reason === 'canceled') return;
        // Nothing was spoken: this device has no usable voice for the language.
        if (!startedRef.current) {
          genRef.current += 1;
          resumeRef.current = false;
          setStatusSafe('paused');
          if (!pickedRef.current) setVoiceURI(SERVER_VOICE);
          onNotify?.('এই ভয়েসে পড়া যাচ্ছে না — সার্ভার ভয়েস চালু করা হচ্ছে');
          return;
        }
        advance();
      };

      // Chrome drops utterances that are queued in the same tick as cancel().
      window.setTimeout(() => {
        if (gen === genRef.current) synth.speak(utterance);
      }, 0);
    },
    [failServer, finish, onNotify, setStatusSafe, snapPosition]
  );

  const startAt = useCallback(
    (seconds: number) => {
      genRef.current += 1;
      const gen = genRef.current;
      resumeRef.current = false;
      serverFailRef.current = false;
      stopEngines();
      const index = findChunkAt(seconds);
      if (engineRef.current === 'server') {
        startServerChunk(index, gen, seconds - (startsRef.current[index] || 0));
      } else {
        startSpeechChunk(index, gen);
      }
    },
    [findChunkAt, startServerChunk, startSpeechChunk, stopEngines]
  );

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    if (engineRef.current === 'native' && hasSpeech()) {
      window.speechSynthesis.pause();
      resumeRef.current = true;
    } else {
      const audio = audioRef.current;
      if (audio && !audio.paused) audio.pause();
      resumeRef.current = false;
    }
    setStatusSafe('paused');
  }, [setStatusSafe]);

  const play = useCallback(() => {
    if (statusRef.current === 'playing') return;
    // iOS only allows later programmatic playback on an element unlocked by a tap.
    const audio = audioRef.current;
    if (audio && !audioUnlockedRef.current) {
      audioUnlockedRef.current = true;
      try {
        audio.src = SILENT_WAV;
        // Never pause real audio if the chunk URL landed first.
        void audio.play()
          .then(() => {
            if (audio.getAttribute('src') === SILENT_WAV) audio.pause();
          })
          .catch(() => {});
      } catch {
        // unlocking is best-effort
      }
    }
    if (positionRef.current >= totalRef.current - 0.4) {
      positionRef.current = 0;
      setPosition(0);
    }
    setStatusSafe('playing');
    if (engineRef.current === 'native' && hasSpeech() && resumeRef.current && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      resumeRef.current = false;
      return;
    }
    if (engineRef.current === 'server') {
      if (audio && audio.getAttribute('src') && audio.paused && audio.currentTime > 0.05) {
        void audio.play().catch(() => startAt(positionRef.current));
        return;
      }
    }
    startAt(positionRef.current);
  }, [setStatusSafe, startAt]);

  const togglePlay = useCallback(() => {
    if (statusRef.current === 'playing') pause();
    else play();
  }, [pause, play]);

  const seekTo = useCallback(
    (seconds: number) => {
      const clamped = Math.max(0, Math.min(totalRef.current, seconds));
      positionRef.current = clamped;
      setPosition(clamped);
      resumeRef.current = false;
      if (statusRef.current === 'playing') {
        startAt(clamped);
      } else {
        stopEngines();
        if (statusRef.current === 'ended') setStatusSafe('paused');
      }
    },
    [setStatusSafe, startAt, stopEngines]
  );

  const skip = useCallback((delta: number) => seekTo(positionRef.current + delta), [seekTo]);

  const changeRate = useCallback(
    (next: number) => {
      rateRef.current = next;
      setRate(next);
      if (statusRef.current !== 'playing') return;
      if (engineRef.current === 'native') startAt(positionRef.current);
      else if (audioRef.current) audioRef.current.playbackRate = next;
    },
    [startAt]
  );

  const applyVoice = useCallback(
    (uri: string) => {
      const next = voices.find((voice) => voice.voiceURI === uri) || null;
      voiceRef.current = next;
      engineRef.current = next ? 'native' : 'server';
      setVoiceURI(uri);
      if (statusRef.current === 'playing') startAt(positionRef.current);
    },
    [startAt, voices]
  );

  const selectVoice = useCallback(
    (uri: string) => {
      pickedRef.current = true;
      applyVoice(uri);
    },
    [applyVoice]
  );

  // Voices load asynchronously (Chrome) or never (some Linux/Firefox builds).
  useEffect(() => {
    let alive = true;
    const synth = hasSpeech() ? window.speechSynthesis : null;

    const apply = (list: SpeechSynthesisVoice[]) => {
      if (!alive) return;
      setVoices(list);
      setVoicesLoaded(true);
    };

    void loadVoices().then(apply);

    const onVoicesChanged = () => {
      if (!synth) return;
      const list = synth.getVoices() || [];
      if (list.length > 0) apply(list);
    };
    synth?.addEventListener?.('voiceschanged', onVoicesChanged);

    return () => {
      alive = false;
      synth?.removeEventListener?.('voiceschanged', onVoicesChanged);
    };
  }, []);

  // Pick the best voice for the detected language until the user chooses one.
  useEffect(() => {
    if (!voicesLoaded) return;
    if (voiceURI === SERVER_VOICE) return;
    if (voiceURI && voices.some((voice) => voice.voiceURI === voiceURI)) return;
    const best = rankVoices(voices, language).best;
    setVoiceURI(best ? best.voiceURI : SERVER_VOICE);
  }, [voices, voicesLoaded, language, voiceURI]);

  // Advance the clock while the native voice speaks; server audio reports its
  // own position through `timeupdate`.
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => {
      if (engineRef.current !== 'native') return;
      const next = positionRef.current + 0.25 * rateRef.current;
      if (next >= totalRef.current) {
        positionRef.current = totalRef.current;
        setPosition(totalRef.current);
        // The estimate can finish before the voice does; let the last chunk end
        // decide when the article is really over.
        if (!window.speechSynthesis.speaking) finish();
        return;
      }
      positionRef.current = next;
      setPosition(next);
    }, 250);
    return () => window.clearInterval(id);
  }, [status, finish]);

  // Sleep timer: minutes countdown.
  useEffect(() => {
    if (!sleepMinutes) {
      setSleepLeft(0);
      return;
    }
    const deadline = Date.now() + sleepMinutes * 60 * 1000;
    setSleepLeft(sleepMinutes * 60);
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.round((deadline - Date.now()) / 1000));
      setSleepLeft(left);
      if (left <= 0) {
        window.clearInterval(id);
        pause();
        setSleepMinutes(null);
        onNotify?.('স্লিপ টাইমার শেষ — পাঠ বিরতিতে রাখা হয়েছে');
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepMinutes, pause, onNotify]);

  // Reset cleanly when another article opens or the player leaves the page.
  useEffect(() => {
    genRef.current += 1;
    resumeRef.current = false;
    pickedRef.current = false;
    serverFailRef.current = false;
    stopEngines();
    cacheRef.current.forEach((url) => URL.revokeObjectURL(url));
    cacheRef.current.clear();
    inflightRef.current.clear();
    positionRef.current = 0;
    setPosition(0);
    setStatusSafe('idle');
    setVoiceURI('');
    setSleepMinutes(null);
    setSleepAtEnd(false);
    setThumbSrc(image || FALLBACK_THUMB);
  }, [articleId, image, setStatusSafe, stopEngines]);

  useEffect(
    () => () => {
      genRef.current += 1;
      stopEngines();
      cacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      cacheRef.current.clear();
    },
    [stopEngines]
  );

  // The header "শুনুন" button cancels every utterance; reflect that here.
  useEffect(() => {
    const onExternalReset = () => {
      if (statusRef.current === 'playing') {
        genRef.current += 1;
        resumeRef.current = false;
        stopEngines();
        setStatusSafe('paused');
      }
    };
    window.addEventListener('opekkha:tts-reset', onExternalReset);
    return () => window.removeEventListener('opekkha:tts-reset', onExternalReset);
  }, [setStatusSafe, stopEngines]);

  const progressPct = Math.min(100, Math.max(0, (position / Math.max(1, total)) * 100));
  const statusLabel =
    status === 'playing' ? 'শোনা হচ্ছে' : status === 'paused' ? 'বিরতি' : status === 'ended' ? 'শোনা শেষ' : 'শুনতে প্রস্তুত';
  const statusColor =
    status === 'playing'
      ? 'var(--primary)'
      : status === 'paused'
        ? '#b45309'
        : 'var(--text-muted)';
  const statusBg =
    status === 'playing'
      ? 'var(--badge-bg)'
      : status === 'paused'
        ? 'rgba(180, 83, 9, 0.1)'
        : 'var(--surface-muted)';

  return (
    <div className="no-print">
      <div
        className="rounded-2xl border p-4 shadow-xs"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{ backgroundColor: statusBg, color: statusColor }}
            aria-live="polite"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${status === 'playing' ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: statusColor }}
            />
            {statusLabel}
          </span>
          <span
            className="text-[10px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: 'var(--text-muted)' }}
            data-tts-lang={language.code}
            data-tts-engine={engine}
            title={`${languageEnglishName(language.code)} · ${engine === 'server' ? 'server voice' : 'device voice'}`}
          >
            অডিও রিডার · {language.label}
          </span>
        </div>

        <div className="mt-3 flex items-start gap-3">
          <img
            src={thumbSrc}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-14 w-14 shrink-0 rounded-lg border object-cover"
            style={{ borderColor: 'var(--border)' }}
            onError={() => setThumbSrc(FALLBACK_THUMB)}
          />
          <p
            className="line-clamp-3 text-[13px] font-semibold leading-snug"
            style={{ color: 'var(--text)' }}
            title={title}
          >
            {title}
          </p>
        </div>

        <div className="mt-4">
          <input
            type="range"
            className="audio-seek w-full"
            min={0}
            max={Math.max(1, Math.round(total))}
            step={1}
            value={Math.round(position)}
            onChange={(event) => seekTo(Number(event.target.value))}
            aria-label="অডিও অগ্রগতি"
            aria-valuetext={`${formatClock(position)} / ${formatClock(total)}`}
            style={{
              background: `linear-gradient(to right, var(--primary) ${progressPct}%, var(--surface-muted) ${progressPct}%)`,
            }}
          />
          <div
            className="mt-1 flex items-center justify-between text-[11px] tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>{formatClock(position)}</span>
            <span>{formatClock(total)}</span>
          </div>
        </div>

        <div className="mt-2 flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => skip(-SKIP_SECONDS)}
            aria-label="১৫ সেকেন্ড পিছনে"
            title="১৫ সেকেন্ড পিছনে"
            className="inline-flex h-9 items-center gap-1 rounded-full border px-2.5 transition-colors hover:bg-[var(--surface-muted)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <RotateCcw className="h-4 w-4" />
            <span className="text-[10px] font-bold tabular-nums">১৫</span>
          </button>

          <button
            type="button"
            onClick={togglePlay}
            aria-label={status === 'playing' ? 'বিরতি দিন' : 'পড়ে শোনান'}
            title={status === 'playing' ? 'বিরতি দিন' : 'পড়ে শোনান'}
            className="flex h-12 w-12 items-center justify-center rounded-full shadow-sm transition-transform hover:scale-105 disabled:opacity-60"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            disabled={chunks.length === 0}
          >
            {status === 'playing' ? (
              <Pause className="h-5 w-5" fill="currentColor" />
            ) : (
              <Play className="ml-0.5 h-5 w-5" fill="currentColor" />
            )}
          </button>

          <button
            type="button"
            onClick={() => skip(SKIP_SECONDS)}
            aria-label="১৫ সেকেন্ড সামনে"
            title="১৫ সেকেন্ড সামনে"
            className="inline-flex h-9 items-center gap-1 rounded-full border px-2.5 transition-colors hover:bg-[var(--surface-muted)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <span className="text-[10px] font-bold tabular-nums">১৫</span>
            <RotateCw className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4">
          <p className="mb-1.5 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            গতি
          </p>
          <div className="grid grid-cols-4 gap-1">
            {RATES.map((value) => {
              const active = rate === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => changeRate(value)}
                  aria-pressed={active}
                  className="rounded-lg py-1.5 text-[11px] font-semibold tabular-nums transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--surface-muted)',
                    color: active ? 'var(--primary-ink)' : 'var(--text)',
                  }}
                >
                  {formatRate(value)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3">
          <p
            className="mb-1.5 inline-flex items-center gap-1 text-[10px] font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            <Moon className="h-3 w-3" />
            স্লিপ টাইমার
            {sleepLeft > 0 && <span className="tabular-nums">· {formatClock(sleepLeft)} বাকি</span>}
          </p>
          <div className="grid grid-cols-3 gap-1">
            {[15, 30].map((minutes) => {
              const active = sleepMinutes === minutes;
              return (
                <button
                  key={minutes}
                  type="button"
                  onClick={() => setSleepMinutes(active ? null : minutes)}
                  aria-pressed={active}
                  className="rounded-lg border py-1.5 text-[10.5px] font-semibold transition-colors"
                  style={{
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    backgroundColor: active ? 'var(--badge-bg)' : 'transparent',
                    color: active ? 'var(--primary)' : 'var(--text)',
                  }}
                >
                  {toBnNum(minutes)} মিনিট
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setSleepAtEnd((value) => !value)}
              aria-pressed={sleepAtEnd}
              className="rounded-lg border py-1.5 text-[10.5px] font-semibold transition-colors"
              style={{
                borderColor: sleepAtEnd ? 'var(--primary)' : 'var(--border)',
                backgroundColor: sleepAtEnd ? 'var(--badge-bg)' : 'transparent',
                color: sleepAtEnd ? 'var(--primary)' : 'var(--text)',
              }}
            >
              প্রবন্ধ শেষে
            </button>
          </div>
        </div>

        <div className="mt-3">
          <p className="mb-1.5 flex items-center justify-between text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span>ভয়েস</span>
            <span className="font-medium normal-case tracking-normal">{language.label}</span>
          </p>
          <div className="relative">
            <select
              value={voiceURI || ranked.best?.voiceURI || SERVER_VOICE}
              onChange={(event) => selectVoice(event.target.value)}
              aria-label="ভয়েস নির্বাচন"
              className="w-full appearance-none rounded-lg border py-1.5 pl-2.5 pr-7 text-[11px]"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              <option value={SERVER_VOICE}>সার্ভার ভয়েস — যেকোনো ভাষা</option>
              {ranked.matching.length > 0 && (
                <optgroup label={`${language.label} ভয়েস`}>
                  {ranked.matching.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </optgroup>
              )}
              {ranked.others.length > 0 && (
                <optgroup label="অন্যান্য ভাষা">
                  {ranked.others.map((voice) => (
                    <option key={voice.voiceURI} value={voice.voiceURI}>
                      {voice.name} ({voice.lang})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
          </div>
          <p className="mt-1.5 text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            {engine === 'server'
              ? ranked.matching.length > 0
                ? `${language.label} ভয়েস সার্ভার থেকে পড়া হচ্ছে। ডিভাইসের ভয়েস বেছে নিলে ইন্টারনেট ছাড়াই চলবে।`
                : `এই ডিভাইসে ${language.label} ভয়েস নেই — সার্ভার ভয়েসে পড়া হচ্ছে।`
              : `${language.label} ভয়েসে পড়া হচ্ছে: ${selectedVoice?.name || ''}`}
          </p>
        </div>
      </div>

      <audio ref={audioRef} preload="auto" playsInline className="hidden" aria-hidden="true" />

      <div
        className="mt-3 grid grid-cols-4 gap-1.5 rounded-xl border p-2"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <button
          type="button"
          onClick={onShare}
          aria-label="শেয়ার করুন"
          title="শেয়ার করুন"
          className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-colors hover:bg-[var(--surface-muted)]"
          style={{ color: 'var(--text)' }}
        >
          <Share2 className="h-4 w-4" />
          শেয়ার
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          aria-label="প্রিন্ট করুন"
          title="প্রিন্ট করুন"
          className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-colors hover:bg-[var(--surface-muted)]"
          style={{ color: 'var(--text)' }}
        >
          <Printer className="h-4 w-4" />
          প্রিন্ট
        </button>
        <button
          type="button"
          onClick={onToggleBookmark}
          aria-label={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
          title={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
          className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-colors hover:bg-[var(--surface-muted)]"
          style={{ color: saved ? 'var(--primary)' : 'var(--text)' }}
        >
          <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
          {saved ? 'সংরক্ষিত' : 'সংরক্ষণ'}
        </button>
        <button
          type="button"
          onClick={onCycleFontSize}
          aria-label={`ফন্ট সাইজ পরিবর্তন (${fontScaleLabel})`}
          title={`ফন্ট সাইজ পরিবর্তন (${fontScaleLabel})`}
          className="flex flex-col items-center gap-1 rounded-lg py-1.5 text-[10px] font-medium transition-colors hover:bg-[var(--surface-muted)]"
          style={{ color: 'var(--text)' }}
        >
          <span className="text-[13px] font-bold leading-4">Aa</span>
          ফন্ট {fontScaleLabel}
        </button>
      </div>
    </div>
  );
};
