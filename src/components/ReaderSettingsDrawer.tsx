import React, { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { BookmarkItem, LineSpacingId, PageRoute, ReaderSettings } from '../types';
import { FONT_OPTIONS, THEME_OPTIONS } from '../data/seedData';
import { toBnNum } from '../utils/helpers';

interface ReaderSettingsDrawerProps {
  open: boolean;
  settings: ReaderSettings;
  bookmarks: BookmarkItem[];
  onClose: () => void;
  onChange: (next: Partial<ReaderSettings>) => void;
  onReset: () => void;
  onNavigate: (route: PageRoute) => void;
  onRemoveBookmark: (itemId: string) => void;
}

const LIGHT_SWATCH_HEX: Record<string, string> = {
  paper: '#f8f7f4',
  sepia: '#f4ecd8',
  mint: '#eef6f2',
  sky: '#eef4f8',
  clay: '#f5efeb',
  bright: '#ffffff',
};

const DARK_SWATCH_HEX: Record<string, string> = {
  darkblue: '#0b1320',
  ink: '#121212',
  charcoal: '#1e2022',
  forest: '#0f1d18',
  jamun: '#1a1221',
  river: '#0f1c21',
  black: '#000000',
};

export const ReaderSettingsDrawer: React.FC<ReaderSettingsDrawerProps> = React.memo(({
  open,
  settings,
  bookmarks,
  onClose,
  onChange,
  onReset,
  onNavigate,
  onRemoveBookmark,
}) => {
  const [view, setView] = useState<'main' | 'saved'>('main');

  if (!open) return null;

  const spacingOptions: { id: LineSpacingId; label: string; value: string }[] = [
    { id: 'tight', label: 'Tight', value: '1.45' },
    { id: 'normal', label: 'Normal', value: '1.75' },
    { id: 'loose', label: 'Loose', value: '2.1' },
  ];

  const clampedSize = Math.min(150, Math.max(75, settings.fontSize));
  const sliderPct = ((clampedSize - 75) / (150 - 75)) * 100;

  const handleOpenBookmark = (b: BookmarkItem) => {
    if (b.itemType === 'article') onNavigate({ view: 'article', articleId: b.itemId });
    else if (b.itemType === 'poem') onNavigate({ view: 'poems' });
    else if (b.itemType === 'pearl') onNavigate({ view: 'pearls' });
    else if (b.itemType === 'wall') onNavigate({ view: 'wall' });
    else if (b.itemType === 'series') onNavigate({ view: 'series-detail', seriesId: b.itemId });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 no-print">
      <div
        className="absolute inset-0 bg-black/15"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="pointer-events-none mx-auto flex max-w-[1200px] justify-end px-3 pt-[72px] sm:px-8">
        <aside
          role="dialog"
          aria-label="Reader settings"
          className="pointer-events-auto relative z-10 flex w-[380px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-88px)] flex-col overflow-hidden rounded-[20px] border border-[#e5e7eb] bg-white text-[#1f2937] animate-fade"
          style={{
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.12)',
            fontFamily: "'Hind Siliguri', 'Noto Sans Bengali', sans-serif",
          }}
        >
          {/* 1. Header */}
          <div className="flex items-center justify-between px-[20px] pt-[20px] pb-[12px]">
            {view === 'saved' ? (
              <button
                type="button"
                onClick={() => setView('main')}
                className="inline-flex items-center gap-1.5 text-[15px] font-bold text-[#111827] hover:text-[#1b5e43] transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Saved pieces
              </button>
            ) : (
              <h2 className="text-[15px] font-bold text-[#111827]">
                Reader settings
              </h2>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close reader settings"
              className="flex h-7 w-7 items-center justify-center rounded-full bg-[#f3f4f6] text-[#374151] transition-colors hover:bg-[#e5e7eb]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto px-[20px] pb-[16px]">
            {view === 'main' ? (
              <div className="space-y-4">
                {/* 2. Theme Selector with visible text labels underneath every circle */}
                <div className="space-y-3">
                  {/* Light Row (6) */}
                  <div className="grid grid-cols-6 gap-1">
                    {THEME_OPTIONS.light.map((t) => {
                      const active = !settings.autoMatchDevice && settings.theme === t.id;
                      const hex = LIGHT_SWATCH_HEX[t.id] || t.bg;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onChange({ theme: t.id, autoMatchDevice: false })}
                          className="flex flex-col items-center gap-1.5 group"
                          aria-label={t.name}
                        >
                          <span
                            className="flex h-[36px] w-[36px] items-center justify-center rounded-full border text-[15px] font-bold text-[#1f2937] transition-transform group-hover:scale-105"
                            style={{
                              backgroundColor: hex,
                              borderColor: active ? '#2e6b54' : 'rgba(17, 24, 39, 0.16)',
                              boxShadow: active ? '0 0 0 2px #ffffff, 0 0 0 4px #2e6b54' : 'none',
                              fontFamily: "'Noto Serif Bengali', serif",
                            }}
                          >
                            অ
                          </span>
                          <span
                            className={`text-[10.5px] leading-none whitespace-nowrap ${
                              active ? 'font-bold text-[#2e6b54]' : 'font-medium text-[#4b5563]'
                            }`}
                          >
                            {t.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Dark Row (7) */}
                  <div className="grid grid-cols-7 gap-0.5">
                    {THEME_OPTIONS.dark.map((t) => {
                      const active = !settings.autoMatchDevice && settings.theme === t.id;
                      const hex = DARK_SWATCH_HEX[t.id] || t.bg;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => onChange({ theme: t.id, autoMatchDevice: false })}
                          className="flex flex-col items-center gap-1.5 group"
                          aria-label={t.name}
                        >
                          <span
                            className="flex h-[33px] w-[33px] items-center justify-center rounded-full border text-[14px] font-bold text-white transition-transform group-hover:scale-105"
                            style={{
                              backgroundColor: hex,
                              borderColor: active ? '#2e6b54' : 'rgba(255, 255, 255, 0.18)',
                              boxShadow: active ? '0 0 0 2px #ffffff, 0 0 0 4px #2e6b54' : 'none',
                              fontFamily: "'Noto Serif Bengali', serif",
                            }}
                          >
                            অ
                          </span>
                          <span
                            className={`text-[9.5px] leading-none text-center whitespace-nowrap ${
                              active ? 'font-bold text-[#2e6b54]' : 'font-medium text-[#4b5563]'
                            }`}
                          >
                            {t.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Auto-match device button */}
                  <button
                    type="button"
                    onClick={() => onChange({ autoMatchDevice: !settings.autoMatchDevice })}
                    className={`flex w-full items-center justify-center gap-2 rounded-full border px-3 py-2 text-[12.5px] font-semibold transition-colors ${
                      settings.autoMatchDevice
                        ? 'border-[#2e6b54] bg-[#eef6f2] text-[#2e6b54]'
                        : 'border-[#e5e7eb] bg-white text-[#374151] hover:bg-[#f9fafb]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Auto-match device</span>
                  </button>
                </div>

                {/* 3. Bengali Font Selector (2x2 Grid — zero truncation) */}
                <div className="grid grid-cols-2 gap-2">
                  {FONT_OPTIONS.map((f) => {
                    const active = settings.font === f.id;
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onChange({ font: f.id })}
                        className={`rounded-[12px] border-[1.5px] px-2.5 py-2.5 text-center transition-colors ${
                          active
                            ? 'border-[#2e6b54] bg-[#eef6f2]'
                            : 'border-[#e5e7eb] bg-white hover:border-[#d1d5db]'
                        }`}
                      >
                        <p className="text-[10.5px] font-medium text-[#6b7280] leading-tight whitespace-nowrap">
                          {f.name}
                        </p>
                        <p
                          className="mt-1 text-[14px] text-[#111827] leading-snug whitespace-nowrap"
                          style={{ fontFamily: f.family }}
                        >
                          পড়তে আরাম লাগুক
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* 4. Text Size Slider (75% - 150%, step 5%) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#374151]">Text size</span>
                    <span className="font-semibold text-[#2e6b54] tabular-nums">
                      {clampedSize}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => onChange({ fontSize: Math.max(75, clampedSize - 5) })}
                      aria-label="Decrease text size"
                      title="Decrease text size (-5%)"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#e5e7eb] bg-[#f9fafb] text-[12px] font-bold text-[#4b5563] transition-colors hover:border-[#2e6b54] hover:text-[#2e6b54] active:scale-95"
                    >
                      A
                    </button>
                    <input
                      type="range"
                      min={75}
                      max={150}
                      step={5}
                      value={clampedSize}
                      aria-label="Text size"
                      onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
                      className="h-[5px] flex-1 cursor-pointer appearance-none rounded-full outline-none accent-[#2e6b54]"
                      style={{
                        background: `linear-gradient(to right, #2e6b54 0%, #2e6b54 ${sliderPct}%, #e5e7eb ${sliderPct}%, #e5e7eb 100%)`,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => onChange({ fontSize: Math.min(150, clampedSize + 5) })}
                      aria-label="Increase text size"
                      title="Increase text size (+5%)"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[#e5e7eb] bg-[#f9fafb] text-[18px] font-bold text-[#1f2937] transition-colors hover:border-[#2e6b54] hover:text-[#2e6b54] active:scale-95"
                    >
                      A
                    </button>
                  </div>
                </div>

                {/* 5. Line Spacing Segmented Control (1.45 / 1.75 / 2.1) */}
                <div className="space-y-1.5">
                  <p className="text-[12px] font-semibold text-[#374151]">Line spacing</p>
                  <div className="grid grid-cols-3 gap-1 rounded-[10px] bg-[#f3f4f6] p-1">
                    {spacingOptions.map((opt) => {
                      const active = settings.lineSpacing === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChange({ lineSpacing: opt.id })}
                          title={`Line height ${opt.value}`}
                          className={`rounded-[7px] py-1.5 text-[12px] font-semibold transition-all ${
                            active
                              ? 'bg-white text-[#111827] shadow-[0_1px_3px_rgba(0,0,0,0.1)]'
                              : 'text-[#4b5563] hover:text-[#111827]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 6. Saved Pieces Row */}
                <button
                  type="button"
                  onClick={() => setView('saved')}
                  className="flex w-full items-center justify-between rounded-[12px] border border-[#e5e7eb] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#111827] transition-colors hover:bg-[#f9fafb]"
                >
                  <span className="inline-flex items-center gap-2">
                    <Bookmark className="h-4 w-4 text-[#2e6b54]" />
                    Saved pieces
                  </span>
                  <span className="inline-flex items-center gap-1 text-[12px] text-[#6b7280] tabular-nums">
                    {bookmarks.length}
                    <ChevronRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 py-1">
                {bookmarks.length === 0 ? (
                  <div className="py-8 text-center space-y-1.5">
                    <Bookmark className="mx-auto h-7 w-7 text-[#9ca3af]" />
                    <p className="text-[13px] font-semibold text-[#374151]">
                      এখনো কোনো লেখা সংরক্ষিত নেই
                    </p>
                    <p className="text-[11.5px] text-[#6b7280]">
                      পছন্দের লেখায় বুকমার্ক আইকনে ক্লিক করুন।
                    </p>
                  </div>
                ) : (
                  bookmarks.map((b) => (
                    <div
                      key={b.id}
                      className="flex items-start justify-between gap-2 rounded-[10px] border border-[#e5e7eb] bg-[#f9fafb] p-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => handleOpenBookmark(b)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="text-[10.5px] font-semibold text-[#1b5e43]">
                          {b.itemType === 'article'
                            ? 'প্রবন্ধ'
                            : b.itemType === 'poem'
                            ? 'কবিতা'
                            : b.itemType === 'pearl'
                            ? 'ছড়ানো মুক্তা'
                            : b.itemType === 'wall'
                            ? 'দেওয়াল চিত্র'
                            : 'সিরিজ'}
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-[12.5px] font-medium text-[#111827]">
                          {b.title}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveBookmark(b.itemId)}
                        aria-label="মুছে ফেলুন"
                        className="rounded p-1 text-[#6b7280] hover:bg-[#e5e7eb] hover:text-[#111827]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))
                )}
                {bookmarks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate({ view: 'profile', tab: 'saved' });
                      onClose();
                    }}
                    className="w-full pt-1 text-center text-[12px] font-semibold text-[#1b5e43] hover:underline"
                  >
                    সব সংরক্ষিত লেখা ({toBnNum(bookmarks.length)}) →
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between border-t border-[#e5e7eb] bg-[#fcfcfd] px-[18px] py-2.5 text-[11px] text-[#6b7280]">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#374151] hover:text-[#1b5e43] transition-colors"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
            <span>Saved on this device only.</span>
          </div>
        </aside>
      </div>
    </div>
  );
});
ReaderSettingsDrawer.displayName = 'ReaderSettingsDrawer';
