import React from 'react';
import { Bookmark, Download, Share2 } from 'lucide-react';
import { WallImage } from '../types';

const PALETTES: Record<WallImage['palette'], { bg: string; fg: string; accent: string; line: string }> = {
  forest: { bg: '#1D4130', fg: '#F8F5EE', accent: '#D5A65A', line: 'rgba(213,166,90,0.38)' },
  terracotta: { bg: '#7A3E2D', fg: '#FAF4ED', accent: '#E5BE8A', line: 'rgba(229,190,138,0.38)' },
  indigo: { bg: '#1F2D46', fg: '#F3F6FA', accent: '#D5A65A', line: 'rgba(213,166,90,0.36)' },
  parchment: { bg: '#F2E9D8', fg: '#2C241B', accent: '#286B4B', line: 'rgba(40,107,75,0.32)' },
};

interface WallPosterProps {
  poster: WallImage;
  saved: boolean;
  onToggleSave: () => void;
  onDownload: () => void;
  onShare: () => void;
}

export const WallPosterCard: React.FC<WallPosterProps> = React.memo(({
  poster,
  saved,
  onToggleSave,
  onDownload,
  onShare,
}) => {
  const p = PALETTES[poster.palette];

  return (
    <article
      className="group flex flex-col overflow-hidden rounded-lg border transition-transform duration-200 hover:-translate-y-0.5"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <div
        className="relative aspect-[4/5] w-full flex flex-col items-center justify-between p-6 text-center select-none"
        style={{ backgroundColor: p.bg, color: p.fg }}
      >
        {/* Architectural hairline frame */}
        <div
          className="pointer-events-none absolute inset-3 rounded-sm border"
          style={{ borderColor: p.line }}
        />

        {/* Minimal geometric motif */}
        <div className="relative z-10 mt-2 flex flex-col items-center gap-2">
          <svg
            viewBox="0 0 80 34"
            className="h-7 w-16 opacity-80"
            fill="none"
            aria-hidden="true"
          >
            {poster.pattern === 'arch' && (
              <>
                <path d="M12 32 Q40 4 68 32" stroke={p.accent} strokeWidth="1.5" />
                <circle cx="40" cy="18" r="2.5" fill={p.accent} />
              </>
            )}
            {poster.pattern === 'star' && (
              <>
                <polygon
                  points="40,4 44,14 55,14 46,20 49,30 40,24 31,30 34,20 25,14 36,14"
                  stroke={p.accent}
                  strokeWidth="1.3"
                  fill="none"
                />
              </>
            )}
            {poster.pattern === 'lines' && (
              <>
                <line x1="12" y1="12" x2="68" y2="12" stroke={p.accent} strokeWidth="1.2" />
                <line x1="24" y1="20" x2="56" y2="20" stroke={p.accent} strokeWidth="1.2" />
                <circle cx="40" cy="27" r="2" fill={p.accent} />
              </>
            )}
            {poster.pattern === 'botanical' && (
              <>
                <path d="M40 30 V8" stroke={p.accent} strokeWidth="1.3" />
                <path d="M40 22 Q26 20 26 11 Q36 12 40 22" stroke={p.accent} strokeWidth="1.2" />
                <path d="M40 22 Q54 20 54 11 Q44 12 40 22" stroke={p.accent} strokeWidth="1.2" />
              </>
            )}
          </svg>
          <span
            className="text-xs tracking-wide font-medium"
            style={{ color: p.accent }}
          >
            {poster.category}
          </span>
        </div>

        <p className="relative z-10 whitespace-pre-line font-editorial text-xl sm:text-2xl font-semibold leading-relaxed">
          {poster.quote}
        </p>

        <div className="relative z-10 mb-1 flex flex-col items-center gap-2">
          <div className="h-px w-10" style={{ backgroundColor: p.accent }} />
          <span className="text-xs opacity-90">{poster.attribution}</span>
        </div>
      </div>

      <div
        className="flex items-center justify-between px-3.5 py-2.5 border-t text-xs"
        style={{ borderColor: 'var(--border)' }}
      >
        <span className="font-medium truncate pr-2" style={{ color: 'var(--text)' }}>
          {poster.title}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onToggleSave}
            aria-label={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
            className="flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:opacity-80"
            style={{
              color: saved ? 'var(--primary)' : 'var(--text-muted)',
              backgroundColor: saved ? 'var(--badge-bg)' : 'transparent',
            }}
          >
            <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={onDownload}
            aria-label="ডাউনলোড করুন"
            className="flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
          >
            <Download className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onShare}
            aria-label="শেয়ার করুন"
            className="flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
          >
            <Share2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    </article>
  );
});
WallPosterCard.displayName = 'WallPosterCard';
