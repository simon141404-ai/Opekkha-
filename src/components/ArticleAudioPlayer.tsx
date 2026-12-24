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

const WORDS_PER_MINUTE = 130;
const SKIP_SECONDS = 15;
const RATES = [1, 1.25, 1.5, 2];
const CHUNK_CHARS = 170;

type PlayerStatus = 'idle' | 'playing' | 'paused' | 'ended';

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

/** Split blocks into sentence-sized chunks so seeking and rate changes stay snappy. */
function chunkBlocks(blocks: string[]): string[] {
  const chunks: string[] = [];
  for (const block of blocks) {
    const sentences = block.split(/(?<=[।!?])\s+/);
    let buffer = '';
    for (const sentence of sentences) {
      if (buffer && (buffer + ' ' + sentence).length > CHUNK_CHARS) {
        chunks.push(buffer);
        buffer = sentence;
      } else {
        buffer = buffer ? `${buffer} ${sentence}` : sentence;
      }
    }
    if (buffer) chunks.push(buffer);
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
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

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

  const [status, setStatus] = useState<PlayerStatus>('idle');
  const [position, setPosition] = useState(0);
  const [rate, setRate] = useState(1);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURI] = useState('');
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepAtEnd, setSleepAtEnd] = useState(false);
  const [sleepLeft, setSleepLeft] = useState(0);
  const [thumbSrc, setThumbSrc] = useState(image || FALLBACK_THUMB);

  const statusRef = useRef<PlayerStatus>('idle');
  const positionRef = useRef(0);
  const rateRef = useRef(1);
  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const chunksRef = useRef(chunks);
  const startsRef = useRef(starts);
  const totalRef = useRef(total);
  const genRef = useRef(0);
  const resumeRef = useRef(false);
  const sleepAtEndRef = useRef(false);
  const startedRef = useRef(false);

  chunksRef.current = chunks;
  startsRef.current = starts;
  totalRef.current = total;
  sleepAtEndRef.current = sleepAtEnd;

  const setStatusSafe = useCallback((next: PlayerStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const cancelSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const finish = useCallback(() => {
    genRef.current += 1;
    resumeRef.current = false;
    cancelSpeech();
    positionRef.current = totalRef.current;
    setPosition(totalRef.current);
    setStatusSafe('ended');
    if (sleepAtEndRef.current) {
      setSleepAtEnd(false);
      onNotify?.('প্রবন্ধ শেষ — স্লিপ টাইমার পাঠ থামিয়েছে');
    }
  }, [cancelSpeech, onNotify, setStatusSafe]);

  const findChunkAt = useCallback((seconds: number) => {
    const list = startsRef.current;
    let index = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] <= seconds) index = i;
      else break;
    }
    return index;
  }, []);

  const startChunk = useCallback(
    (index: number, gen: number) => {
      if (gen !== genRef.current) return;
      if (index >= chunksRef.current.length) {
        finish();
        return;
      }
      const synth = window.speechSynthesis;
      const utterance = new SpeechSynthesisUtterance(chunksRef.current[index]);
      const voice = voiceRef.current;
      utterance.lang = voice?.lang || 'bn-BD';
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
        const nextStart = startsRef.current[next];
        if (typeof nextStart === 'number' && nextStart > positionRef.current + 4) {
          positionRef.current = nextStart;
          setPosition(nextStart);
        }
        startChunk(next, gen);
      };

      utterance.onstart = () => {
        if (gen === genRef.current) startedRef.current = true;
      };
      utterance.onend = advance;
      utterance.onerror = (event) => {
        if (gen !== genRef.current) return;
        const reason = (event as SpeechSynthesisErrorEvent).error;
        if (reason === 'interrupted' || reason === 'canceled') return;
        // Nothing was spoken: the browser has no usable voice. Stop instead of
        // racing through every chunk in a single tick.
        if (!startedRef.current) {
          genRef.current += 1;
          resumeRef.current = false;
          setStatusSafe('paused');
          onNotify?.('এই ব্রাউজারে ভয়েস চালু করা যায়নি — অন্য ব্রাউজারে চেষ্টা করুন');
          return;
        }
        advance();
      };

      // Chrome drops utterances that are queued in the same tick as cancel().
      window.setTimeout(() => {
        if (gen === genRef.current) synth.speak(utterance);
      }, 0);
    },
    [finish, onNotify, setStatusSafe]
  );

  const startFromTime = useCallback(
    (seconds: number) => {
      genRef.current += 1;
      const gen = genRef.current;
      resumeRef.current = false;
      cancelSpeech();
      startChunk(findChunkAt(seconds), gen);
    },
    [cancelSpeech, findChunkAt, startChunk]
  );

  const pause = useCallback(() => {
    if (statusRef.current !== 'playing') return;
    if (supported) window.speechSynthesis.pause();
    resumeRef.current = true;
    setStatusSafe('paused');
  }, [setStatusSafe, supported]);

  const play = useCallback(() => {
    if (statusRef.current === 'playing' || !supported) return;
    if (positionRef.current >= totalRef.current - 0.4) {
      positionRef.current = 0;
      setPosition(0);
    }
    setStatusSafe('playing');
    if (resumeRef.current && window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      resumeRef.current = false;
      return;
    }
    startFromTime(positionRef.current);
  }, [setStatusSafe, startFromTime, supported]);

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
      if (statusRef.current === 'playing') startFromTime(clamped);
      else if (statusRef.current === 'ended') setStatusSafe('paused');
    },
    [setStatusSafe, startFromTime]
  );

  const skip = useCallback((delta: number) => seekTo(positionRef.current + delta), [seekTo]);

  const changeRate = useCallback(
    (next: number) => {
      rateRef.current = next;
      setRate(next);
      if (statusRef.current === 'playing') startFromTime(positionRef.current);
    },
    [startFromTime]
  );

  // Advance the clock while speaking so the seek bar and Bangla timers stay live.
  useEffect(() => {
    if (status !== 'playing') return;
    const id = window.setInterval(() => {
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

  // Voices arrive asynchronously in Chrome, so poll a few times after mount.
  useEffect(() => {
    if (!supported) return;
    const synth = window.speechSynthesis;
    const load = () => {
      const bangla = synth
        .getVoices()
        .filter((voice) => /^bn/i.test(voice.lang) || /bengali|bangla/i.test(voice.name));
      setVoices(bangla);
      if (bangla.length > 0) {
        const current = bangla.find((voice) => voice.voiceURI === voiceRef.current?.voiceURI);
        if (!current) {
          voiceRef.current = bangla[0];
          setVoiceURI(bangla[0].voiceURI);
        }
      }
    };
    load();
    synth.addEventListener('voiceschanged', load);
    const timers = [window.setTimeout(load, 350), window.setTimeout(load, 1200)];
    return () => {
      synth.removeEventListener('voiceschanged', load);
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, [supported]);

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
    cancelSpeech();
    positionRef.current = 0;
    setPosition(0);
    setStatusSafe('idle');
    setSleepMinutes(null);
    setSleepAtEnd(false);
    setThumbSrc(image || FALLBACK_THUMB);
  }, [articleId, image, cancelSpeech, setStatusSafe]);

  useEffect(
    () => () => {
      genRef.current += 1;
      cancelSpeech();
    },
    [cancelSpeech]
  );

  // The header "শুনুন" button cancels every utterance; reflect that here.
  useEffect(() => {
    const onExternalReset = () => {
      if (statusRef.current === 'playing') {
        genRef.current += 1;
        resumeRef.current = false;
        setStatusSafe('paused');
      }
    };
    window.addEventListener('opekkha:tts-reset', onExternalReset);
    return () => window.removeEventListener('opekkha:tts-reset', onExternalReset);
  }, [setStatusSafe]);

  const selectVoice = (uri: string) => {
    const picked = voices.find((voice) => voice.voiceURI === uri) || null;
    voiceRef.current = picked;
    setVoiceURI(uri);
    if (statusRef.current === 'playing') startFromTime(positionRef.current);
  };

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
          >
            অডিও রিডার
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
            disabled={!supported}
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
          <p className="mb-1.5 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            ভয়েস
          </p>
          <div className="relative">
            <select
              value={voiceURI}
              onChange={(event) => selectVoice(event.target.value)}
              disabled={voices.length === 0}
              aria-label="ভয়েস নির্বাচন"
              className="w-full appearance-none rounded-lg border py-1.5 pl-2.5 pr-7 text-[11px] disabled:opacity-70"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--border)',
                color: 'var(--text)',
              }}
            >
              {voices.length === 0 && <option value="">বাংলা ভয়েস পাওয়া যায়নি</option>}
              {voices.map((voice) => (
                <option key={voice.voiceURI} value={voice.voiceURI}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
          </div>
          <p className="mt-1.5 text-[10px] leading-snug" style={{ color: 'var(--text-muted)' }}>
            {voices.length > 0
              ? 'নির্বাচিত বাংলা ভয়েসে লেখাটি পড়ে শোনানো হবে।'
              : 'এই ব্রাউজারে বাংলা ভয়েস নেই — ডিফল্ট ভয়েসে পড়া হবে। Chrome বা Edge-এ বাংলা ভয়েস যোগ করলে আরও স্পষ্ট শোনাবে।'}
          </p>
        </div>
      </div>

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
