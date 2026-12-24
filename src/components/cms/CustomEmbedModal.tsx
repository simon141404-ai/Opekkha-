import React, { useMemo, useState } from 'react';
import { Code2, Columns2, MessageSquareQuote, PlayCircle, Sparkles, StickyNote, X } from 'lucide-react';
import { buildSafeEmbedHtml, sanitizeCmsHtml } from '../../utils/bijoyConverter';

interface CustomEmbedModalProps {
  open: boolean;
  onClose: () => void;
  onInsertEmbed: (safeHtml: string) => void;
}

const PRESETS = [
  {
    id: 'video',
    label: 'YouTube / Vimeo / Spotify',
    icon: PlayCircle,
    placeholder: 'https://www.youtube.com/watch?v=... বা iframe কোড পেস্ট করুন',
    template: '',
  },
  {
    id: 'callout',
    label: 'Callout বক্স',
    icon: Sparkles,
    placeholder: '',
    template: `<aside class="cms-callout">\n  <p><strong>গুরুত্বপূর্ণ নোট:</strong> এখানে পাঠকের দৃষ্টি আকর্ষণ করার মতো মূল কথাটি লিখুন।</p>\n</aside>`,
  },
  {
    id: 'quote',
    label: 'উদ্ধৃতি কার্ড',
    icon: MessageSquareQuote,
    placeholder: '',
    template: `<div class="cms-quote-card">\n  <p style="font-size:1.2rem;font-weight:600;margin-bottom:0.4rem;">“ধৈর্য এমন এক আলো, যা দীর্ঘ রাতের শেষে শান্তির ভোর এনে দেয়।”</p>\n  <small style="opacity:0.75;">— অপেক্ষা সম্পাদকীয়</small>\n</div>`,
  },
  {
    id: 'twocol',
    label: '২-কলাম গ্রিড',
    icon: Columns2,
    placeholder: '',
    template: `<div class="cms-two-col">\n  <div>\n    <h4>প্রথম দিক</h4>\n    <p>প্রথম কলামের সংক্ষিপ্ত ব্যাখ্যা এখানে লিখুন।</p>\n  </div>\n  <div>\n    <h4>দ্বিতীয় দিক</h4>\n    <p>দ্বিতীয় কলামের সংক্ষিপ্ত ব্যাখ্যা এখানে লিখুন।</p>\n  </div>\n</div>`,
  },
  {
    id: 'footnote',
    label: 'তথ্যসূত্র',
    icon: StickyNote,
    placeholder: '',
    template: `<aside class="cms-footnote">\n  <strong>তথ্যসূত্র:</strong> গ্রন্থ বা প্রবন্ধের নাম, লেখক ও পৃষ্ঠা নম্বর উল্লেখ করুন।\n</aside>`,
  },
  {
    id: 'raw',
    label: 'কাস্টম HTML',
    icon: Code2,
    placeholder: '<div class="cms-callout">...</div>',
    template: `<div style="padding:14px 16px;border-left:4px solid #2d5a4c;border-radius:0 8px 8px 0;">\n  আপনার কাস্টম HTML ব্লক লিখুন...\n</div>`,
  },
] as const;

export const CustomEmbedModal: React.FC<CustomEmbedModalProps> = ({
  open,
  onClose,
  onInsertEmbed,
}) => {
  const [activePreset, setActivePreset] = useState<string>('video');
  const [draft, setDraft] = useState<string>('');

  const safePreviewHtml = useMemo(() => {
    if (!draft.trim()) return '';
    return activePreset === 'video' ? buildSafeEmbedHtml(draft) : sanitizeCmsHtml(draft);
  }, [draft, activePreset]);

  if (!open) return null;

  const currentPreset = PRESETS.find((p) => p.id === activePreset) || PRESETS[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border p-5 sm:p-6 space-y-4 shadow-2xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: '#2d5a4c' }}
            >
              <Code2 className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-editorial text-lg font-bold leading-tight">কাস্টম HTML ও মিডিয়া এমবেড</h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                YouTube/Vimeo/Spotify লিংক বা নিরাপদ কাস্টম HTML ব্লক যোগ করুন (XSS-সুরক্ষিত)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close embed modal"
            className="rounded-md p-1.5 hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => {
            const Icon = preset.icon;
            const selected = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setActivePreset(preset.id);
                  if (preset.template) setDraft(preset.template);
                  else setDraft('');
                }}
                className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: selected ? '#2d5a4c' : 'var(--bg)',
                  borderColor: selected ? '#2d5a4c' : 'var(--border)',
                  color: selected ? '#ffffff' : 'var(--text)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-semibold">
            {activePreset === 'video' ? 'মিডিয়া URL বা Iframe কোড' : 'HTML স্নিপেট'}
          </label>
          <textarea
            rows={activePreset === 'video' ? 3 : 6}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            spellCheck={false}
            placeholder={
              currentPreset.placeholder || '<div>আপনার HTML কোড এখানে লিখুন...</div>'
            }
            className="w-full rounded-lg border p-3 font-mono text-xs leading-relaxed outline-none resize-y"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
        </div>

        {safePreviewHtml && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold" style={{ color: '#2d5a4c' }}>
              লাইভ নিরাপদ প্রিভিউ
            </p>
            <div
              className="rounded-lg border p-4 cms-html-content max-h-60 overflow-y-auto"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
              dangerouslySetInnerHTML={{ __html: safePreviewHtml }}
            />
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border px-3.5 py-1.5 text-xs"
            style={{ borderColor: 'var(--border)' }}
          >
            বাতিল
          </button>
          <button
            type="button"
            disabled={!safePreviewHtml}
            onClick={() => {
              onInsertEmbed(safePreviewHtml);
              setDraft('');
              onClose();
            }}
            className="rounded-md px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
            style={{ backgroundColor: '#2d5a4c' }}
          >
            এমবেড যুক্ত করুন
          </button>
        </div>
      </div>
    </div>
  );
};
