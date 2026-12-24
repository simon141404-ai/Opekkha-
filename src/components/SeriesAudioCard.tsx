import React, { useEffect, useState } from 'react';
import {
  Gauge,
  Headphones,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
} from 'lucide-react';
import { AudioTrack, Series } from '../types';
import { formatDuration, toBnNum } from '../utils/helpers';

interface SeriesAudioCardProps {
  series: Series;
  activeTrack: AudioTrack | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  sleepMinutes: number | null;
  sleepAtEnd: boolean;
  onSelectEpisode: (episodeIdx: number) => void;
  onTogglePlay: () => void;
  onSeek: (sec: number) => void;
  onSkip: (deltaSec: number) => void;
  onRateChange: (rate: number) => void;
  onSleepChange: (mins: number | null) => void;
  onToggleSleepAtEnd: () => void;
}

const SPEEDS = [1, 1.25, 1.5, 2];

const SERIES_BACKDROPS: Record<Series['accent'], string> = {
  forest: 'linear-gradient(145deg, #1E4432 0%, #2D6A4F 100%)',
  amber: 'linear-gradient(145deg, #6E4A24 0%, #A97A42 100%)',
  slate: 'linear-gradient(145deg, #213042 0%, #3E546D 100%)',
  terracotta: 'linear-gradient(145deg, #693326 0%, #9E523F 100%)',
};

export const SeriesAudioCard: React.FC<SeriesAudioCardProps> = React.memo(({
  series,
  activeTrack,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  sleepMinutes,
  sleepAtEnd,
  onSelectEpisode,
  onTogglePlay,
  onSeek,
  onSkip,
  onRateChange,
  onSleepChange,
  onToggleSleepAtEnd,
}) => {
  const isCurrentSeries = activeTrack?.seriesId === series.id;
  const activeIdx = isCurrentSeries
    ? Math.max(0, series.episodes.findIndex((e) => e.id === activeTrack?.episode.id))
    : 0;
  const currentEpisode = series.episodes[activeIdx] || series.episodes[0];
  const cardPlaying = isCurrentSeries && isPlaying;
  const shownTime = isCurrentSeries ? currentTime : 0;
  const shownDuration =
    isCurrentSeries && duration > 0 ? duration : currentEpisode?.durationSec || 0;
  const progressPct = shownDuration > 0 ? Math.min(100, (shownTime / shownDuration) * 100) : 0;

  // Live visual countdown badge for 15 / 30 min sleep timers
  const [countdownSec, setCountdownSec] = useState<number>(0);

  useEffect(() => {
    if (!sleepMinutes || !cardPlaying) {
      setCountdownSec(sleepMinutes ? sleepMinutes * 60 : 0);
      return;
    }
    setCountdownSec(sleepMinutes * 60);
    const id = window.setInterval(() => {
      setCountdownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepMinutes, cardPlaying]);

  if (!currentEpisode) return null;

  const epNumStr = String(activeIdx + 1).padStart(2, '0');

  return (
    <section
      aria-label="Series Audio Player"
      className="rounded-[16px] border p-5 space-y-4 shadow-xs"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-color)',
      }}
    >
      {/* 1. Header Info */}
      <div className="flex items-center gap-3.5">
        <div
          className="h-14 w-14 shrink-0 overflow-hidden rounded-[12px] border flex items-center justify-center"
          style={{
            borderColor: 'var(--border-color)',
            background: SERIES_BACKDROPS[series.accent],
          }}
        >
          {series.coverImage ? (
            <img
              src={series.coverImage}
              alt={series.title}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover ${series.id === 'seerah-series' ? 'scale-125' : ''}`}
            />
          ) : (
            <Headphones className="h-6 w-6 text-white/90" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            <span
              className={`h-2 w-2 rounded-full ${cardPlaying ? 'animate-pulse' : ''}`}
              style={{ backgroundColor: cardPlaying ? '#1b5e43' : '#10b981' }}
            />
            <span>{cardPlaying ? 'Playing' : 'Ready to play'}</span>
          </div>
          <h3
            className="mt-0.5 truncate text-[15px] font-bold leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {currentEpisode.title}
          </h3>
          <p className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Episode {epNumStr} of {series.episodes.length}
          </p>
        </div>
      </div>

      {/* 2. Progress Seek Bar & Playback Controls */}
      <div className="space-y-1.5">
        <input
          type="range"
          min={0}
          max={Math.max(1, shownDuration)}
          step={1}
          value={shownTime}
          aria-label="Seek audio"
          onChange={(e) => {
            if (!isCurrentSeries) {
              onSelectEpisode(activeIdx);
            }
            onSeek(Number(e.target.value));
          }}
          className="h-[5px] w-full cursor-pointer appearance-none rounded-full outline-none accent-[#1b5e43]"
          style={{
            background: `linear-gradient(to right, #1b5e43 0%, #1b5e43 ${progressPct}%, var(--surface-muted) ${progressPct}%, var(--surface-muted) 100%)`,
          }}
        />
        <div
          className="flex items-center justify-between text-[11.5px] tabular-nums"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span>{formatDuration(shownTime)}</span>
          <span>{formatDuration(shownDuration)}</span>
        </div>
      </div>

      <div className="flex items-center justify-center gap-5 py-1">
        <button
          type="button"
          onClick={() => {
            if (!isCurrentSeries) onSelectEpisode(activeIdx);
            onSkip(-15);
          }}
          title="Rewind 15 seconds"
          aria-label="Rewind 15 seconds"
          className="relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-muted)]"
          style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
        >
          <RotateCcw className="h-[18px] w-[18px]" />
          <span className="absolute text-[8px] font-bold mt-[1px]">15</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isCurrentSeries) {
              onSelectEpisode(activeIdx);
            } else {
              onTogglePlay();
            }
          }}
          aria-label={cardPlaying ? 'Pause' : 'Play'}
          className="flex h-14 w-14 items-center justify-center rounded-full text-white shadow-md transition-transform hover:scale-105 active:scale-95"
          style={{ backgroundColor: '#1b5e43' }}
        >
          {cardPlaying ? (
            <Pause className="h-6 w-6" fill="currentColor" />
          ) : (
            <Play className="h-6 w-6 ml-0.5" fill="currentColor" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isCurrentSeries) onSelectEpisode(activeIdx);
            onSkip(15);
          }}
          title="Forward 15 seconds"
          aria-label="Forward 15 seconds"
          className="relative flex h-10 w-10 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-muted)]"
          style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
        >
          <RotateCw className="h-[18px] w-[18px]" />
          <span className="absolute text-[8px] font-bold mt-[1px]">15</span>
        </button>
      </div>

      {/* 3. Playback Speed Selector */}
      <div className="space-y-2">
        <div
          className="flex items-center gap-1.5 text-[12px] font-semibold"
          style={{ color: 'var(--text-secondary)' }}
        >
          <Gauge className="h-3.5 w-3.5" />
          <span>Speed</span>
        </div>
        <div
          className="grid grid-cols-4 gap-1 rounded-[12px] p-1"
          style={{ backgroundColor: 'var(--surface-muted)' }}
        >
          {SPEEDS.map((s) => {
            const active = playbackRate === s;
            return (
              <button
                key={s}
                type="button"
                onClick={() => onRateChange(s)}
                className={`rounded-[9px] py-1.5 text-[12px] font-semibold transition-colors ${
                  active ? 'bg-white text-[#111827] shadow-sm' : 'opacity-75 hover:opacity-100'
                }`}
                style={!active ? { color: 'var(--text-primary)' } : undefined}
              >
                {s}x
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. Sleep Timer Selector */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-[12px] font-semibold">
          <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
            <Moon className="h-3.5 w-3.5" />
            <span>Sleep timer</span>
          </span>
          {(sleepMinutes || sleepAtEnd) && (
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--primary)' }}>
              {sleepAtEnd ? 'At end' : formatDuration(countdownSec)}
            </span>
          )}
        </div>
        <div
          className="grid grid-cols-[1fr_1fr_1.4fr] gap-1 rounded-[12px] p-1"
          style={{ backgroundColor: 'var(--surface-muted)' }}
        >
          <button
            type="button"
            onClick={() => {
              if (sleepAtEnd) onToggleSleepAtEnd();
              onSleepChange(sleepMinutes === 15 ? null : 15);
            }}
            className={`rounded-[9px] py-1.5 text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
              sleepMinutes === 15 && !sleepAtEnd
                ? 'bg-white text-[#111827] shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
            style={!(sleepMinutes === 15 && !sleepAtEnd) ? { color: 'var(--text-primary)' } : undefined}
          >
            15 min
          </button>
          <button
            type="button"
            onClick={() => {
              if (sleepAtEnd) onToggleSleepAtEnd();
              onSleepChange(sleepMinutes === 30 ? null : 30);
            }}
            className={`rounded-[9px] py-1.5 text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
              sleepMinutes === 30 && !sleepAtEnd
                ? 'bg-white text-[#111827] shadow-sm'
                : 'opacity-75 hover:opacity-100'
            }`}
            style={!(sleepMinutes === 30 && !sleepAtEnd) ? { color: 'var(--text-primary)' } : undefined}
          >
            30 min
          </button>
          <button
            type="button"
            onClick={() => {
              if (sleepMinutes) onSleepChange(null);
              onToggleSleepAtEnd();
            }}
            className={`rounded-[9px] py-1.5 text-[11.5px] font-semibold transition-colors whitespace-nowrap ${
              sleepAtEnd ? 'bg-white text-[#111827] shadow-sm' : 'opacity-75 hover:opacity-100'
            }`}
            style={!sleepAtEnd ? { color: 'var(--text-primary)' } : undefined}
          >
            End of episode
          </button>
        </div>
      </div>

      {/* 5. Up Next Queue */}
      <div className="border-t pt-3.5" style={{ borderColor: 'var(--border-color)' }}>
        <p className="mb-2 text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
          Up next
        </p>
        <div className="space-y-1 max-h-60 overflow-y-auto scroll-contain pr-0.5">
          {series.episodes.map((ep, idx) => {
            const active = isCurrentSeries && ep.id === currentEpisode.id;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => onSelectEpisode(idx)}
                className="flex w-full items-center gap-2.5 rounded-[10px] border px-2.5 py-2 text-left transition-colors hover:bg-[var(--surface-muted)]"
                style={{
                  borderColor: active ? 'var(--primary)' : 'transparent',
                  backgroundColor: active ? 'var(--badge-bg)' : undefined,
                }}
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10.5px] font-bold tabular-nums"
                  style={{
                    backgroundColor: active ? '#1b5e43' : 'var(--surface-muted)',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span
                  className="min-w-0 flex-1 truncate text-[12.5px] font-semibold"
                  style={{ color: active ? 'var(--primary)' : 'var(--text-primary)' }}
                >
                  {ep.title}
                </span>
                <span
                  className="shrink-0 text-[11px] tabular-nums"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {toBnNum(Math.max(1, Math.round(ep.durationSec / 60)))}m
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
});
SeriesAudioCard.displayName = 'SeriesAudioCard';
