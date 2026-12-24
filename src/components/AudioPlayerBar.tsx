import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  FileText,
  Headphones,
  ListMusic,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioTrack, Series } from '../types';
import { formatDuration, toBnNum } from '../utils/helpers';

interface AudioPlayerBarProps {
  track: AudioTrack;
  series: Series | undefined;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  volume: number;
  sleepMinutes: number | null;
  narrationActive: boolean;
  hasRealAudio: boolean;
  onTogglePlay: () => void;
  onToggleNarration: () => void;
  onSeek: (sec: number) => void;
  onSkip: (deltaSec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  onRateChange: (rate: number) => void;
  onVolumeChange: (vol: number) => void;
  onSleepChange: (mins: number | null) => void;
  onSelectEpisode: (seriesId: string, epId: string) => void;
  onClose: () => void;
}

const RATES = [0.75, 1, 1.25, 1.5, 2];

const WAVEFORM_BARS: { baseHeight: number; peak: number; duration: number; delay: number }[] = [
  { baseHeight: 36, peak: 0.72, duration: 1.05, delay: 0.0 },
  { baseHeight: 62, peak: 0.96, duration: 0.88, delay: 0.14 },
  { baseHeight: 48, peak: 0.84, duration: 1.22, delay: 0.28 },
  { baseHeight: 84, peak: 1.0, duration: 0.94, delay: 0.08 },
  { baseHeight: 54, peak: 0.78, duration: 1.15, delay: 0.36 },
  { baseHeight: 92, peak: 0.98, duration: 0.82, delay: 0.2 },
  { baseHeight: 68, peak: 0.88, duration: 1.1, delay: 0.42 },
  { baseHeight: 42, peak: 0.74, duration: 0.98, delay: 0.12 },
  { baseHeight: 88, peak: 1.0, duration: 0.86, delay: 0.3 },
  { baseHeight: 74, peak: 0.92, duration: 1.18, delay: 0.06 },
  { baseHeight: 50, peak: 0.8, duration: 0.96, delay: 0.24 },
  { baseHeight: 96, peak: 1.0, duration: 0.84, delay: 0.38 },
  { baseHeight: 64, peak: 0.86, duration: 1.12, delay: 0.16 },
  { baseHeight: 46, peak: 0.76, duration: 1.02, delay: 0.32 },
  { baseHeight: 82, peak: 0.94, duration: 0.9, delay: 0.04 },
  { baseHeight: 58, peak: 0.84, duration: 1.16, delay: 0.22 },
  { baseHeight: 72, peak: 0.9, duration: 0.92, delay: 0.1 },
  { baseHeight: 40, peak: 0.7, duration: 1.08, delay: 0.26 },
];

const MINI_BARS = [
  { peak: 0.95, duration: 0.78, delay: 0.0 },
  { peak: 0.85, duration: 0.92, delay: 0.18 },
  { peak: 1.0, duration: 0.72, delay: 0.08 },
  { peak: 0.8, duration: 0.88, delay: 0.24 },
];

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = React.memo(({
  track,
  series,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  volume,
  sleepMinutes,
  narrationActive,
  hasRealAudio,
  onTogglePlay,
  onToggleNarration,
  onSeek,
  onSkip,
  onPrev,
  onNext,
  onRateChange,
  onVolumeChange,
  onSleepChange,
  onSelectEpisode,
  onClose,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [panelTab, setPanelTab] = useState<'playlist' | 'transcript'>('playlist');
  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const progressPct = progressRatio * 100;

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 border-t shadow-lg gpu-layer no-print"
      style={{
        backgroundColor: 'var(--surface)',
        borderColor: 'var(--border)',
      }}
    >
      {/* Top thin interactive progress bar */}
      <div
        className="relative h-1.5 w-full cursor-pointer"
        style={{ backgroundColor: 'var(--surface-muted)' }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * duration);
        }}
      >
        <div
          className="h-full w-full origin-left will-change-transform transition-transform duration-200 linear"
          style={{ transform: `scaleX(${progressRatio})`, backgroundColor: 'var(--primary)' }}
        />
      </div>

      {/* Expandable Full Playlist / Transcript & Controls Panel */}
      {expanded && (
        <div
          className="mx-auto max-w-[1200px] border-b px-5 py-5 sm:px-8"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="grid gap-6 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {track.seriesTitle} · পর্ব {toBnNum(track.episode.number)} ·{' '}
                {hasRealAudio ? 'অডিও স্ট্রিম' : 'অ্যাম্বিয়েন্ট / ভয়েস ন্যারেশন'}
              </p>
              <h4 className="font-editorial text-lg font-bold" style={{ color: 'var(--text)' }}>
                {track.episode.title}
              </h4>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {track.episode.summary}
              </p>

              {/* Transcript Narration Button */}
              {!hasRealAudio && (
                <button
                  type="button"
                  onClick={onToggleNarration}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    borderColor: narrationActive ? 'var(--primary)' : 'var(--border)',
                    color: narrationActive ? 'var(--primary)' : 'var(--text)',
                    backgroundColor: narrationActive ? 'var(--badge-bg)' : 'transparent',
                  }}
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  {narrationActive ? 'বাংলা পাঠ থামান' : 'ট্রান্সক্রিপ্ট পড়ে শোনান'}
                </button>
              )}

              {/* Speed + Sleep + Volume */}
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                <div className="flex items-center gap-1">
                  <span style={{ color: 'var(--text-muted)' }}>গতি:</span>
                  {RATES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => onRateChange(r)}
                      className="rounded px-2 py-1 tabular-nums transition-colors"
                      style={{
                        backgroundColor: playbackRate === r ? 'var(--primary)' : 'var(--surface-muted)',
                        color: playbackRate === r ? 'var(--primary-ink)' : 'var(--text)',
                      }}
                    >
                      {r}x
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <Moon className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
                  <select
                    value={sleepMinutes ?? ''}
                    onChange={(e) => onSleepChange(e.target.value ? Number(e.target.value) : null)}
                    className="rounded border px-2 py-1 text-xs"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--border)',
                      color: 'var(--text)',
                    }}
                  >
                    <option value="">স্লিপ টাইমার বন্ধ</option>
                    <option value="15">১৫ মিনিট</option>
                    <option value="30">৩০ মিনিট</option>
                    <option value="60">৬০ মিনিট</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onVolumeChange(volume > 0 ? 0 : 0.6)}
                    aria-label="ভলিউম"
                  >
                    {volume > 0 ? (
                      <Volume2 className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                    ) : (
                      <VolumeX className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    className="w-20 accent-[#286B4B]"
                  />
                </div>
              </div>
            </div>

            <div className="md:col-span-7 flex flex-col">
              <div className="flex items-center gap-4 border-b mb-3" style={{ borderColor: 'var(--border)' }}>
                <button
                  type="button"
                  onClick={() => setPanelTab('playlist')}
                  className="inline-flex items-center gap-1.5 pb-2 text-xs font-semibold border-b-2"
                  style={{
                    borderColor: panelTab === 'playlist' ? 'var(--primary)' : 'transparent',
                    color: panelTab === 'playlist' ? 'var(--primary)' : 'var(--text-muted)',
                  }}
                >
                  <ListMusic className="h-3.5 w-3.5" /> পর্বসমূহ
                </button>
                <button
                  type="button"
                  onClick={() => setPanelTab('transcript')}
                  className="inline-flex items-center gap-1.5 pb-2 text-xs font-semibold border-b-2"
                  style={{
                    borderColor: panelTab === 'transcript' ? 'var(--primary)' : 'transparent',
                    color: panelTab === 'transcript' ? 'var(--primary)' : 'var(--text-muted)',
                  }}
                >
                  <FileText className="h-3.5 w-3.5" /> ট্রান্সক্রিপ্ট
                </button>
              </div>

              {panelTab === 'playlist' ? (
                <div className="max-h-44 space-y-1.5 overflow-y-auto scroll-contain pr-1">
                  {series?.episodes.map((ep) => {
                    const active = ep.id === track.episode.id;
                    return (
                      <button
                        key={ep.id}
                        type="button"
                        onClick={() => onSelectEpisode(series.id, ep.id)}
                        className="flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm transition-colors"
                        style={{
                          borderColor: active ? 'var(--primary)' : 'var(--border)',
                          backgroundColor: active ? 'var(--badge-bg)' : 'transparent',
                          color: 'var(--text)',
                        }}
                      >
                        <span className="truncate pr-3">
                          পর্ব {toBnNum(ep.number)}: {ep.title}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {formatDuration(ep.durationSec)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="max-h-44 overflow-y-auto scroll-contain rounded-md border p-4 font-editorial text-sm leading-[1.85] whitespace-pre-line"
                  style={{
                    borderColor: 'var(--border)',
                    backgroundColor: 'var(--bg)',
                    color: 'var(--text)',
                  }}
                >
                  {track.episode.transcript || 'এই পর্বের জন্য এখনো কোনো ট্রান্সক্রিপ্ট যুক্ত করা হয়নি।'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compact Sticky Mini Player Bar */}
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-2.5 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {track.coverImage ? (
            <img
              src={track.coverImage}
              alt={track.seriesTitle}
              referrerPolicy="no-referrer"
              className="h-10 w-10 shrink-0 rounded-md object-cover"
            />
          ) : (
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            >
              <Headphones className="h-4 w-4" />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <p className="truncate text-sm font-medium" style={{ color: 'var(--text)' }}>
                {track.episode.title}
              </p>
              {/* Compact mobile/tablet inline equalizer when playing */}
              <span
                className="flex md:hidden items-center gap-[2px] h-3.5 shrink-0"
                aria-hidden="true"
              >
                {MINI_BARS.map((bar, i) => (
                  <span
                    key={i}
                    className={`audio-wave-bar w-[2.5px] h-full ${isPlaying ? 'is-playing' : ''}`}
                    style={
                      {
                        '--wave-peak': bar.peak,
                        backgroundColor: 'var(--primary)',
                        opacity: isPlaying ? 0.95 : 0.35,
                        transform: isPlaying ? undefined : 'scaleY(0.3)',
                        animationDuration: `${(bar.duration / Math.max(0.75, Math.min(2, playbackRate))).toFixed(2)}s`,
                        animationDelay: `${bar.delay}s`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </span>
            </div>
            <p className="truncate text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {track.seriesTitle} · {formatDuration(currentTime)} / {formatDuration(duration)}
            </p>
          </div>
        </div>

        {/* Center: Interactive Animated Audio Waveform Visualizer (Desktop) */}
        <div
          className="hidden md:flex flex-1 max-w-[300px] lg:max-w-[360px] items-center justify-center gap-[3.5px] h-8 px-2 cursor-pointer select-none"
          role="slider"
          aria-label="অডিও ওয়েভফর্ম অগ্রগতি"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          tabIndex={0}
          title={isPlaying ? 'চলছে — সিক করতে ক্লিক করুন' : 'বিরতি — সিক করতে ক্লিক করুন'}
          onClick={(e) => {
            if (!duration) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            onSeek(ratio * duration);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              onSkip(5);
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              onSkip(-5);
            }
          }}
        >
          {WAVEFORM_BARS.map((bar, idx) => {
            const barPct = ((idx + 0.5) / WAVEFORM_BARS.length) * 100;
            const passed = barPct <= progressPct;
            const speedAdjusted = bar.duration / Math.max(0.75, Math.min(2, playbackRate));
            return (
              <span
                key={idx}
                className={`audio-wave-bar w-[3.5px] shrink-0 ${isPlaying ? 'is-playing' : ''}`}
                style={
                  {
                    height: `${Math.round((bar.baseHeight / 100) * 28)}px`,
                    '--wave-peak': bar.peak,
                    background: passed
                      ? 'linear-gradient(180deg, #2e8b57 0%, var(--primary) 100%)'
                      : 'var(--border)',
                    opacity: passed ? (isPlaying ? 1 : 0.78) : isPlaying ? 0.52 : 0.36,
                    transform: isPlaying ? undefined : 'scaleY(0.36)',
                    animationDuration: `${speedAdjusted.toFixed(2)}s`,
                    animationDelay: `${bar.delay}s`,
                  } as React.CSSProperties
                }
              />
            );
          })}
        </div>

        {/* Transport Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrev}
            aria-label="আগের পর্ব"
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            <SkipBack className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => onSkip(-10)}
            aria-label="১০ সেকেন্ড পেছনে"
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'থামান' : 'চালান'}
            className="flex h-9 w-9 items-center justify-center rounded-full transition-transform hover:scale-105"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => onSkip(10)}
            aria-label="১০ সেকেন্ড সামনে"
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            <RotateCw className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="পরের পর্ব"
            className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            <SkipForward className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'ছোট করুন' : 'বিস্তারিত প্লেয়ার'}
            className="flex h-8 w-8 items-center justify-center rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="প্লেয়ার বন্ধ করুন"
            className="flex h-8 w-8 items-center justify-center rounded-md hover:opacity-75"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
});
AudioPlayerBar.displayName = 'AudioPlayerBar';
