import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookDown,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  CloudDownload,
  Copy,
  FileDown,
  Flag,
  Heart,
  Highlighter,
  ImageDown,
  Link2,
  List,
  Loader2,
  Maximize2,
  Minimize2,
  Printer,
  Share2,
  StickyNote,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Article,
  BookmarkCollection,
  CommentItem,
  PageRoute,
  ReadingNote,
  UserProfile,
} from '../types';
import { calculateReadingTimeMinutes, extractHeadings, formatViews, toBnNum } from '../utils/helpers';
import { looksLikeHtml, sanitizeCmsHtml } from '../utils/bijoyConverter';
import { speakBengali, stopSpeaking } from '../utils/audioSynth';
import {
  isArticleSavedOffline,
  removeArticleOffline,
  saveArticleOffline,
} from '../utils/offlineArticles';
import { QuoteStudioModal } from './QuoteStudioModal';
import { ArticleAudioPlayer } from './ArticleAudioPlayer';
import { VirtualizedWindowList } from './VirtualizedList';

interface ArticleViewProps {
  article: Article;
  allArticles: Article[];
  comments: CommentItem[];
  collections: BookmarkCollection[];
  notes: ReadingNote[];
  user: UserProfile | null;
  saved: boolean;
  onToggleBookmark: (collectionId?: string) => void;
  onOpenReaderSettings: () => void;
  onNavigate: (route: PageRoute) => void;
  onUpdateProgress: (progress: number) => void;
  onAddComment: (body: string, parentId?: string) => void;
  onEditComment: (commentId: string, body: string) => void;
  onLikeComment: (commentId: string) => void;
  onDeleteComment: (commentId: string) => void;
  onFlagComment: (commentId: string) => void;
  onAddNote: (quote: string, note: string) => void;
  onDeleteNote: (noteId: string) => void;
  onCopyLink: () => void;
  onShare: () => void;
  onExportPdf: () => void;
  onExportEpub?: (contentEl: HTMLElement | null) => Promise<void>;
  onSignIn: () => void;
  fontSizePct?: number;
  onCycleFontSize?: () => void;
  onFocusModeChange?: (active: boolean) => void;
  onNotify?: (message: string) => void;
}

export const ArticleView: React.FC<ArticleViewProps> = React.memo(({
  article,
  allArticles,
  comments,
  collections,
  notes,
  user,
  saved,
  onToggleBookmark,
  onOpenReaderSettings,
  onNavigate,
  onUpdateProgress,
  onAddComment,
  onEditComment,
  onLikeComment,
  onDeleteComment,
  onFlagComment,
  onAddNote,
  onDeleteNote,
  onCopyLink,
  onShare,
  onExportPdf,
  onExportEpub,
  onSignIn,
  fontSizePct = 100,
  onCycleFontSize,
  onFocusModeChange,
  onNotify,
}) => {
  const proseRef = useRef<HTMLDivElement>(null);
  const topProgressRef = useRef<HTMLDivElement>(null);
  const headingOffsetsRef = useRef<{ id: string; top: number }[]>([]);
  const scrollHeightRef = useRef<number>(0);
  const [exportingEpub, setExportingEpub] = useState(false);
  const [selectionPopup, setSelectionPopup] = useState<{ text: string; top: number; left: number } | null>(null);
  const [progress, setProgress] = useState(0);
  const [distractionFree, setDistractionFree] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [activeHighlight, setActiveHighlight] = useState<{ note: ReadingNote; top: number; left: number } | null>(null);
  const [quoteStudioText, setQuoteStudioText] = useState<string | null>(null);
  const [savedOffline, setSavedOffline] = useState<boolean>(() => isArticleSavedOffline(article.id));
  const [savingOffline, setSavingOffline] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteQuote, setNoteQuote] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [showColPicker, setShowColPicker] = useState(false);

  // Inline text selection listener inside article body
  useEffect(() => {
    const handleSelection = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !proseRef.current) {
        setSelectionPopup(null);
        return;
      }
      const text = sel.toString().trim();
      if (text.length < 6) {
        setSelectionPopup(null);
        return;
      }
      const anchorNode = sel.anchorNode;
      if (!anchorNode || !proseRef.current.contains(anchorNode)) {
        setSelectionPopup(null);
        return;
      }
      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect.width && !rect.height) return;
      const top = Math.max(76, rect.top - 48);
      const left = Math.min(window.innerWidth - 150, Math.max(150, rect.left + rect.width / 2));
      setSelectionPopup({ text: text.slice(0, 420), top, left });
    };

    document.addEventListener('mouseup', handleSelection);
    document.addEventListener('touchend', handleSelection);
    return () => {
      document.removeEventListener('mouseup', handleSelection);
      document.removeEventListener('touchend', handleSelection);
    };
  }, []);

  const parsedHeadings = useMemo(() => extractHeadings(article.body), [article.body]);
  // TOC entries come from the rendered prose so anchors always match a real element,
  // even when the body is HTML from the CMS instead of markdown.
  const [renderedHeadings, setRenderedHeadings] = useState<typeof parsedHeadings>([]);
  const headings = renderedHeadings.length > 0 ? renderedHeadings : parsedHeadings;
  const articleNotes = useMemo(
    () => notes.filter((n) => n.articleId === article.id),
    [notes, article.id]
  );

  // Memoize HTML sanitization so scrolling never re-sanitizes the article body
  const bodyIsHtml = useMemo(() => looksLikeHtml(article.body), [article.body]);
  const sanitizedBodyHtml = useMemo(
    () => (bodyIsHtml ? sanitizeCmsHtml(article.body) : ''),
    [bodyIsHtml, article.body]
  );

  // Live word-count based reading time (200 words per minute for Bengali)
  const totalReadMin = useMemo(
    () => calculateReadingTimeMinutes(`${article.title} ${article.subtitle} ${article.body}`),
    [article.title, article.subtitle, article.body]
  );
  const minutesLeft = Math.max(0, Math.ceil(totalReadMin * (1 - progress / 100)));
  const fontScaleLabel = fontSizePct >= 130 ? 'XL' : fontSizePct >= 115 ? 'L' : 'M';

  const { prevArticle, nextArticle, related } = useMemo(() => {
    const idx = allArticles.findIndex((a) => a.id === article.id);
    const prev = idx > 0 ? allArticles[idx - 1] : null;
    const next = idx >= 0 && idx < allArticles.length - 1 ? allArticles[idx + 1] : null;
    const rel = allArticles
      .filter((a) => a.id !== article.id && a.status === 'published')
      .sort((a, b) => (a.category === article.category ? -1 : b.category === article.category ? 1 : 0))
      .slice(0, 3);
    return { prevArticle: prev, nextArticle: next, related: rel };
  }, [allArticles, article.id, article.category]);

  const { rootComments, repliesByParent, totalApprovedComments } = useMemo(() => {
    const approved = comments.filter((c) => c.articleId === article.id && c.status !== 'flagged');
    const roots: CommentItem[] = [];
    const replyMap = new Map<string, CommentItem[]>();
    for (const c of approved) {
      if (!c.parentId) {
        roots.push(c);
      } else {
        const list = replyMap.get(c.parentId);
        if (list) list.push(c);
        else replyMap.set(c.parentId, [c]);
      }
    }
    return { rootComments: roots, repliesByParent: replyMap, totalApprovedComments: approved.length };
  }, [comments, article.id]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    stopSpeaking();
    setSpeaking(false);
    setActiveHighlight(null);
    setSavedOffline(isArticleSavedOffline(article.id));
    setMobileTocOpen(false);
    return () => stopSpeaking();
  }, [article.id]);

  // Sync Zen focus mode with parent shell & allow Esc exit
  useEffect(() => {
    onFocusModeChange?.(distractionFree);
    return () => {
      if (distractionFree) onFocusModeChange?.(false);
    };
  }, [distractionFree, onFocusModeChange]);

  useEffect(() => {
    if (!distractionFree && !activeHighlight) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeHighlight) {
          setActiveHighlight(null);
        } else if (distractionFree) {
          setDistractionFree(false);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [distractionFree, activeHighlight]);

  // Measure & cache layout offsets so scrolling never triggers forced reflows
  const measureOffsets = useCallback(() => {
    const sy = window.scrollY;
    scrollHeightRef.current = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    headingOffsetsRef.current = headings
      .map((h) => {
        const el = document.getElementById(h.id);
        return el ? { id: h.id, top: el.getBoundingClientRect().top + sy } : null;
      })
      .filter((x): x is { id: string; top: number } => x !== null);
  }, [headings]);

  // Single rAF-throttled scroll listener for both reading progress & TOC scroll spy
  useEffect(() => {
    let rafId = 0;
    const updateFromScroll = () => {
      rafId = 0;
      const sy = window.scrollY;
      const total = scrollHeightRef.current;
      if (total > 0) {
        const ratio = Math.max(0, Math.min(1, sy / total));
        if (topProgressRef.current) {
          topProgressRef.current.style.transform = `scaleX(${ratio})`;
        }
        const pct = Math.round(ratio * 100);
        setProgress((prev) => (prev === pct ? prev : pct));
      }

      const cached = headingOffsetsRef.current;
      if (cached.length > 0) {
        const offset = distractionFree ? 96 : 140;
        let current = cached[0].id;
        for (let i = 0; i < cached.length; i++) {
          if (cached[i].top - sy <= offset) {
            current = cached[i].id;
          } else {
            break;
          }
        }
        setActiveHeadingId((prev) => (prev === current ? prev : current));
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateFromScroll);
    };
    const onResize = () => {
      measureOffsets();
      onScroll();
    };

    measureOffsets();
    updateFromScroll();

    const ro =
      typeof ResizeObserver !== 'undefined' && proseRef.current
        ? new ResizeObserver(() => measureOffsets())
        : null;
    if (ro && proseRef.current) ro.observe(proseRef.current);

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  }, [measureOffsets, distractionFree, article.id, fontSizePct]);

  // Read the headings back from the rendered body: guarantees the TOC points at
  // elements that actually exist (markdown blocks, CMS HTML, CRLF text alike).
  useLayoutEffect(() => {
    const root = proseRef.current;
    if (!root) {
      setRenderedHeadings([]);
      return;
    }
    const next = Array.from(root.querySelectorAll<HTMLElement>('h2, h3'))
      .map((el, index) => {
        if (!el.id) el.id = `sec-${index}`;
        return {
          id: el.id,
          text: (el.textContent || '').trim(),
          level: (el.tagName === 'H3' ? 3 : 2) as 2 | 3,
        };
      })
      .filter((h) => h.text.length > 0);
    setRenderedHeadings((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
  }, [article.id, article.body, fontSizePct, distractionFree]);

  const scrollToHeading = useCallback(
    (id: string) => {
      const el = document.getElementById(id);
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY - (distractionFree ? 72 : 88);
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
      setActiveHeadingId(id);
      setMobileTocOpen(false);
    },
    [distractionFree]
  );

  const tocCard = headings.length > 0 && (
    <div
      className="rounded-xl border p-4"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <p className="text-xs font-semibold mb-3 inline-flex items-center gap-1.5" style={{ color: 'var(--text)' }}>
        <List className="h-3.5 w-3.5" style={{ color: 'var(--primary)' }} />
        Table of contents
      </p>
      <ul className="space-y-1 text-sm border-l" style={{ borderColor: 'var(--border)' }}>
        {headings.map((h) => {
          const active = activeHeadingId === h.id;
          return (
            <li key={h.id} className={h.level === 3 ? 'pl-4' : ''}>
              <button
                type="button"
                onClick={() => scrollToHeading(h.id)}
                className="-ml-[1.5px] block w-full border-l-2 py-1 pl-3 text-left text-[13px] leading-snug transition-colors"
                style={{
                  borderColor: active ? '#1b5e43' : 'transparent',
                  color: active ? 'var(--primary)' : 'var(--text-muted)',
                  fontWeight: active ? 600 : 400,
                }}
              >
                {h.text}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  const relatedCard = related.length > 0 && (
    <div
      className="rounded-xl border p-4"
      style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
    >
      <p className="text-xs font-semibold mb-3" style={{ color: 'var(--text)' }}>
        আরও পড়ুন
      </p>
      <ul className="space-y-4">
        {related.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'article', articleId: r.id })}
              className="text-left group"
            >
              <p className="text-[11px]" style={{ color: 'var(--primary)' }}>
                {r.category}
              </p>
              <p className="font-editorial text-sm font-bold mt-0.5 group-hover:underline">
                {r.title}
              </p>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );

  const handleToggleOffline = async () => {
    if (savingOffline) return;
    setSavingOffline(true);
    try {
      if (savedOffline) {
        await removeArticleOffline(article.id);
        setSavedOffline(false);
        onNotify?.('অফলাইন কপি সরানো হয়েছে');
      } else {
        const ok = await saveArticleOffline(article);
        if (ok) {
          setSavedOffline(true);
          onNotify?.('লেখাটি অফলাইনে পড়ার জন্য সংরক্ষিত হয়েছে');
        } else {
          onNotify?.('অফলাইনে সংরক্ষণ করা যায়নি');
        }
      }
    } finally {
      setSavingOffline(false);
    }
  };

  useEffect(() => {
    if (progress > 5) {
      const t = window.setTimeout(() => onUpdateProgress(progress), 1200);
      return () => window.clearTimeout(t);
    }
  }, [progress, onUpdateProgress]);

  const toggleTTS = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
    } else {
      const started = speakBengali(`${article.title}. ${article.body}`, () => setSpeaking(false));
      setSpeaking(started);
    }
  };

  const activeHighlightId = activeHighlight?.note.id ?? null;

  const renderedBlocks = useMemo(() => {
    if (bodyIsHtml) {
      return (
        <div
          className="cms-html-content space-y-4 leading-[1.9]"
          dangerouslySetInnerHTML={{ __html: sanitizedBodyHtml }}
        />
      );
    }

    const highlightNotes = articleNotes.filter(
      (n): n is ReadingNote & { quote: string } => typeof n.quote === 'string' && n.quote.trim().length >= 4
    );
    const sortedNotes =
      highlightNotes.length > 0
        ? [...highlightNotes].sort((a, b) => b.quote.trim().length - a.quote.trim().length)
        : [];

    const renderTextWithHighlights = (text: string): React.ReactNode => {
      if (sortedNotes.length === 0) return text;

      const segments: { text: string; note?: ReadingNote }[] = [{ text }];

      for (const note of sortedNotes) {
        const target = note.quote.trim();
        for (let idx = 0; idx < segments.length; idx++) {
          const seg = segments[idx];
          if (seg.note) continue;
          const pos = seg.text.indexOf(target);
          if (pos === -1) continue;
          const before = seg.text.slice(0, pos);
          const match = seg.text.slice(pos, pos + target.length);
          const after = seg.text.slice(pos + target.length);
          const replacement: { text: string; note?: ReadingNote }[] = [];
          if (before) replacement.push({ text: before });
          replacement.push({ text: match, note });
          if (after) replacement.push({ text: after });
          segments.splice(idx, 1, ...replacement);
          idx += replacement.length - 1;
        }
      }

      if (segments.length === 1 && !segments[0].note) return text;

      return segments.map((seg, i) =>
        seg.note ? (
          <mark
            key={`${seg.note.id}-${i}`}
            className={`prose-highlight ${activeHighlightId === seg.note.id ? 'is-active' : ''}`}
            role="button"
            tabIndex={0}
            title={seg.note.note}
            onClick={(e) => {
              e.stopPropagation();
              const rect = e.currentTarget.getBoundingClientRect();
              const top = Math.min(window.innerHeight - 190, rect.bottom + 8);
              const left = Math.min(window.innerWidth - 160, Math.max(160, rect.left + rect.width / 2));
              setActiveHighlight((cur) =>
                cur?.note.id === seg.note!.id ? null : { note: seg.note!, top, left }
              );
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                const rect = e.currentTarget.getBoundingClientRect();
                const top = Math.min(window.innerHeight - 190, rect.bottom + 8);
                const left = Math.min(window.innerWidth - 160, Math.max(160, rect.left + rect.width / 2));
                setActiveHighlight({ note: seg.note!, top, left });
              }
            }}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      );
    };

    let headingIdx = 0;
    return article.body
      .replace(/\r\n?/g, '\n')
      .split(/\n\n+/)
      .map((block, i) => {
        const trimmed = block.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('## ')) {
          const id = `sec-${headingIdx++}`;
          return (
            <h2 key={i} id={id}>
              {trimmed.replace(/^##\s+/, '')}
            </h2>
          );
        }
        if (trimmed.startsWith('### ')) {
          const id = `sec-${headingIdx++}`;
          return (
            <h3 key={i} id={id}>
              {trimmed.replace(/^###\s+/, '')}
            </h3>
          );
        }
        if (trimmed.startsWith('> ')) {
          return <blockquote key={i}>{renderTextWithHighlights(trimmed.replace(/^>\s+/, ''))}</blockquote>;
        }
        const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
        if (imgMatch) {
          return (
            <figure key={i} className="my-6">
              <img
                src={imgMatch[2]}
                alt={imgMatch[1]}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full rounded-lg border object-cover"
                style={{ borderColor: 'var(--border)' }}
              />
              {imgMatch[1] && (
                <figcaption className="mt-2 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  {imgMatch[1]}
                </figcaption>
              )}
            </figure>
          );
        }
        const audioMatch = trimmed.match(/^\[(.*?)\]\((https?:\/\/[^\s)]+\.(?:mp3|m4a|ogg|wav)(?:\?[^\s)]*)?)\)$/i);
        if (audioMatch) {
          return (
            <div
              key={i}
              className="my-6 rounded-lg border p-4 space-y-2"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <p className="text-xs font-semibold" style={{ color: 'var(--primary)' }}>
                {audioMatch[1] || 'সংযুক্ত অডিও'}
              </p>
              <audio controls preload="none" src={audioMatch[2]} className="w-full" />
            </div>
          );
        }
        return <p key={i}>{renderTextWithHighlights(trimmed)}</p>;
      });
  }, [bodyIsHtml, sanitizedBodyHtml, article.body, articleNotes, activeHighlightId]);

  return (
    <article className="relative animate-fade">
      {/* Zen Focus Mode Floating Top Bar */}
      {distractionFree && (
        <div
          className="fixed top-0 left-0 right-0 z-40 border-b backdrop-blur-md gpu-layer no-print"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--header-bg)' }}
        >
          <div className="mx-auto flex h-13 max-w-3xl items-center justify-between gap-4 px-5">
            <p className="truncate text-xs font-semibold" style={{ color: 'var(--text)' }}>
              {article.title}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {progress >= 100 ? 'পড়া সম্পন্ন ✓' : `${toBnNum(minutesLeft)} min left`}
              </span>
              <button
                type="button"
                onClick={onOpenReaderSettings}
                className="rounded-full border px-2.5 py-1 text-[11px] font-bold hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                Aa
              </button>
              <button
                type="button"
                onClick={() => setDistractionFree(false)}
                className="inline-flex items-center gap-1 rounded-full bg-[#1b5e43] px-3 py-1 text-[11px] font-semibold text-white hover:opacity-90"
              >
                <Minimize2 className="h-3 w-3" />
                Exit focus
              </button>
            </div>
          </div>
          <div className="h-[2.5px] w-full overflow-hidden" style={{ backgroundColor: 'var(--surface-muted)' }}>
            <div
              className={`reading-progress-fill ${progress >= 100 ? 'is-complete' : ''}`}
              style={{ transform: `scaleX(${progress / 100})` }}
            />
          </div>
        </div>
      )}

      {/* Top thin reading progress bar (normal mode, GPU-composited via scaleX ref) */}
      {!distractionFree && (
        <div
          className="fixed top-16 left-0 right-0 z-20 h-[2.5px] pointer-events-none gpu-layer no-print"
          style={{ backgroundColor: 'transparent' }}
        >
          <div
            ref={topProgressRef}
            className="h-full w-full origin-left will-change-transform"
            style={{ transform: `scaleX(${progress / 100})`, backgroundColor: 'var(--primary)' }}
          />
        </div>
      )}

      <div className={`mx-auto px-5 sm:px-8 pb-20 lg:pb-10 ${distractionFree ? 'max-w-3xl pt-20' : 'max-w-[1420px] pt-8 sm:pt-12'}`}>
        {/* Breadcrumb */}
        {!distractionFree && (
          <div className="mb-6 flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <button type="button" onClick={() => onNavigate({ view: 'home' })} className="hover:underline">
              মূলপাতা
            </button>
            <span>/</span>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'category', category: article.category })}
              className="font-medium hover:underline"
              style={{ color: 'var(--primary)' }}
            >
              {article.category}
            </button>
          </div>
        )}

        {/* Header */}
        <header className="max-w-3xl space-y-5">
          <h1
            className="font-editorial text-3xl sm:text-4xl lg:text-[2.7rem] font-bold leading-[1.3]"
            style={{ color: 'var(--text)', textWrap: 'balance' }}
          >
            {article.title}
          </h1>
          <p className="font-editorial text-lg leading-[1.7]" style={{ color: 'var(--text-muted)' }}>
            {article.subtitle}
          </p>

          <div
            className="flex flex-wrap items-center justify-between gap-4 border-y py-4 text-xs"
            style={{ borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate({ view: 'writer', authorId: article.authorId })}
                className="flex h-10 w-10 items-center justify-center rounded-full font-editorial text-sm font-bold"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                {article.authorName.slice(0, 1)}
              </button>
              <div>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'writer', authorId: article.authorId })}
                  className="text-sm font-semibold hover:underline"
                  style={{ color: 'var(--text)' }}
                >
                  {article.authorName}
                </button>
                <p className="mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {article.publishDate} · {toBnNum(totalReadMin)} মিনিট পাঠ · {formatViews(article.views)} পাঠক
                </p>
              </div>
            </div>

            {/* Reader Toolbar */}
            <div className="flex flex-wrap items-center gap-1.5 no-print relative">
              <button
                type="button"
                onClick={onOpenReaderSettings}
                className="rounded-md border px-2.5 py-1.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                title="রিডার সেটিংস"
              >
                Aa
              </button>
              <button
                type="button"
                onClick={toggleTTS}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
                style={{
                  borderColor: speaking ? 'var(--primary)' : 'var(--border)',
                  color: speaking ? 'var(--primary)' : 'var(--text)',
                }}
                title="শুনুন (Text-to-Speech)"
              >
                {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                {speaking ? 'থামান' : 'শুনুন'}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => (saved ? onToggleBookmark() : setShowColPicker((v) => !v))}
                  className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
                  style={{
                    borderColor: saved ? 'var(--primary)' : 'var(--border)',
                    color: saved ? 'var(--primary)' : 'var(--text)',
                  }}
                >
                  <Bookmark className="h-3.5 w-3.5" fill={saved ? 'currentColor' : 'none'} />
                  {saved ? 'সংরক্ষিত' : 'সংরক্ষণ'}
                </button>
                {showColPicker && !saved && (
                  <div
                    className="absolute right-0 top-full mt-1.5 z-20 w-48 rounded-md border p-1.5 shadow-lg"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
                  >
                    <p className="px-2 py-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      তালিকা নির্বাচন করুন
                    </p>
                    {collections.map((col) => (
                      <button
                        key={col.id}
                        type="button"
                        onClick={() => {
                          onToggleBookmark(col.id);
                          setShowColPicker(false);
                        }}
                        className="w-full rounded px-2 py-1.5 text-left text-xs hover:bg-[var(--surface-muted)]"
                        style={{ color: 'var(--text)' }}
                      >
                        {col.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowNoteForm((v) => !v)}
                className="flex h-8 w-8 items-center justify-center rounded-md border hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                title="ব্যক্তিগত নোট"
              >
                <StickyNote className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onCopyLink}
                className="flex h-8 w-8 items-center justify-center rounded-md border hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                title="লিংক কপি"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onShare}
                className="flex h-8 w-8 items-center justify-center rounded-md border hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                title="শেয়ার"
              >
                <Share2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onExportPdf}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                title="PDF হিসেবে সংরক্ষণ করুন"
              >
                <FileDown className="h-3.5 w-3.5" />
                PDF
              </button>
              {onExportEpub && (
                <button
                  type="button"
                  disabled={exportingEpub}
                  onClick={async () => {
                    if (exportingEpub) return;
                    setExportingEpub(true);
                    try {
                      await onExportEpub(proseRef.current);
                    } finally {
                      setExportingEpub(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-70"
                  style={{
                    borderColor: exportingEpub ? 'var(--primary)' : 'var(--border)',
                    color: exportingEpub ? 'var(--primary)' : 'var(--text)',
                  }}
                  title="EPUB 3.0 হিসেবে ডাউনলোড করুন"
                >
                  {exportingEpub ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      Generating EPUB...
                    </>
                  ) : (
                    <>
                      <BookDown className="h-3.5 w-3.5" />
                      Download EPUB
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={handleToggleOffline}
                disabled={savingOffline}
                className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-70"
                style={{
                  borderColor: savedOffline ? 'var(--primary)' : 'var(--border)',
                  color: savedOffline ? 'var(--primary)' : 'var(--text)',
                  backgroundColor: savedOffline ? 'var(--badge-bg)' : 'transparent',
                }}
                title={savedOffline ? 'Saved for offline reading' : 'Save article for offline reading'}
              >
                {savedOffline ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Saved offline
                  </>
                ) : (
                  <>
                    <CloudDownload className="h-3.5 w-3.5" />
                    Save offline
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-md border hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                title="প্রিন্ট"
              >
                <Printer className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDistractionFree((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                style={{
                  borderColor: distractionFree ? 'var(--primary)' : 'var(--border)',
                  color: distractionFree ? 'var(--primary)' : 'var(--text)',
                  backgroundColor: distractionFree ? 'var(--badge-bg)' : 'transparent',
                }}
                title={distractionFree ? 'Exit focus mode (Esc)' : 'Zen focus mode'}
              >
                {distractionFree ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
                <span>{distractionFree ? 'Exit' : 'Focus'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Personal Note Form */}
        {showNoteForm && (
          <div
            className="mt-6 max-w-3xl rounded-lg border p-4 space-y-3 no-print"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <p className="text-xs font-semibold">ব্যক্তিগত নোট বা উদ্ধৃতি সংরক্ষণ করুন</p>
            <input
              type="text"
              value={noteQuote}
              onChange={(e) => setNoteQuote(e.target.value)}
              placeholder="প্রিয় লাইন বা উদ্ধৃতি (ঐচ্ছিক)"
              className="w-full rounded-md border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
            <textarea
              rows={2}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              placeholder="আপনার ব্যক্তিগত ভাবনা লিখুন..."
              className="w-full rounded-md border px-3 py-2 text-sm outline-none"
              style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteForm(false)}
                className="rounded-md px-3 py-1.5 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                বাতিল
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!noteBody.trim()) return;
                  onAddNote(noteQuote.trim(), noteBody.trim());
                  setNoteQuote('');
                  setNoteBody('');
                  setShowNoteForm(false);
                }}
                className="rounded-md px-4 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                নোট সংরক্ষণ
              </button>
            </div>
          </div>
        )}

        {/* Featured Image */}
        {article.image && (
          <figure className="mt-8">
            <img
              src={article.image}
              alt={article.title}
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              className="aspect-[16/9] max-h-[420px] w-full rounded-lg border object-cover"
              style={{ borderColor: 'var(--border)' }}
            />
          </figure>
        )}

        {/* Reading layout: sticky left tools + TOC, article, sticky audio reader */}
        <div
          className={`mt-10 grid gap-8 lg:gap-8 xl:gap-10 ${
            distractionFree ? '' : 'lg:grid-cols-[220px_minmax(0,1fr)_250px] xl:grid-cols-[260px_minmax(0,1fr)_290px]'
          }`}
        >
          {/* Audio reader: first in the DOM so mobile shows it right under the hero image */}
          {!distractionFree && (
            <aside
              className="min-w-0 no-print lg:col-start-3 lg:row-start-1"
              aria-label="অডিও প্লেয়ার ও অ্যাকশন বার"
            >
              <div className="sidebar-scroll overscroll-contain lg:sticky lg:top-24 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto lg:pr-1">
                <ArticleAudioPlayer
                  articleId={article.id}
                  title={article.title}
                  subtitle={article.subtitle}
                  image={article.image}
                  body={article.body}
                  saved={saved}
                  fontScaleLabel={fontScaleLabel}
                  onShare={onShare}
                  onToggleBookmark={() => onToggleBookmark()}
                  onCycleFontSize={onCycleFontSize || onOpenReaderSettings}
                  onNotify={onNotify}
                />
              </div>
            </aside>
          )}

          {/* Sticky Left Sidebar Widget (Desktop) */}
          {!distractionFree && (
            <aside
              className="hidden lg:block min-w-0 no-print lg:col-start-1 lg:row-start-1"
              aria-label="পড়ার অগ্রগতি, সূচিপত্র ও আরও পড়ুন"
            >
              <div className="sticky top-24 sidebar-scroll max-h-[calc(100vh-7rem)] space-y-3 overflow-y-auto overscroll-contain pr-1">
                {/* Top Box: Reading Progress */}
                <div
                  className="rounded-[12px] border p-3.5 shadow-xs space-y-2.5"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <p
                    className="text-[11px] font-medium leading-snug tabular-nums transition-colors duration-300"
                    style={{ color: progress >= 100 ? 'var(--primary)' : 'var(--text)' }}
                  >
                    {progress >= 100
                      ? 'পড়া সম্পন্ন হয়েছে ✓'
                      : `${toBnNum(minutesLeft)} মিনিট বাকি · মোট ${toBnNum(totalReadMin)} মিনিট`}
                  </p>
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full"
                    style={{ backgroundColor: 'var(--surface-muted)' }}
                    role="progressbar"
                    aria-valuenow={progress}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className={`reading-progress-fill ${progress >= 100 ? 'is-complete' : ''}`}
                      style={{ transform: `scaleX(${progress / 100})` }}
                    />
                  </div>
                </div>

                {/* Bottom Action Buttons (row) */}
                <div
                  className="rounded-[12px] border p-2 flex items-center justify-between gap-1 shadow-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <button
                    type="button"
                    onClick={onShare}
                    title="শেয়ার করুন"
                    aria-label="শেয়ার করুন"
                    className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    title="প্রিন্ট করুন"
                    aria-label="প্রিন্ট করুন"
                    className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    <Printer className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleBookmark()}
                    title={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
                    aria-label={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
                    className="flex h-8 w-8 items-center justify-center rounded-full border transition-colors hover:bg-[var(--surface-muted)]"
                    style={{
                      borderColor: saved ? 'var(--primary)' : 'var(--border)',
                      color: saved ? 'var(--primary)' : 'var(--text)',
                      backgroundColor: saved ? 'var(--badge-bg)' : 'transparent',
                    }}
                  >
                    <Bookmark className="h-3.5 w-3.5" fill={saved ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={onCycleFontSize || onOpenReaderSettings}
                    title={`ফন্ট সাইজ পরিবর্তন (${fontScaleLabel})`}
                    aria-label="ফন্ট সাইজ পরিবর্তন"
                    className="flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-bold transition-colors hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                  >
                    Aa
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setDistractionFree(true)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-[10px] border px-3 py-2 text-[11.5px] font-semibold transition-colors hover:bg-[var(--surface-muted)]"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)', backgroundColor: 'var(--surface)' }}
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                  Zen focus mode
                </button>
                <p className="text-center text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  ফন্ট: {fontScaleLabel} · {toBnNum(progress)}%
                </p>
                {tocCard}
                {relatedCard}
              </div>
            </aside>
          )}

          <div className="min-w-0 max-w-3xl lg:col-start-2 lg:row-start-1">
            {/* Collapsible Mobile TOC */}
            {!distractionFree && headings.length > 0 && (
              <div
                className="mb-7 rounded-xl border lg:hidden no-print overflow-hidden"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <button
                  type="button"
                  onClick={() => setMobileTocOpen((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-xs font-semibold"
                  style={{ color: 'var(--text)' }}
                >
                  <span className="inline-flex items-center gap-2">
                    <List className="h-3.5 w-3.5" style={{ color: 'var(--primary)' }} />
                    Table of contents ({toBnNum(headings.length)})
                  </span>
                  {mobileTocOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                </button>
                {mobileTocOpen && (
                  <ul className="border-t px-4 py-3 space-y-2 text-sm" style={{ borderColor: 'var(--border)' }}>
                    {headings.map((h) => {
                      const active = activeHeadingId === h.id;
                      return (
                        <li key={h.id} className={h.level === 3 ? 'pl-4' : ''}>
                          <button
                            type="button"
                            onClick={() => scrollToHeading(h.id)}
                            className="w-full text-left transition-colors"
                            style={{
                              color: active ? 'var(--primary)' : 'var(--text-muted)',
                              fontWeight: active ? 600 : 400,
                            }}
                          >
                            {h.text}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            <div
              ref={proseRef}
              className="reader-prose"
              onClick={() => setActiveHighlight(null)}
            >
              {renderedBlocks}
            </div>

            {/* Inline Text Selection Highlight Toolbar */}
            {selectionPopup && (
              <div
                className="fixed z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border bg-[#111827] px-2 py-1.5 text-white shadow-xl animate-fade no-print"
                style={{ top: selectionPopup.top, left: selectionPopup.left, borderColor: 'rgba(255,255,255,0.14)' }}
                role="toolbar"
                aria-label="Highlight actions"
              >
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setNoteQuote(selectionPopup.text);
                    setShowNoteForm(true);
                    setSelectionPopup(null);
                    window.getSelection()?.removeAllRanges();
                    window.scrollTo({ top: 180, behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors hover:bg-white/15"
                >
                  <Highlighter className="h-3.5 w-3.5 text-[#6ee7b7]" />
                  Note
                </button>
                <span className="h-4 w-px bg-white/20" />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setQuoteStudioText(selectionPopup.text);
                    setSelectionPopup(null);
                    window.getSelection()?.removeAllRanges();
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors hover:bg-white/15"
                >
                  <ImageDown className="h-3.5 w-3.5 text-[#93c5fd]" />
                  Quote PNG
                </button>
                <span className="h-4 w-px bg-white/20" />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    navigator.clipboard?.writeText(`“${selectionPopup.text}” — ${article.title}`).catch(() => {});
                    setSelectionPopup(null);
                    window.getSelection()?.removeAllRanges();
                    onNotify?.('উদ্ধৃতি কপি করা হয়েছে');
                  }}
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition-colors hover:bg-white/15"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </button>
              </div>
            )}

            {/* Inline Highlight Popover */}
            {activeHighlight && (
              <div
                className="fixed z-50 w-72 -translate-x-1/2 rounded-xl border p-3.5 shadow-2xl animate-fade no-print"
                style={{
                  top: activeHighlight.top,
                  left: activeHighlight.left,
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
                role="dialog"
                aria-label="Highlight note"
              >
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold" style={{ color: 'var(--primary)' }}>
                    <Highlighter className="h-3 w-3" />
                    Saved highlight
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveHighlight(null)}
                    aria-label="Close"
                    className="opacity-60 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-xs leading-relaxed mb-3">{activeHighlight.note.note}</p>
                <div className="flex items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border-color)' }}>
                  <button
                    type="button"
                    onClick={() => {
                      setQuoteStudioText(activeHighlight.note.quote || activeHighlight.note.note);
                      setActiveHighlight(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border-color)', color: 'var(--text-primary)' }}
                  >
                    <ImageDown className="h-3 w-3" />
                    Quote PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteNote(activeHighlight.note.id);
                      setActiveHighlight(null);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B44332] hover:underline"
                  >
                    <Trash2 className="h-3 w-3" />
                    Delete
                  </button>
                </div>
              </div>
            )}

            {/* Saved Personal Notes for this article */}
            {articleNotes.length > 0 && (
              <div className="mt-10 border-t pt-6 space-y-3" style={{ borderColor: 'var(--border)' }}>
                <p className="text-xs font-semibold" style={{ color: 'var(--primary)' }}>
                  এই লেখায় আপনার সংরক্ষিত নোট ({toBnNum(articleNotes.length)})
                </p>
                {articleNotes.map((n) => (
                  <div
                    key={n.id}
                    className="rounded-md border p-3.5 text-sm flex items-start justify-between gap-3"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                  >
                    <div className="min-w-0">
                      {n.quote && (
                        <p className="font-editorial italic text-xs mb-1" style={{ color: 'var(--text-muted)' }}>
                          “{n.quote}”
                        </p>
                      )}
                      <p>{n.note}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setQuoteStudioText(n.quote || n.note)}
                        className="rounded p-1.5 opacity-70 hover:opacity-100 hover:bg-[var(--bg-card)]"
                        title="Open in Quote PNG Studio"
                        aria-label="Quote PNG"
                      >
                        <ImageDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(n.id)}
                        className="rounded p-1.5 opacity-60 hover:opacity-100"
                        aria-label="নোট মুছুন"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Prev / Next Navigation */}
            <nav
              className="mt-12 grid gap-4 sm:grid-cols-2 border-t pt-8 no-print"
              style={{ borderColor: 'var(--border)' }}
            >
              {prevArticle ? (
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'article', articleId: prevArticle.id })}
                  className="rounded-lg border p-4 text-left hover:bg-[var(--surface-muted)] transition-colors"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <ArrowLeft className="h-3.5 w-3.5" /> আগের লেখা
                  </span>
                  <p className="font-editorial font-bold text-sm mt-1 line-clamp-2">{prevArticle.title}</p>
                </button>
              ) : (
                <div />
              )}
              {nextArticle && (
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'article', articleId: nextArticle.id })}
                  className="rounded-lg border p-4 text-right hover:bg-[var(--surface-muted)] transition-colors"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                    পরের লেখা <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                  <p className="font-editorial font-bold text-sm mt-1 line-clamp-2">{nextArticle.title}</p>
                </button>
              )}
            </nav>

            {/* Comments Section */}
            {!distractionFree && (
              <section className="mt-14 border-t pt-10 cv-auto no-print" style={{ borderColor: 'var(--border)' }}>
                <h2 className="font-editorial text-2xl font-bold mb-6">
                  পাঠকের মন্তব্য ({toBnNum(totalApprovedComments)})
                </h2>

                {user ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!commentText.trim()) return;
                      onAddComment(commentText.trim());
                      setCommentText('');
                    }}
                    className="mb-8 space-y-3"
                  >
                    <textarea
                      rows={3}
                      required
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="লেখাটি সম্পর্কে আপনার মতামত লিখুন..."
                      className="w-full rounded-lg border p-3.5 text-sm outline-none"
                      style={{
                        backgroundColor: 'var(--surface)',
                        borderColor: 'var(--border)',
                        color: 'var(--text)',
                      }}
                    />
                    <button
                      type="submit"
                      className="rounded-md px-5 py-2 text-sm font-semibold hover:opacity-90"
                      style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                    >
                      মন্তব্য প্রকাশ করুন
                    </button>
                  </form>
                ) : (
                  <div
                    className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-4 text-sm"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                  >
                    <span style={{ color: 'var(--text-muted)' }}>
                      মন্তব্য ও উত্তর লিখতে অনুগ্রহ করে সাইন ইন করুন।
                    </span>
                    <button
                      type="button"
                      onClick={onSignIn}
                      className="rounded-md px-4 py-2 text-xs font-semibold"
                      style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                    >
                      Google দিয়ে সাইন ইন
                    </button>
                  </div>
                )}

                {rootComments.length === 0 ? (
                  <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    এখনো কোনো মতামত নেই
                  </p>
                ) : (
                  <VirtualizedWindowList
                    items={rootComments}
                    estimateSize={150}
                    gap={20}
                    overscan={5}
                    virtualizeThreshold={6}
                    getItemKey={(c) => c.id}
                    ariaLabel="পাঠকের মন্তব্য তালিকা"
                    renderItem={(c) => {
                      const replies = repliesByParent.get(c.id) || [];
                      return (
                        <div
                          className="rounded-lg border p-4 sm:p-5 space-y-3"
                          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-sm">{c.authorName}</span>
                            <span style={{ color: 'var(--text-muted)' }}>
                              {c.createdAt}
                              {c.updatedAt ? ' · সম্পাদিত' : ''}
                            </span>
                          </div>
                          {editingId === c.id ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!editingText.trim()) return;
                                onEditComment(c.id, editingText.trim());
                                setEditingId(null);
                                setEditingText('');
                              }}
                              className="space-y-2"
                            >
                              <textarea
                                rows={2}
                                required
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                className="w-full rounded-md border p-2.5 text-sm outline-none"
                                style={{
                                  backgroundColor: 'var(--bg)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--text)',
                                }}
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="text-xs px-2.5 py-1"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  বাতিল
                                </button>
                                <button
                                  type="submit"
                                  className="rounded px-3 py-1 text-xs font-semibold"
                                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                                >
                                  আপডেট করুন
                                </button>
                              </div>
                            </form>
                          ) : (
                            <p className="text-sm leading-relaxed">{c.body}</p>
                          )}
                          <div className="flex items-center gap-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                            <button
                              type="button"
                              onClick={() => onLikeComment(c.id)}
                              className="inline-flex items-center gap-1 hover:text-[var(--primary)] tabular-nums"
                            >
                              <Heart className="h-3.5 w-3.5" /> {toBnNum(c.likesCount)}
                            </button>
                            {user && (
                              <button
                                type="button"
                                onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}
                                className="hover:underline"
                              >
                                উত্তর দিন
                              </button>
                            )}
                            {user && user.uid === c.authorUid && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingId(c.id);
                                    setEditingText(c.body);
                                  }}
                                  className="hover:underline"
                                >
                                  সম্পাদনা
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteComment(c.id)}
                                  className="hover:underline"
                                  style={{ color: '#B44332' }}
                                >
                                  মুছুন
                                </button>
                              </>
                            )}
                            {user && user.uid !== c.authorUid && (
                              <button
                                type="button"
                                onClick={() => onFlagComment(c.id)}
                                className="inline-flex items-center gap-1 hover:underline"
                              >
                                <Flag className="h-3 w-3" /> রিপোর্ট
                              </button>
                            )}
                          </div>

                          {replyTo === c.id && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                if (!replyText.trim()) return;
                                onAddComment(replyText.trim(), c.id);
                                setReplyText('');
                                setReplyTo(null);
                              }}
                              className="pt-2 flex gap-2"
                            >
                              <input
                                type="text"
                                required
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="আপনার উত্তর লিখুন..."
                                className="flex-1 rounded-md border px-3 py-1.5 text-sm outline-none"
                                style={{
                                  backgroundColor: 'var(--bg)',
                                  borderColor: 'var(--border)',
                                  color: 'var(--text)',
                                }}
                              />
                              <button
                                type="submit"
                                className="rounded-md px-3 py-1.5 text-xs font-semibold"
                                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                              >
                                পাঠান
                              </button>
                            </form>
                          )}

                          {replies.length > 0 && (
                            <div className="mt-3 space-y-2.5 pl-4 sm:pl-6 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                              {replies.map((r) => (
                                <div key={r.id} className="text-sm space-y-1">
                                  <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold">{r.authorName}</span>
                                    <span style={{ color: 'var(--text-muted)' }}>{r.createdAt}</span>
                                  </div>
                                  <p className="leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                                    {r.body}
                                  </p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                )}
              </section>
            )}
          </div>

          {/* Tablet / mobile: the same cards stack below the article */}
          {!distractionFree && (
            <div className="space-y-6 lg:hidden no-print">
              {tocCard}
              {relatedCard}
            </div>
          )}
        </div>
      </div>

      {/* Compact Fixed Bottom Reading Bar (Mobile) */}
      {!distractionFree && (
        <div
          className="lg:hidden fixed bottom-0 left-0 right-0 z-20 border-t px-3 py-2.5 shadow-lg gpu-layer no-print"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          aria-label="মোবাইল পড়ার বার"
        >
          <div className="mx-auto flex max-w-lg items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-1">
              <p
                className="text-[11px] font-medium truncate tabular-nums transition-colors duration-300"
                style={{ color: progress >= 100 ? 'var(--primary)' : 'var(--text)' }}
              >
                {progress >= 100
                  ? 'পড়া সম্পন্ন হয়েছে ✓'
                  : `${toBnNum(minutesLeft)} / ${toBnNum(totalReadMin)} মিনিট বাকি`}
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-muted)' }}>
                <div
                  className={`reading-progress-fill ${progress >= 100 ? 'is-complete' : ''}`}
                  style={{ transform: `scaleX(${progress / 100})` }}
                />
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button type="button" onClick={onShare} aria-label="শেয়ার করুন" className="flex h-8 w-8 items-center justify-center rounded-full border" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
                <Share2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" onClick={() => window.print()} aria-label="প্রিন্ট করুন" className="flex h-8 w-8 items-center justify-center rounded-full border" style={{ borderColor: 'var(--border)', color: 'var(--text)' }}>
                <Printer className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onToggleBookmark()}
                aria-label={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
                className="flex h-8 w-8 items-center justify-center rounded-full border"
                style={{
                  borderColor: saved ? 'var(--primary)' : 'var(--border)',
                  color: saved ? 'var(--primary)' : 'var(--text)',
                }}
              >
                <Bookmark className="h-3.5 w-3.5" fill={saved ? 'currentColor' : 'none'} />
              </button>
              <button
                type="button"
                onClick={onCycleFontSize || onOpenReaderSettings}
                aria-label="ফন্ট সাইজ পরিবর্তন"
                className="flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-bold"
                style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                Aa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-theme Quote PNG Studio Modal */}
      <QuoteStudioModal
        open={Boolean(quoteStudioText)}
        initialQuote={quoteStudioText || ''}
        articleTitle={article.title}
        authorName={article.authorName}
        siteName="অপেক্ষা"
        onClose={() => setQuoteStudioText(null)}
      />
    </article>
  );
});
ArticleView.displayName = 'ArticleView';
