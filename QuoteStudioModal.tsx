import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, RectangleVertical, Square, X } from 'lucide-react';
import {
  downloadQuoteAsPng,
  QUOTE_THEMES,
  QuoteAspectRatio,
  QuoteThemeId,
  renderQuoteToCanvas,
} from '../utils/quotePng';

interface QuoteStudioModalProps {
  open: boolean;
  initialQuote: string;
  articleTitle: string;
  authorName: string;
  siteName?: string;
  onClose: () => void;
}

export const QuoteStudioModal: React.FC<QuoteStudioModalProps> = ({
  open,
  initialQuote,
  articleTitle,
  authorName,
  siteName = 'অপেক্ষা',
  onClose,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [quote, setQuote] = useState(initialQuote);
  const [author, setAuthor] = useState(authorName);
  const [theme, setTheme] = useState<QuoteThemeId>('forest');
  const [ratio, setRatio] = useState<QuoteAspectRatio>('square');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open) {
      setQuote(initialQuote);
      setAuthor(authorName);
      setCopied(false);
    }
  }, [open, initialQuote, authorName]);

  useEffect(() => {
    if (!open || !canvasRef.current) return;
    let active = true;
    const paint = () => {
      if (!active || !canvasRef.current) return;
      renderQuoteToCanvas(canvasRef.current, {
        quote: quote || ' ',
        articleTitle,
        authorName: author || authorName,
        siteName,
        theme,
        ratio,
      });
    };
    paint();
    if (document.fonts?.ready) {
      void document.fonts.ready.then(paint);
    }
    return () => {
      active = false;
    };
  }, [open, quote, articleTitle, author, authorName, siteName, theme, ratio]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleDownload = () => {
    if (!quote.trim()) return;
    downloadQuoteAsPng(quote.trim(), articleTitle, author.trim() || authorName, siteName, theme, ratio);
  };

  const handleCopy = () => {
    const text = `“${quote.trim()}”\n— ${author.trim() || authorName} (${articleTitle})`;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 no-print">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px]" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="Quote PNG Studio"
        className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border shadow-2xl animate-fade"
        style={{ backgroundColor: 'var(--bg-card)', borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div>
            <h2 className="text-sm font-bold tracking-tight">Quote PNG Studio</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Pick a literary theme and aspect ratio for sharing
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 items-center justify-center rounded-full border hover:bg-[var(--surface-muted)]"
            style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid flex-1 gap-6 overflow-y-auto p-5 md:grid-cols-12">
          {/* Live Preview */}
          <div
            className="md:col-span-7 flex items-center justify-center rounded-xl border p-4"
            style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-color)' }}
          >
            <canvas
              ref={canvasRef}
              className={`max-w-full rounded-lg shadow-md ${
                ratio === 'story' ? 'max-h-[460px] w-auto aspect-[9/16]' : 'max-h-[420px] w-auto aspect-square'
              }`}
            />
          </div>

          {/* Controls */}
          <div className="md:col-span-5 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              {/* Ratio Picker */}
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  Format
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRatio('square')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors"
                    style={{
                      borderColor: ratio === 'square' ? 'var(--primary)' : 'var(--border-color)',
                      backgroundColor: ratio === 'square' ? 'var(--badge-bg)' : 'var(--bg-card)',
                      color: ratio === 'square' ? 'var(--primary)' : 'var(--text-primary)',
                    }}
                  >
                    <Square className="h-3.5 w-3.5" />
                    1:1 Square
                  </button>
                  <button
                    type="button"
                    onClick={() => setRatio('story')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors"
                    style={{
                      borderColor: ratio === 'story' ? 'var(--primary)' : 'var(--border-color)',
                      backgroundColor: ratio === 'story' ? 'var(--badge-bg)' : 'var(--bg-card)',
                      color: ratio === 'story' ? 'var(--primary)' : 'var(--text-primary)',
                    }}
                  >
                    <RectangleVertical className="h-3.5 w-3.5" />
                    9:16 Story
                  </button>
                </div>
              </div>

              {/* Theme Picker */}
              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  Theme
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {QUOTE_THEMES.map((t) => {
                    const active = theme === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTheme(t.id)}
                        className="flex flex-col items-center gap-1.5 rounded-lg p-1.5 transition-colors hover:bg-[var(--surface-muted)]"
                      >
                        <span
                          className="flex h-9 w-9 items-center justify-center rounded-full border-2 text-xs font-bold shadow-xs transition-transform"
                          style={{
                            backgroundColor: t.swatch,
                            color: t.text,
                            borderColor: active ? '#1b5e43' : 'rgba(128,128,128,0.28)',
                            transform: active ? 'scale(1.06)' : 'scale(1)',
                          }}
                        >
                          অ
                        </span>
                        <span className="text-[10.5px] font-medium" style={{ color: active ? 'var(--primary)' : 'var(--text-secondary)' }}>
                          {t.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Editable Quote */}
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  Quote text
                </label>
                <textarea
                  rows={4}
                  value={quote}
                  onChange={(e) => setQuote(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm leading-relaxed outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>

              {/* Author Override */}
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                  Attribution
                </label>
                <input
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  className="w-full rounded-lg border px-3 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-primary)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-color)' }}>
              <button
                type="button"
                onClick={handleDownload}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1b5e43] px-4 py-2.5 text-xs font-semibold text-white transition-opacity hover:opacity-90"
              >
                <Download className="h-3.5 w-3.5" />
                Download PNG
              </button>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3.5 py-2.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
              >
                {copied ? <Check className="h-3.5 w-3.5 text-[#1b5e43]" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Copied' : 'Copy text'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
