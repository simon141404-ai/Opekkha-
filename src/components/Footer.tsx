import React from 'react';
import { Rss } from 'lucide-react';
import { PageRoute } from '../types';
import { formatBengaliYear } from '../utils/helpers';
import { PWAInstallButton } from './PWAHelpers';

interface FooterProps {
  siteName: string;
  tagline?: string;
  onNavigate: (route: PageRoute) => void;
  onDownloadArticlesRSS: () => void;
  onDownloadAudioRSS: () => void;
  hasActiveAudio: boolean;
}

export const Footer: React.FC<FooterProps> = React.memo(({
  siteName,
  onNavigate,
  onDownloadArticlesRSS,
  onDownloadAudioRSS,
  hasActiveAudio,
}) => {
  const currentYearBn = formatBengaliYear();

  return (
    <footer
      className={`border-t mt-20 cv-auto-sm transition-colors ${hasActiveAudio ? 'pb-24' : 'pb-8'}`}
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10">
        {/* Top Row: Clean 2-Column Split */}
        <div className="flex flex-col gap-7 sm:flex-row sm:items-start sm:justify-between pb-8">
          {/* Left: Only Brand Icon + Bold Emerald Brand Name */}
          <div className="flex items-center">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'home' })}
              className="flex items-center gap-2.5 text-left"
              aria-label={siteName}
            >
              <span
                className="flex h-9 w-9 items-center justify-center rounded-md font-editorial text-lg font-bold"
                style={{ backgroundColor: '#1E6B47', color: '#ffffff' }}
              >
                অ
              </span>
              <span
                className="font-editorial text-2xl font-bold tracking-tight"
                style={{ color: '#1E6B47' }}
              >
                {siteName}
              </span>
            </button>
          </div>

          {/* Right: Right-Aligned 3-Line Vertical Stack */}
          <div className="flex flex-col gap-2.5 sm:items-end text-sm">
            {/* Line 1: Legal / Contact Links */}
            <div
              className="flex flex-wrap items-center gap-x-5 gap-y-1.5 sm:justify-end"
              style={{ color: 'var(--text)' }}
            >
              <button
                type="button"
                onClick={() => onNavigate({ view: 'contact' })}
                className="hover:text-[#1E6B47] transition-colors whitespace-nowrap"
              >
                যোগাযোগ
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'terms' })}
                className="hover:text-[#1E6B47] transition-colors whitespace-nowrap"
              >
                শর্তাবলী
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ view: 'privacy' })}
                className="hover:text-[#1E6B47] transition-colors whitespace-nowrap"
              >
                গোপনীয়তা নীতি
              </button>
            </div>

            {/* Line 2: Social Links */}
            <div
              className="flex items-center gap-x-4 sm:justify-end text-xs font-medium"
              style={{ color: 'var(--text-muted)' }}
            >
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#1E6B47] transition-colors"
              >
                Facebook
              </a>
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noreferrer"
                className="hover:text-[#1E6B47] transition-colors"
              >
                YouTube
              </a>
            </div>

            {/* Line 3: RSS Feed Links */}
            <div
              className="flex items-center gap-x-4 sm:justify-end text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <button
                type="button"
                onClick={onDownloadArticlesRSS}
                className="inline-flex items-center gap-1.5 hover:text-[#1E6B47] transition-colors whitespace-nowrap"
              >
                <Rss className="h-3.5 w-3.5" style={{ color: '#1E6B47' }} />
                Articles RSS
              </button>
              <button
                type="button"
                onClick={onDownloadAudioRSS}
                className="inline-flex items-center gap-1.5 hover:text-[#1E6B47] transition-colors whitespace-nowrap"
              >
                <Rss className="h-3.5 w-3.5" style={{ color: '#1E6B47' }} />
                Audio RSS
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div
          className="border-t pt-5 flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            © {currentYearBn} {siteName}
          </p>
          <PWAInstallButton />
        </div>
      </div>
    </footer>
  );
});
Footer.displayName = 'Footer';
