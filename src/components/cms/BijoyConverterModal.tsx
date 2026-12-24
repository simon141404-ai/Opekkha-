import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Check, Copy, Languages, Sparkles, X } from 'lucide-react';
import { convertBijoyToUnicode } from '../../utils/bijoyConverter';
import { copyText } from '../../utils/helpers';

interface BijoyConverterModalProps {
  open: boolean;
  initialText?: string;
  onClose: () => void;
  onInsertUnicode: (unicodeText: string) => void;
  onReplaceBody: (unicodeText: string) => void;
}

const SAMPLE_BIJOY = 'evsjv‡`‡ki mvwnZ¨ I ms¯‹…wZ‡Z A‡cÿv GKwU kvwšÍc~Y© wWwRUvj cÖKvkbv|';

export const BijoyConverterModal: React.FC<BijoyConverterModalProps> = ({
  open,
  initialText = '',
  onClose,
  onInsertUnicode,
  onReplaceBody,
}) => {
  const [source, setSource] = useState(initialText);
  const [forceConvert, setForceConvert] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (open && initialText) {
      setSource(initialText);
    }
  }, [open, initialText]);

  const converted = useMemo(
    () => (source.trim() ? convertBijoyToUnicode(source, forceConvert) : ''),
    [source, forceConvert]
  );

  if (!open) return null;

  const handleCopy = async () => {
    if (!converted) return;
    await copyText(converted);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div
        className="w-full max-w-3xl rounded-xl border p-5 sm:p-6 space-y-4 shadow-2xl"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: '#2d5a4c' }}
            >
              <Languages className="h-4 w-4" />
            </span>
            <div>
              <h3 className="font-editorial text-lg font-bold leading-tight">
                Bijoy (SutonnyMJ) → Unicode রূপান্তরক
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                HTML ট্যাগ ও URL অক্ষুণ্ণ রেখে পুরোনো বিজয় বাংলা লেখা ইউনিকোডে রূপান্তর করুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close converter"
            className="rounded-md p-1.5 hover:bg-[var(--surface-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold">বিজয় / SutonnyMJ (ANSI)</label>
              <button
                type="button"
                onClick={() => setSource(SAMPLE_BIJOY)}
                className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
                style={{ color: '#2d5a4c' }}
              >
                <Sparkles className="h-3 w-3" /> নমুনা বসান
              </button>
            </div>
            <textarea
              rows={8}
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="পুরোনো বিজয় / SutonnyMJ টেক্সট এখানে পেস্ট করুন..."
              className="w-full rounded-lg border p-3 font-mono text-xs leading-relaxed outline-none resize-y"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label className="font-semibold inline-flex items-center gap-1">
                <ArrowRight className="h-3 w-3" style={{ color: '#2d5a4c' }} />
                ইউনিকোড বাংলা (ফলাফল)
              </label>
              <button
                type="button"
                disabled={!converted}
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium disabled:opacity-40"
                style={{ borderColor: 'var(--border)' }}
              >
                {copied ? <Check className="h-3 w-3" style={{ color: '#2d5a4c' }} /> : <Copy className="h-3 w-3" />}
                {copied ? 'কপি হয়েছে' : 'কপি'}
              </button>
            </div>
            <textarea
              rows={8}
              readOnly
              value={converted}
              placeholder="রূপান্তরিত ইউনিকোড বাংলা লেখা এখানে দেখা যাবে..."
              className="w-full rounded-lg border p-3 font-editorial text-sm leading-[1.85] outline-none resize-y"
              style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <label className="flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <input
              type="checkbox"
              checked={forceConvert}
              onChange={(e) => setForceConvert(e.target.checked)}
            />
            মিশ্র লেখাতেও জোরপূর্বক রূপান্তর করুন (Force Convert)
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border px-3 py-1.5 text-xs"
              style={{ borderColor: 'var(--border)' }}
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={!converted}
              onClick={() => {
                onReplaceBody(converted);
                onClose();
              }}
              className="rounded-md border px-3.5 py-1.5 text-xs font-medium disabled:opacity-40"
              style={{ borderColor: '#2d5a4c', color: '#2d5a4c' }}
            >
              পুরো লেখা প্রতিস্থাপন
            </button>
            <button
              type="button"
              disabled={!converted}
              onClick={() => {
                onInsertUnicode(converted);
                onClose();
              }}
              className="rounded-md px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
              style={{ backgroundColor: '#2d5a4c' }}
            >
              এডিটরে যুক্ত করুন
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
