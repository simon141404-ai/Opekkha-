import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Code,
  Code2,
  Copy,
  Eye,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Heading4,
  History,
  Image as ImageIcon,
  Italic,
  Languages,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Quote,
  Redo2,
  Save,
  Search,
  Send,
  Sparkles,
  Strikethrough,
  Table2,
  Underline,
  Undo2,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  Article,
  ArticleSection,
  Author,
  CategoryInfo,
  CmsSettings,
  ContentStatus,
  ContentType,
  ContentVersion,
  MediaAsset,
  Pearl,
  Poem,
  SeoMeta,
} from '../../types';
import {
  computeLineDiff,
  computeWordStats,
  CONTENT_TYPES,
  formatDateTimeLocal,
  hasSlugConflict,
  slugifyCms,
  STATUS_META,
  TIMEZONES,
} from '../../utils/cmsUtils';
import { toBnNum } from '../../utils/helpers';
import {
  buildSafeEmbedHtml,
  convertBijoyToUnicode,
  formatHtmlSource,
  looksLikeBijoy,
  looksLikeHtml,
  markdownToHtml,
  sanitizeCmsHtml,
} from '../../utils/bijoyConverter';
import { BijoyConverterModal } from './BijoyConverterModal';
import { CustomEmbedModal } from './CustomEmbedModal';
import { MediaLibraryView } from './MediaLibraryView';

interface UniversalEditorProps {
  initialArticle?: Article | null;
  initialContentType?: ContentType;
  initialScheduledIso?: string;
  articles: Article[];
  categories: CategoryInfo[];
  authors: Author[];
  mediaAssets: MediaAsset[];
  cmsSettings: CmsSettings;
  editorName: string;
  onSaveArticle: (article: Article, asDuplicate?: boolean) => void;
  onSavePoem: (poem: Poem) => void;
  onSavePearl: (pearl: Pearl) => void;
  onOpenSeriesManager: () => void;
  onAddMediaAssets: (assets: MediaAsset[]) => void;
  onUpdateMediaAsset: (asset: MediaAsset) => void;
  onDeleteMediaAsset: (id: string) => void;
  onClose: () => void;
}

const AUTOSAVE_KEY = 'opekkha_cms_autosave_buffer';

export const UniversalEditor: React.FC<UniversalEditorProps> = ({
  initialArticle,
  initialContentType = 'article',
  initialScheduledIso,
  articles,
  categories,
  authors,
  mediaAssets,
  cmsSettings,
  editorName,
  onSaveArticle,
  onSavePoem,
  onSavePearl,
  onOpenSeriesManager,
  onAddMediaAssets,
  onUpdateMediaAsset,
  onDeleteMediaAsset,
  onClose,
}) => {
  const [contentType, setContentType] = useState<ContentType>(
    initialArticle?.contentType ||
      (initialArticle?.section === 'history'
        ? 'history'
        : initialArticle?.section === 'ramadan'
        ? 'ramadan'
        : initialArticle?.section === 'parenting'
        ? 'parenting'
        : initialContentType)
  );
  const [panelTab, setPanelTab] = useState<'write' | 'html' | 'preview' | 'seo' | 'versions'>('write');
  const [fullscreen, setFullscreen] = useState(false);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<null | 'cover' | 'inline' | 'audio' | 'og'>(null);
  const [lastSavedLabel, setLastSavedLabel] = useState<string>('');
  const [compareVersionId, setCompareVersionId] = useState<string | null>(null);
  const [htmlEmbedOpen, setHtmlEmbedOpen] = useState(false);
  const [bijoyModalOpen, setBijoyModalOpen] = useState(false);
  const [bijoyInitialText, setBijoyInitialText] = useState('');
  const [splitHtmlPreview, setSplitHtmlPreview] = useState(true);
  const [linkBarOpen, setLinkBarOpen] = useState(false);
  const [linkUrlDraft, setLinkUrlDraft] = useState('https://');
  const [tableBuilderOpen, setTableBuilderOpen] = useState(false);
  const [tableRows, setTableRows] = useState(3);
  const [tableCols, setTableCols] = useState(2);
  const [imageAltText, setImageAltText] = useState('');
  const [imageCredit, setImageCredit] = useState('');
  const [editorialNotes, setEditorialNotes] = useState<string>(() => {
    try {
      return localStorage.getItem(`opekkha_cms_note_${initialArticle?.id || 'new'}`) || '';
    } catch {
      return '';
    }
  });
  const [relatedSearch, setRelatedSearch] = useState('');
  const [relatedIds, setRelatedIds] = useState<string[]>([]);
  const [bijoyFeedback, setBijoyFeedback] = useState<string>('');
  const [bijoyBannerDismissed, setBijoyBannerDismissed] = useState(false);

  // Core Article fields
  const [title, setTitle] = useState(initialArticle?.title || '');
  const [subtitle, setSubtitle] = useState(initialArticle?.subtitle || '');
  const [excerpt, setExcerpt] = useState(initialArticle?.excerpt || '');
  const [slug, setSlug] = useState(initialArticle?.slug || '');
  const [body, setBody] = useState(initialArticle?.body || '');
  const [category, setCategory] = useState(initialArticle?.category || categories[0]?.name || 'ইসলাম');
  const [authorId, setAuthorId] = useState(initialArticle?.authorId || authors[0]?.id || 'opekkha-editorial');
  const [tagsInput, setTagsInput] = useState((initialArticle?.tags || []).join(', '));
  const [image, setImage] = useState(initialArticle?.image || '');
  const [audioUrl, setAudioUrl] = useState(initialArticle?.audioUrl || '');
  const [videoUrl, setVideoUrl] = useState(initialArticle?.videoUrl || '');
  const [publishDate, setPublishDate] = useState(
    initialArticle?.publishDate || new Date().toLocaleDateString('bn-BD', { day: 'numeric', month: 'long', year: 'numeric' })
  );
  const [status, setStatus] = useState<ContentStatus>(
    initialScheduledIso ? 'scheduled' : initialArticle?.status || 'draft'
  );
  const [scheduledLocal, setScheduledLocal] = useState(
    formatDateTimeLocal(initialScheduledIso || initialArticle?.scheduledAt)
  );
  const [timezone, setTimezone] = useState(initialArticle?.timezone || cmsSettings.defaultTimezone || 'Asia/Dhaka');
  const [featured, setFeatured] = useState(Boolean(initialArticle?.featured));
  const [seo, setSeo] = useState<SeoMeta>(initialArticle?.seo || {});
  const [versions, setVersions] = useState<ContentVersion[]>(initialArticle?.versions || []);

  // Quick Poem / Pearl fields when contentType is poem or pearl
  const [poemStanzas, setPoemStanzas] = useState('');
  const [poemTheme, setPoemTheme] = useState('আত্মশুদ্ধি');
  const [pearlText, setPearlText] = useState('');
  const [pearlSource, setPearlSource] = useState('');

  // Undo / Redo stacks & editor refs for seamless Visual <-> HTML switching
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const richEditorRef = useRef<HTMLDivElement>(null);
  const savedSelectionRef = useRef<Range | null>(null);
  const lastVisualHtmlRef = useRef<string>('');

  const wordStats = useMemo(() => computeWordStats(body), [body]);
  const slugConflict = useMemo(
    () => hasSlugConflict(slug || slugifyCms(title), articles, initialArticle?.id),
    [slug, title, articles, initialArticle?.id]
  );
  const bijoyDetected = useMemo(() => !bijoyBannerDismissed && looksLikeBijoy(body), [body, bijoyBannerDismissed]);

  // Persist private editorial notes per article locally
  useEffect(() => {
    try {
      localStorage.setItem(`opekkha_cms_note_${initialArticle?.id || 'new'}`, editorialNotes);
    } catch {
      // ignore
    }
  }, [editorialNotes, initialArticle?.id]);

  // Sync body into Visual Rich Text canvas when entering Visual mode or after external updates
  useEffect(() => {
    if (panelTab !== 'write' || !richEditorRef.current) return;
    const html = body.trim() ? (looksLikeHtml(body) ? sanitizeCmsHtml(body) : markdownToHtml(body)) : '';
    if (html !== lastVisualHtmlRef.current) {
      richEditorRef.current.innerHTML = html;
      lastVisualHtmlRef.current = html;
    }
  }, [panelTab, body]);

  const saveVisualSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && richEditorRef.current?.contains(sel.anchorNode)) {
      savedSelectionRef.current = sel.getRangeAt(0).cloneRange();
    }
  };

  const restoreVisualSelection = () => {
    if (!richEditorRef.current) return;
    richEditorRef.current.focus();
    const sel = window.getSelection();
    if (sel && savedSelectionRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedSelectionRef.current);
    }
  };

  const syncFromRichEditor = () => {
    if (!richEditorRef.current) return;
    const nextHtml = richEditorRef.current.innerHTML;
    lastVisualHtmlRef.current = nextHtml;
    setBody(nextHtml);
  };

  const execVisualCommand = (command: string, value?: string) => {
    if (panelTab !== 'write') return;
    restoreVisualSelection();
    document.execCommand(command, false, value);
    syncFromRichEditor();
  };

  const insertHtmlIntoEditor = (rawHtml: string) => {
    const safe = sanitizeCmsHtml(rawHtml);
    if (!safe) return;
    if (panelTab === 'write' && richEditorRef.current) {
      restoreVisualSelection();
      document.execCommand('insertHTML', false, safe);
      syncFromRichEditor();
    } else {
      insertSnippet(`\n\n${formatHtmlSource(safe)}\n\n`);
    }
  };

  const handleSwitchEditorTab = (nextTab: 'write' | 'html' | 'preview' | 'seo' | 'versions') => {
    if (nextTab === 'html') {
      const html = body.trim() ? (looksLikeHtml(body) ? body : markdownToHtml(body)) : '';
      const formatted = formatHtmlSource(html);
      setBody(formatted);
      lastVisualHtmlRef.current = '';
    } else if (nextTab === 'write' && panelTab === 'html') {
      // Force re-hydration of sanitized HTML into Visual canvas
      lastVisualHtmlRef.current = '';
    }
    setPanelTab(nextTab);
  };

  const handleOpenBijoyModal = () => {
    let selected = '';
    if (panelTab === 'write') {
      selected = window.getSelection()?.toString() || '';
      saveVisualSelection();
    } else if (textareaRef.current) {
      const el = textareaRef.current;
      selected = body.slice(el.selectionStart, el.selectionEnd);
    }
    setBijoyInitialText(selected);
    setBijoyModalOpen(true);
  };

  const handleQuickBijoyConvert = () => {
    const converted = convertBijoyToUnicode(body, true);
    if (converted === body) {
      setBijoyFeedback('লেখাটি ইতিমধ্যেই Unicode ফরম্যাটে আছে');
    } else {
      updateBodyWithHistory(converted);
      lastVisualHtmlRef.current = '';
      setBijoyFeedback('Bijoy → Unicode রূপান্তর সম্পন্ন ✓');
      setBijoyBannerDismissed(true);
    }
    window.setTimeout(() => setBijoyFeedback(''), 2800);
  };

  const handleInsertTable = () => {
    const cols = Math.max(1, Math.min(6, tableCols));
    const rows = Math.max(1, Math.min(10, tableRows));
    const header = `<tr>${Array.from({ length: cols }, (_, c) => `<th>কলাম ${toBnNum(c + 1)}</th>`).join('')}</tr>`;
    const bodyRows = Array.from(
      { length: rows },
      (_, r) => `<tr>${Array.from({ length: cols }, (_, c) => `<td>তথ্য ${toBnNum(r + 1)}.${toBnNum(c + 1)}</td>`).join('')}</tr>`
    ).join('');
    insertHtmlIntoEditor(`<table><thead>${header}</thead><tbody>${bodyRows}</tbody></table><p><br /></p>`);
    setTableBuilderOpen(false);
  };

  // Auto-save draft buffer locally (works offline!)
  useEffect(() => {
    if (!title && !body) return;
    const ms = Math.max(2000, (cmsSettings.autoSaveSeconds || 3) * 1000);
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(
          AUTOSAVE_KEY,
          JSON.stringify({
            id: initialArticle?.id || 'new',
            title,
            subtitle,
            excerpt,
            slug,
            body,
            category,
            authorId,
            tagsInput,
            image,
            updatedAt: new Date().toISOString(),
          })
        );
        setLastSavedLabel(
          new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        );
      } catch {
        // ignore quota errors
      }
    }, ms);
    return () => window.clearTimeout(t);
  }, [title, subtitle, excerpt, slug, body, category, authorId, tagsInput, image, initialArticle?.id, cmsSettings.autoSaveSeconds]);

  const updateBodyWithHistory = (next: string) => {
    setUndoStack((prev) => [...prev.slice(-29), body]);
    setRedoStack([]);
    setBody(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prevVal = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, body]);
    setUndoStack((u) => u.slice(0, -1));
    setBody(prevVal);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const nextVal = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, body]);
    setRedoStack((r) => r.slice(0, -1));
    setBody(nextVal);
  };

  const insertSnippet = (before: string, after = '', placeholder = '') => {
    const el = textareaRef.current;
    if (!el) {
      updateBodyWithHistory(`${body}\n\n${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = body.slice(start, end) || placeholder;
    const updated = body.slice(0, start) + before + selected + after + body.slice(end);
    updateBodyWithHistory(updated);
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 10);
  };

  const handleDropImage = (e: React.DragEvent<HTMLElement>) => {
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith('image/')) return;
    e.preventDefault();
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result || '');
      const alt = file.name.replace(/\.[^/.]+$/, '');
      const asset: MediaAsset = {
        id: `media-${Date.now()}`,
        name: file.name,
        type: 'image',
        mimeType: file.type,
        sizeBytes: file.size,
        url,
        altText: alt,
        uploadedBy: editorName,
        uploadedAt: new Date().toLocaleDateString('bn-BD'),
      };
      onAddMediaAssets([asset]);
      insertHtmlIntoEditor(`<figure><img src="${url}" alt="${alt}" /><figcaption>${alt}</figcaption></figure><p><br /></p>`);
    };
    reader.readAsDataURL(file);
  };

  const commitArticle = (targetStatus: ContentStatus, asDuplicate = false) => {
    if (!title.trim() || !body.trim()) return;
    const authorObj = authors.find((a) => a.id === authorId) || authors[0];
    const resolvedSlug = asDuplicate
      ? `${slugifyCms(slug || title)}-copy-${Date.now().toString(36).slice(-3)}`
      : slug.trim() || slugifyCms(title);
    const id = asDuplicate ? resolvedSlug : initialArticle?.id || resolvedSlug;

    const section: ArticleSection =
      contentType === 'history'
        ? 'history'
        : contentType === 'ramadan'
        ? 'ramadan'
        : contentType === 'parenting'
        ? 'parenting'
        : 'article';

    const newVersion: ContentVersion = {
      id: `v-${Date.now()}`,
      timestamp: new Date().toLocaleString('bn-BD'),
      editorName,
      title: title.trim(),
      body: body.trim(),
      note: STATUS_META[targetStatus].label,
    };

    const nextVersions = asDuplicate ? [newVersion] : [newVersion, ...versions].slice(0, 15);
    const scheduledIso =
      targetStatus === 'scheduled' && scheduledLocal
        ? new Date(scheduledLocal).toISOString()
        : undefined;

    const payload: Article = {
      id,
      slug: resolvedSlug,
      title: asDuplicate ? `${title.trim()} (কপি)` : title.trim(),
      subtitle: subtitle.trim() || excerpt.trim() || body.replace(/[#>*]/g, '').slice(0, 130),
      excerpt: excerpt.trim() || subtitle.trim(),
      body: body.trim(),
      category,
      section,
      contentType,
      authorId: authorObj?.id || authorId,
      authorName: authorObj?.name || editorName,
      image: image.trim() || undefined,
      audioUrl: audioUrl.trim() || undefined,
      videoUrl: videoUrl.trim() || undefined,
      readTimeMinutes: wordStats.readMinutes,
      views: asDuplicate ? 0 : initialArticle?.views || 0,
      featured,
      status: targetStatus,
      publishDate,
      scheduledAt: scheduledIso,
      timezone,
      updatedAt: new Date().toISOString(),
      tags: tagsInput
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      seo,
      versions: nextVersions,
    };

    setVersions(nextVersions);
    setStatus(targetStatus);
    onSaveArticle(payload, asDuplicate);
    try {
      localStorage.removeItem(AUTOSAVE_KEY);
    } catch {
      // ignore
    }
    setLastSavedLabel('সংরক্ষিত');
  };

  const renderPreview = () => {
    if (looksLikeHtml(body)) {
      return (
        <div
          className="cms-html-content space-y-4"
          dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(body) }}
        />
      );
    }
    return body.split(/\n\n+/).map((block, i) => {
      const t = block.trim();
      if (!t) return null;
      if (t === '---') return <hr key={i} className="my-6 border-t" style={{ borderColor: 'var(--border)' }} />;
      if (t.startsWith('# ')) return <h1 key={i} className="font-editorial text-3xl font-bold mt-6 mb-2">{t.slice(2)}</h1>;
      if (t.startsWith('## ')) return <h2 key={i} className="font-editorial text-2xl font-bold mt-6 mb-2">{t.slice(3)}</h2>;
      if (t.startsWith('### ')) return <h3 key={i} className="font-editorial text-xl font-bold mt-4 mb-1.5">{t.slice(4)}</h3>;
      if (t.startsWith('#### ')) return <h4 key={i} className="font-editorial text-lg font-semibold mt-4 mb-1">{t.slice(5)}</h4>;
      if (t.startsWith('> ')) return <blockquote key={i} className="border-l-2 pl-4 italic my-4" style={{ borderColor: 'var(--primary)' }}>{t.slice(2)}</blockquote>;
      const imgM = t.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgM) {
        return (
          <figure key={i} className="my-4">
            <img src={imgM[2]} alt={imgM[1]} className="w-full rounded-lg border" style={{ borderColor: 'var(--border)' }} />
            {imgM[1] && <figcaption className="text-center text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{imgM[1]}</figcaption>}
          </figure>
        );
      }
      if (t.startsWith('```')) {
        return (
          <pre key={i} className="p-3 rounded text-xs overflow-x-auto my-3" style={{ backgroundColor: 'var(--surface-muted)' }}>
            {t.replace(/^```\w*\n?|```$/g, '')}
          </pre>
        );
      }
      return <p key={i} className="whitespace-pre-line mb-3">{t}</p>;
    });
  };

  // Dedicated streamlined forms for Poem / Pearl / Series handoff
  if (contentType === 'poem' && !initialArticle) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-2xl font-bold">নতুন কবিতা লিখুন</h2>
          <button type="button" onClick={onClose} className="rounded border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>
            ← ফিরে যান
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
          {CONTENT_TYPES.map((ct) => (
            <button
              key={ct.id}
              type="button"
              onClick={() => setContentType(ct.id)}
              className="rounded-md border px-2.5 py-1.5 text-xs font-medium"
              style={{
                backgroundColor: contentType === ct.id ? 'var(--primary)' : 'var(--surface)',
                borderColor: contentType === ct.id ? 'var(--primary)' : 'var(--border)',
                color: contentType === ct.id ? 'var(--primary-ink)' : 'var(--text)',
              }}
            >
              {ct.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !poemStanzas.trim()) return;
            const author = authors.find((a) => a.id === authorId) || authors[0];
            onSavePoem({
              id: slugifyCms(title),
              title: title.trim(),
              authorId: author?.id || authorId,
              authorName: author?.name || editorName,
              theme: poemTheme,
              stanzas: poemStanzas.trim(),
              publishDate,
              status: 'published',
            });
            onClose();
          }}
          className="rounded-lg border p-6 space-y-4 max-w-2xl"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="কবিতার শিরোনাম" className="w-full rounded border px-3.5 py-2.5 text-sm" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
          <div className="grid sm:grid-cols-2 gap-3">
            <select value={authorId} onChange={(e) => setAuthorId(e.target.value)} className="rounded border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}>
              {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <input type="text" value={poemTheme} onChange={(e) => setPoemTheme(e.target.value)} placeholder="বিষয়বস্তু / থিম" className="rounded border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
          </div>
          <textarea rows={10} required value={poemStanzas} onChange={(e) => setPoemStanzas(e.target.value)} placeholder="কবিতার পঙক্তিগুলো লিখুন..." className="w-full rounded border px-3.5 py-2.5 font-editorial text-base leading-relaxed" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
          <button type="submit" className="rounded-md px-5 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>
            কবিতা প্রকাশ করুন
          </button>
        </form>
      </div>
    );
  }

  if (contentType === 'pearl' && !initialArticle) {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-editorial text-2xl font-bold">নতুন ছড়ানো মুক্তা</h2>
          <button type="button" onClick={onClose} className="rounded border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>← ফিরে যান</button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2">
          {CONTENT_TYPES.map((ct) => (
            <button key={ct.id} type="button" onClick={() => setContentType(ct.id)} className="rounded-md border px-2.5 py-1.5 text-xs font-medium" style={{ backgroundColor: contentType === ct.id ? 'var(--primary)' : 'var(--surface)', borderColor: contentType === ct.id ? 'var(--primary)' : 'var(--border)', color: contentType === ct.id ? 'var(--primary-ink)' : 'var(--text)' }}>
              {ct.label}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!pearlText.trim()) return;
            onSavePearl({
              id: `pearl-${Date.now()}`,
              text: pearlText.trim(),
              source: pearlSource.trim() || 'সম্পাদকীয় নোট',
              category,
              status: 'published',
            });
            onClose();
          }}
          className="rounded-lg border p-6 space-y-4 max-w-2xl"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <textarea rows={4} required value={pearlText} onChange={(e) => setPearlText(e.target.value)} placeholder="উদ্ধৃতি বা শিক্ষণীয় কথা..." className="w-full rounded border px-3.5 py-2.5 font-editorial text-base" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
          <div className="grid sm:grid-cols-2 gap-3">
            <input type="text" value={pearlSource} onChange={(e) => setPearlSource(e.target.value)} placeholder="সূত্র / লেখক" className="rounded border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="rounded border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
          </div>
          <button type="submit" className="rounded-md px-5 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>
            মুক্তা সংরক্ষণ করুন
          </button>
        </form>
      </div>
    );
  }

  if ((contentType === 'series' || contentType === 'episode') && !initialArticle) {
    return (
      <div className="rounded-lg border p-8 text-center space-y-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
        <h2 className="font-editorial text-2xl font-bold">সিরিজ ও পর্ব ব্যবস্থাপনা</h2>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
          নতুন সিরিজ তৈরি বা বিদ্যমান সিরিজে কাস্টম অডিও URL ও ট্রান্সক্রিপ্টসহ পর্ব যুক্ত করতে সিরিজ ম্যানেজারে যান।
        </p>
        <div className="flex justify-center gap-3">
          <button type="button" onClick={onOpenSeriesManager} className="rounded-md px-5 py-2 text-xs font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>
            সিরিজ ম্যানেজার খুলুন
          </button>
          <button type="button" onClick={() => setContentType('article')} className="rounded-md border px-4 py-2 text-xs" style={{ borderColor: 'var(--border)' }}>
            আর্টিকেল এডিটরে ফিরুন
          </button>
        </div>
      </div>
    );
  }

  const activeVersion = versions.find((v) => v.id === compareVersionId);

  return (
    <div
      className={
        fullscreen
          ? 'fixed inset-0 z-50 overflow-y-auto p-5 sm:p-8'
          : 'space-y-5'
      }
      style={fullscreen ? { backgroundColor: 'var(--bg)' } : undefined}
    >
      {/* Top Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
        <div>
          <h2 className="font-editorial text-2xl font-bold">
            {initialArticle ? 'কনটেন্ট সম্পাদনা' : 'নতুন কনটেন্ট তৈরি'}
          </h2>
          <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {toBnNum(wordStats.words)} শব্দ · {toBnNum(wordStats.chars)} অক্ষর · ~{toBnNum(wordStats.readMinutes)} মিনিট পাঠ
            {lastSavedLabel && ` · অটো-সেভ: ${lastSavedLabel}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFullscreen((v) => !v)}
            className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs"
            style={{ borderColor: 'var(--border)' }}
            title="Fullscreen Editor"
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            {fullscreen ? 'ছোট করুন' : 'ফুলস্ক্রিন'}
          </button>
          <button
            type="button"
            onClick={() => commitArticle('draft', true)}
            className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs"
            style={{ borderColor: 'var(--border)' }}
            title="Draft ডুপ্লিকেট করুন"
          >
            <Copy className="h-3.5 w-3.5" /> কপি
          </button>
          <button type="button" onClick={onClose} className="rounded-md border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>
            তালিকায় ফিরুন
          </button>
        </div>
      </div>

      {/* Content Type Picker */}
      {!initialArticle && (
        <div className="flex flex-wrap gap-1.5">
          {CONTENT_TYPES.map((ct) => (
            <button
              key={ct.id}
              type="button"
              onClick={() => setContentType(ct.id)}
              className="rounded-md border px-2.5 py-1 text-[11px] font-medium"
              style={{
                backgroundColor: contentType === ct.id ? 'var(--primary)' : 'var(--surface)',
                borderColor: contentType === ct.id ? 'var(--primary)' : 'var(--border)',
                color: contentType === ct.id ? 'var(--primary-ink)' : 'var(--text)',
              }}
            >
              {ct.label}
            </button>
          ))}
        </div>
      )}

      {/* Main Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left 8 Cols: Editor Canvas */}
        <div className="lg:col-span-8 space-y-4">
          {/* Primary Title / Subtitle / Slug */}
          <div className="rounded-lg border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="শিরোনাম লিখুন..."
              className="w-full font-editorial text-2xl sm:text-3xl font-bold outline-none bg-transparent"
              style={{ color: 'var(--text)' }}
            />
            <input
              type="text"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="সংক্ষিপ্ত উপশিরোনাম..."
              className="w-full text-sm outline-none bg-transparent border-t pt-2.5"
              style={{ color: 'var(--text-muted)', borderColor: 'var(--border)' }}
            />
            <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
              <span style={{ color: 'var(--text-muted)' }}>URL Slug:</span>
              <input
                type="text"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder={slugifyCms(title || 'article-slug')}
                className="flex-1 min-w-[160px] rounded border px-2 py-1 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: slugConflict ? '#B44332' : 'var(--border)', color: 'var(--text)' }}
              />
              {slugConflict && (
                <span className="text-[11px] font-medium" style={{ color: '#B44332' }}>
                  এই Slug ইতিমধ্যে ব্যবহৃত!
                </span>
              )}
            </div>
          </div>

          {/* Editor Mode Toggle: Seamless Visual Rich Text <-> Raw HTML Code + Preview/SEO/Versions */}
          <div className="flex flex-wrap items-center gap-1.5">
            {([
              ['write', 'ভিজ্যুয়াল এডিটর', FileText],
              ['html', '</> HTML কোড', Code2],
              ['preview', 'লাইভ প্রিভিউ', Eye],
              ['seo', 'SEO ও সোশ্যাল প্রিভিউ', Search],
              ['versions', `ভার্সন হিস্ট্রি (${toBnNum(versions.length)})`, History],
            ] as const).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => handleSwitchEditorTab(id)}
                className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors"
                style={{
                  backgroundColor: panelTab === id ? '#2d5a4c' : 'var(--surface)',
                  borderColor: panelTab === id ? '#2d5a4c' : 'var(--border)',
                  color: panelTab === id ? '#ffffff' : 'var(--text)',
                }}
              >
                <Icon className="h-3.5 w-3.5" /> {label}
              </button>
            ))}
            {bijoyFeedback && (
              <span className="ml-auto text-[11px] font-semibold" style={{ color: '#2d5a4c' }}>
                {bijoyFeedback}
              </span>
            )}
          </div>

          {/* Auto-detected Bijoy (SutonnyMJ) conversion banner */}
          {bijoyDetected && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3.5 py-2 text-xs"
              style={{ borderColor: '#2d5a4c', backgroundColor: 'rgba(45, 90, 76, 0.08)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text)' }}>
                <Languages className="h-4 w-4 shrink-0" style={{ color: '#2d5a4c' }} />
                বিজয় (SutonnyMJ) ফন্ট শনাক্ত হয়েছে — এক ক্লিকে ইউনিকোড বাংলায় রূপান্তর করুন
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleQuickBijoyConvert}
                  className="rounded px-2.5 py-1 text-[11px] font-semibold text-white"
                  style={{ backgroundColor: '#2d5a4c' }}
                >
                  এক ক্লিকে রূপান্তর
                </button>
                <button
                  type="button"
                  onClick={handleOpenBijoyModal}
                  className="rounded border px-2 py-1 text-[11px] font-medium"
                  style={{ borderColor: '#2d5a4c', color: '#2d5a4c' }}
                >
                  কনভার্টার খুলুন
                </button>
                <button
                  type="button"
                  onClick={() => setBijoyBannerDismissed(true)}
                  aria-label="Dismiss Bijoy notice"
                  className="p-0.5 opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}

          {panelTab === 'write' && (
            <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
              {/* Visual Rich Text Toolbar */}
              <div className="flex flex-wrap items-center gap-0.5 border-b p-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}>
                {[
                  { icon: Undo2, title: 'Undo', onClick: () => execVisualCommand('undo') },
                  { icon: Redo2, title: 'Redo', onClick: () => execVisualCommand('redo') },
                  { icon: Bold, title: 'Bold (Ctrl+B)', onClick: () => execVisualCommand('bold') },
                  { icon: Italic, title: 'Italic (Ctrl+I)', onClick: () => execVisualCommand('italic') },
                  { icon: Underline, title: 'Underline (Ctrl+U)', onClick: () => execVisualCommand('underline') },
                  { icon: Strikethrough, title: 'Strikethrough', onClick: () => execVisualCommand('strikeThrough') },
                  { icon: Heading1, title: 'Heading 1', onClick: () => execVisualCommand('formatBlock', 'H1') },
                  { icon: Heading2, title: 'Heading 2', onClick: () => execVisualCommand('formatBlock', 'H2') },
                  { icon: Heading3, title: 'Heading 3', onClick: () => execVisualCommand('formatBlock', 'H3') },
                  { icon: Heading4, title: 'Heading 4', onClick: () => execVisualCommand('formatBlock', 'H4') },
                  { icon: AlignLeft, title: 'Align Left', onClick: () => execVisualCommand('justifyLeft') },
                  { icon: AlignCenter, title: 'Align Center', onClick: () => execVisualCommand('justifyCenter') },
                  { icon: AlignRight, title: 'Align Right', onClick: () => execVisualCommand('justifyRight') },
                  { icon: List, title: 'Bullet List', onClick: () => execVisualCommand('insertUnorderedList') },
                  { icon: ListOrdered, title: 'Numbered List', onClick: () => execVisualCommand('insertOrderedList') },
                  { icon: Quote, title: 'Blockquote', onClick: () => execVisualCommand('formatBlock', 'BLOCKQUOTE') },
                  { icon: Minus, title: 'Divider', onClick: () => execVisualCommand('insertHorizontalRule') },
                  {
                    icon: Link2,
                    title: 'Insert Link',
                    onClick: () => {
                      saveVisualSelection();
                      setLinkBarOpen((v) => !v);
                    },
                  },
                  {
                    icon: ImageIcon,
                    title: 'Media Library ছবি',
                    onClick: () => {
                      saveVisualSelection();
                      setMediaPickerTarget('inline');
                    },
                  },
                  {
                    icon: Table2,
                    title: 'Table Builder',
                    onClick: () => {
                      saveVisualSelection();
                      setTableBuilderOpen(true);
                    },
                  },
                  {
                    icon: Volume2,
                    title: 'Audio Embed',
                    onClick: () => {
                      saveVisualSelection();
                      setMediaPickerTarget('audio');
                    },
                  },
                  {
                    icon: Video,
                    title: 'Video / Spotify Embed',
                    onClick: () => {
                      saveVisualSelection();
                      setHtmlEmbedOpen(true);
                    },
                  },
                  {
                    icon: Code,
                    title: 'Code Block',
                    onClick: () => insertHtmlIntoEditor('<pre><code>এখানে কোড লিখুন</code></pre><p><br /></p>'),
                  },
                  {
                    icon: Code2,
                    title: 'Custom HTML Embed',
                    onClick: () => {
                      saveVisualSelection();
                      setHtmlEmbedOpen(true);
                    },
                  },
                  {
                    icon: Sparkles,
                    title: 'Footnote / Citation',
                    onClick: () =>
                      insertHtmlIntoEditor(
                        '<aside class="cms-footnote"><strong>তথ্যসূত্র:</strong> উৎস উল্লেখ করুন</aside><p><br /></p>'
                      ),
                  },
                ].map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.title}
                      type="button"
                      title={tool.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={tool.onClick}
                      className="rounded p-1.5 hover:bg-[var(--surface)] transition-colors"
                      style={{ color: 'var(--text)' }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleOpenBijoyModal}
                  title="Bijoy (SutonnyMJ) → Unicode বাংলা কনভার্টার"
                  className="ml-auto inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold hover:bg-[var(--surface)]"
                  style={{ borderColor: '#2d5a4c', color: '#2d5a4c' }}
                >
                  <Languages className="h-3.5 w-3.5" />
                  Bijoy → Unicode
                </button>
              </div>

              {/* Inline Link Composer (no window.prompt!) */}
              {linkBarOpen && (
                <div
                  className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
                >
                  <Link2 className="h-3.5 w-3.5 shrink-0" style={{ color: '#2d5a4c' }} />
                  <input
                    type="url"
                    value={linkUrlDraft}
                    onChange={(e) => setLinkUrlDraft(e.target.value)}
                    placeholder="https://..."
                    className="flex-1 min-w-[180px] rounded border px-2.5 py-1 text-xs outline-none"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const url = linkUrlDraft.trim();
                      if (url && /^https?:\/\//i.test(url)) {
                        execVisualCommand('createLink', url);
                      }
                      setLinkBarOpen(false);
                      setLinkUrlDraft('https://');
                    }}
                    className="rounded px-3 py-1 font-semibold text-white"
                    style={{ backgroundColor: '#2d5a4c' }}
                  >
                    লিংক যোগ করুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkBarOpen(false)}
                    className="rounded border px-2 py-1"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    বাতিল
                  </button>
                </div>
              )}

              {/* True WYSIWYG Visual Rich Text Canvas */}
              <div
                ref={richEditorRef}
                contentEditable
                suppressContentEditableWarning
                onInput={syncFromRichEditor}
                onMouseUp={saveVisualSelection}
                onKeyUp={saveVisualSelection}
                onDrop={handleDropImage}
                onDragOver={(e) => e.preventDefault()}
                data-placeholder="বাংলা বা ইংরেজিতে লেখা শুরু করুন... Word/Google Docs থেকে সরাসরি কপি-পেস্ট, ছবি Drag & Drop অথবা উপরের টুলবার ব্যবহার করুন।"
                className="cms-rich-editor w-full p-5 sm:p-6 overflow-y-auto max-h-[680px]"
              />
            </div>
          )}

          {panelTab === 'html' && (
            <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)', backgroundColor: '#0f1714' }}>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[11px] text-[#cfe4db]" style={{ borderColor: '#213a31', backgroundColor: '#162721' }}>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Code2 className="h-3.5 w-3.5" />
                  Raw HTML Source Editor (XSS-Safe)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHtmlEmbedOpen(true)}
                    className="rounded border border-[#2d5a4c] px-2 py-0.5 text-[11px] font-medium text-[#d7efe5] hover:bg-[#1e3830]"
                  >
                    + এমবেড স্নিপেট
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenBijoyModal}
                    className="rounded border border-[#2d5a4c] px-2 py-0.5 text-[11px] font-medium text-[#d7efe5] hover:bg-[#1e3830]"
                  >
                    Bijoy → Unicode
                  </button>
                  <button
                    type="button"
                    onClick={() => updateBodyWithHistory(formatHtmlSource(body))}
                    className="rounded border border-[#2d5a4c] px-2 py-0.5 text-[11px] font-medium text-[#d7efe5] hover:bg-[#1e3830]"
                  >
                    ফরম্যাট
                  </button>
                  <button
                    type="button"
                    onClick={() => setSplitHtmlPreview((v) => !v)}
                    className="rounded border border-[#2d5a4c] px-2 py-0.5 text-[11px] font-medium text-[#d7efe5] hover:bg-[#1e3830]"
                  >
                    {splitHtmlPreview ? 'শুধু কোড' : 'স্প্লিট প্রিভিউ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchEditorTab('write')}
                    className="rounded px-2.5 py-0.5 text-[11px] font-semibold text-white"
                    style={{ backgroundColor: '#2d5a4c' }}
                  >
                    ভিজ্যুয়াল মোড
                  </button>
                </div>
              </div>
              <div className={splitHtmlPreview ? 'grid lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#213a31]' : ''}>
                <textarea
                  ref={textareaRef}
                  rows={20}
                  value={body}
                  onChange={(e) => updateBodyWithHistory(e.target.value)}
                  spellCheck={false}
                  placeholder={'<div class="cms-callout">\n  <h2>কাস্টম HTML শিরোনাম</h2>\n  <p>এখানে সরাসরি HTML, টেবিল বা নিরাপদ iframe লিখতে পারেন...</p>\n</div>'}
                  className="w-full p-4 font-mono text-[13px] leading-relaxed outline-none bg-transparent text-[#e2f2eb] resize-y"
                />
                {splitHtmlPreview && (
                  <div
                    className="p-5 overflow-y-auto max-h-[520px] cms-html-content"
                    style={{ backgroundColor: 'var(--surface)', color: 'var(--text)' }}
                  >
                    <p className="text-[10px] font-semibold uppercase tracking-wider mb-3" style={{ color: '#2d5a4c' }}>
                      লাইভ নিরাপদ প্রিভিউ
                    </p>
                    {body.trim() ? (
                      <div dangerouslySetInnerHTML={{ __html: sanitizeCmsHtml(buildSafeEmbedHtml(body)) }} />
                    ) : (
                      <p className="text-xs opacity-60">কোড লিখলে এখানে সাথে সাথে প্রিভিউ দেখাবে...</p>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {panelTab === 'preview' && (
            <div className="rounded-lg border p-6 sm:p-8 reader-prose min-h-[380px]" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
              {image && <img src={image} alt={title} className="w-full max-h-72 object-cover rounded-lg mb-6" />}
              <h1 className="font-editorial text-3xl font-bold mb-2">{title || 'শিরোনামহীন লেখা'}</h1>
              {subtitle && <p className="text-base mb-6" style={{ color: 'var(--text-muted)' }}>{subtitle}</p>}
              {renderPreview()}
            </div>
          )}

          {panelTab === 'seo' && (
            <div className="rounded-lg border p-5 space-y-4 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">SEO Title</label>
                  <input type="text" value={seo.seoTitle || ''} onChange={(e) => setSeo({ ...seo, seoTitle: e.target.value })} placeholder={title} className="w-full rounded border px-3 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Focus Keyword</label>
                  <input type="text" value={seo.focusKeyword || ''} onChange={(e) => setSeo({ ...seo, focusKeyword: e.target.value })} placeholder="যেমন: আত্মশুদ্ধি, সীরাহ" className="w-full rounded border px-3 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Meta Description</label>
                <textarea rows={2} value={seo.metaDescription || ''} onChange={(e) => setSeo({ ...seo, metaDescription: e.target.value })} placeholder="সার্চ ইঞ্জিনে দেখানোর জন্য সংক্ষিপ্ত বিবরণ..." className="w-full rounded border px-3 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Canonical URL</label>
                  <input type="url" value={seo.canonicalUrl || ''} onChange={(e) => setSeo({ ...seo, canonicalUrl: e.target.value })} placeholder="https://..." className="w-full rounded border px-3 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Open Graph Image</label>
                  <div className="flex gap-1.5">
                    <input type="text" value={seo.ogImage || ''} onChange={(e) => setSeo({ ...seo, ogImage: e.target.value })} placeholder="URL" className="flex-1 rounded border px-3 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                    <button type="button" onClick={() => setMediaPickerTarget('og')} className="rounded border px-2.5" style={{ borderColor: 'var(--border)' }}>বাছুন</button>
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={Boolean(seo.noIndex)} onChange={(e) => setSeo({ ...seo, noIndex: e.target.checked })} />
                সার্চ ইঞ্জিন থেকে লুকান (noindex)
              </label>
              <div className="rounded border p-3 space-y-1" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                <p className="text-[11px] font-semibold" style={{ color: 'var(--primary)' }}>Google প্রিভিউ</p>
                <p className="text-sm font-bold text-[#1A0DAB]">{seo.seoTitle || title || 'লেখার শিরোনাম'}</p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{seo.metaDescription || subtitle || 'লেখার সংক্ষিপ্ত বিবরণ এখানে দেখাবে...'}</p>
              </div>
            </div>
          )}

          {panelTab === 'versions' && (
            <div className="rounded-lg border p-5 space-y-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
              {versions.length === 0 ? (
                <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
                  এখনো কোনো পূর্ববর্তী সংস্করণ সংরক্ষিত হয়নি। লেখা সংরক্ষণ করলেই স্বয়ংক্রিয়ভাবে ভার্সন তৈরি হবে।
                </p>
              ) : (
                <div className="space-y-3">
                  {versions.map((v) => (
                    <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 text-xs" style={{ borderColor: 'var(--border)' }}>
                      <div>
                        <p className="font-semibold">{v.title}</p>
                        <p style={{ color: 'var(--text-muted)' }}>{v.editorName} · {v.timestamp} · {v.note}</p>
                      </div>
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setCompareVersionId(compareVersionId === v.id ? null : v.id)} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--border)' }}>
                          {compareVersionId === v.id ? 'বন্ধ করুন' : 'তুলনা'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setTitle(v.title);
                            updateBodyWithHistory(v.body);
                            setPanelTab('write');
                          }}
                          className="rounded px-2.5 py-1 font-semibold"
                          style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                        >
                          Restore
                        </button>
                      </div>
                    </div>
                  ))}
                  {activeVersion && (
                    <div className="rounded border p-3 max-h-60 overflow-y-auto text-xs space-y-1 font-mono" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                      {computeLineDiff(activeVersion.body, body).map((d, i) => (
                        <div
                          key={i}
                          style={{
                            color: d.type === 'added' ? '#1E6142' : d.type === 'removed' ? '#B44332' : 'var(--text-muted)',
                            backgroundColor: d.type === 'added' ? 'rgba(40,107,75,0.08)' : d.type === 'removed' ? 'rgba(180,67,50,0.08)' : 'transparent',
                          }}
                        >
                          {d.type === 'added' ? '+ ' : d.type === 'removed' ? '- ' : '  '}
                          {d.line || ' '}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right 4 Cols: Publishing & Metadata Inspector */}
        <aside className="lg:col-span-4 space-y-4">
          {/* Publishing Workflow */}
          <div className="rounded-lg border p-4 space-y-3 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">প্রকাশনা ও ওয়ার্কফ্লো</h3>
              <span className="rounded px-2 py-0.5 font-semibold" style={{ backgroundColor: STATUS_META[status].bg, color: STATUS_META[status].color }}>
                {STATUS_META[status].label}
              </span>
            </div>

            <div className="space-y-2 pt-1">
              <label className="block font-medium" style={{ color: 'var(--text-muted)' }}>নির্ধারিত সময়ে প্রকাশ (Schedule)</label>
              <input
                type="datetime-local"
                value={scheduledLocal}
                onChange={(e) => setScheduledLocal(e.target.value)}
                className="w-full rounded border px-2.5 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full rounded border px-2.5 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button type="button" onClick={() => commitArticle('draft')} className="inline-flex items-center justify-center gap-1 rounded border px-2.5 py-2 font-medium" style={{ borderColor: 'var(--border)' }}>
                <Save className="h-3.5 w-3.5" /> Save Draft
              </button>
              <button type="button" onClick={() => commitArticle('pending_review')} className="inline-flex items-center justify-center gap-1 rounded border px-2.5 py-2 font-medium" style={{ borderColor: 'var(--border)' }}>
                <Send className="h-3.5 w-3.5" /> Review-এ পাঠান
              </button>
              <button type="button" onClick={() => commitArticle('scheduled')} className="inline-flex items-center justify-center gap-1 rounded border px-2.5 py-2 font-medium" style={{ borderColor: '#3949AB', color: '#3949AB' }}>
                <CalendarClock className="h-3.5 w-3.5" /> Schedule
              </button>
              <button type="button" onClick={() => commitArticle('published')} className="inline-flex items-center justify-center gap-1 rounded px-2.5 py-2 font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>
                <Check className="h-3.5 w-3.5" /> Publish Now
              </button>
            </div>
            <label className="flex items-center gap-2 pt-1">
              <input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
              হোমপেজ নির্বাচিত লেখা (Featured)
            </label>
          </div>

          {/* Pre-Publish Checklist */}
          <div className="rounded-lg border p-4 space-y-2 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <h3 className="text-sm font-bold">প্রকাশের পূর্বে চেকলিস্ট</h3>
            {[
              { ok: Boolean(title.trim()), label: 'শিরোনাম যুক্ত হয়েছে' },
              { ok: Boolean(category.trim()), label: 'ক্যাটাগরি নির্বাচিত হয়েছে' },
              { ok: Boolean(image.trim()), label: 'Featured Image যুক্ত হয়েছে' },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-2">
                {item.ok ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: '#2d5a4c' }} />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 opacity-40" />
                )}
                <span style={{ color: item.ok ? 'var(--text)' : 'var(--text-muted)' }}>
                  {item.label}
                </span>
              </div>
            ))}
          </div>

          {/* Metadata */}
          <div className="rounded-lg border p-4 space-y-3 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <h3 className="text-sm font-bold">বিভাগ, লেখক ও মিডিয়া</h3>
            <div>
              <label className="block mb-1 font-medium">ক্যাটাগরি</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full rounded border px-2.5 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}>
                {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">লেখক</label>
              <select value={authorId} onChange={(e) => setAuthorId(e.target.value)} className="w-full rounded border px-2.5 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}>
                {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">ট্যাগ (কমা দিয়ে আলাদা করুন)</label>
              <input type="text" value={tagsInput} onChange={(e) => setTagsInput(e.target.value)} placeholder="ইতিহাস, সীরাহ, মনন" className="w-full rounded border px-2.5 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            </div>
            <div>
              <label className="block mb-1 font-medium">প্রকাশের তারিখ (বাংলা)</label>
              <input type="text" value={publishDate} onChange={(e) => setPublishDate(e.target.value)} className="w-full rounded border px-2.5 py-2 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            </div>
            <div>
              <label className="block mb-1 font-medium">সংক্ষিপ্ত বিবরণ (Excerpt)</label>
              <textarea rows={2} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} className="w-full rounded border px-2.5 py-1.5 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
            </div>
            <div>
              <label className="block mb-1 font-medium">Featured Image</label>
              <div className="flex gap-1.5">
                <input type="text" value={image} onChange={(e) => setImage(e.target.value)} placeholder="ছবির URL বা লাইব্রেরি" className="flex-1 rounded border px-2.5 py-1.5 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
                <button type="button" onClick={() => setMediaPickerTarget('cover')} className="rounded border px-2.5 py-1.5 font-medium" style={{ borderColor: 'var(--border)' }}>
                  বাছুন
                </button>
              </div>
              {image && <img src={image} alt={imageAltText || title} className="mt-2 h-24 w-full object-cover rounded border" style={{ borderColor: 'var(--border)' }} />}
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={imageAltText}
                  onChange={(e) => setImageAltText(e.target.value)}
                  placeholder="Alt Text"
                  className="rounded border px-2 py-1 text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
                <input
                  type="text"
                  value={imageCredit}
                  onChange={(e) => setImageCredit(e.target.value)}
                  placeholder="ছবির ক্রেডিট / ক্যাপশন"
                  className="rounded border px-2 py-1 text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
            </div>
            {(contentType === 'audio' || audioUrl) && (
              <div>
                <label className="block mb-1 font-medium">Audio URL</label>
                <input type="url" value={audioUrl} onChange={(e) => setAudioUrl(e.target.value)} placeholder="https://.../audio.mp3" className="w-full rounded border px-2.5 py-1.5 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              </div>
            )}
            {(contentType === 'video' || videoUrl) && (
              <div>
                <label className="block mb-1 font-medium">Video URL</label>
                <input type="url" value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://.../video.mp4" className="w-full rounded border px-2.5 py-1.5 outline-none" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }} />
              </div>
            )}
          </div>

          {/* Editorial Notes & Related Posts */}
          <div className="rounded-lg border p-4 space-y-3 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            <h3 className="text-sm font-bold">সম্পাদকীয় নোট ও সংশ্লিষ্ট লেখা</h3>
            <div>
              <label className="block mb-1 font-medium">অভ্যন্তরীণ নোট (গোপন)</label>
              <textarea
                rows={2}
                value={editorialNotes}
                onChange={(e) => setEditorialNotes(e.target.value)}
                placeholder="সম্পাদক বা লেখকের জন্য অভ্যন্তরীণ নির্দেশনা..."
                className="w-full rounded border px-2.5 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">সংশ্লিষ্ট লেখা (Related Posts)</label>
              <input
                type="text"
                value={relatedSearch}
                onChange={(e) => setRelatedSearch(e.target.value)}
                placeholder="শিরোনাম দিয়ে খুঁজুন..."
                className="w-full rounded border px-2.5 py-1.5 outline-none mb-2"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
              <div className="max-h-32 overflow-y-auto space-y-1">
                {articles
                  .filter((a) => a.id !== initialArticle?.id)
                  .filter((a) => !relatedSearch.trim() || a.title.toLowerCase().includes(relatedSearch.trim().toLowerCase()))
                  .slice(0, 6)
                  .map((a) => {
                    const checked = relatedIds.includes(a.id);
                    return (
                      <label key={a.id} className="flex items-center gap-2 rounded px-2 py-1 hover:bg-[var(--surface-muted)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setRelatedIds((prev) =>
                              checked ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                            )
                          }
                        />
                        <span className="truncate">{a.title}</span>
                      </label>
                    );
                  })}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Custom HTML & Media Embed Modal */}
      <CustomEmbedModal
        open={htmlEmbedOpen}
        onClose={() => setHtmlEmbedOpen(false)}
        onInsertEmbed={(safeHtml) => insertHtmlIntoEditor(`${safeHtml}<p><br /></p>`)}
      />

      {/* Side-by-side Bijoy (SutonnyMJ) -> Unicode Converter Modal */}
      <BijoyConverterModal
        open={bijoyModalOpen}
        initialText={bijoyInitialText}
        onClose={() => setBijoyModalOpen(false)}
        onInsertUnicode={(unicodeText) => {
          if (panelTab === 'write' && richEditorRef.current) {
            restoreVisualSelection();
            document.execCommand('insertText', false, unicodeText);
            syncFromRichEditor();
          } else {
            insertSnippet(unicodeText);
          }
          setBijoyFeedback('ইউনিকোড লেখা যুক্ত হয়েছে ✓');
          window.setTimeout(() => setBijoyFeedback(''), 2500);
        }}
        onReplaceBody={(unicodeText) => {
          updateBodyWithHistory(unicodeText);
          lastVisualHtmlRef.current = '';
          setBijoyBannerDismissed(true);
          setBijoyFeedback('পুরো লেখা ইউনিকোডে প্রতিস্থাপিত ✓');
          window.setTimeout(() => setBijoyFeedback(''), 2500);
        }}
      />

      {/* Table Builder Modal */}
      {tableBuilderOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-xl border p-5 space-y-4" style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-bold">টেবিল বিল্ডার</h3>
              <button type="button" onClick={() => setTableBuilderOpen(false)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block mb-1 font-medium">সারি (Rows)</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={tableRows}
                  onChange={(e) => setTableRows(Number(e.target.value) || 1)}
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
              <div>
                <label className="block mb-1 font-medium">কলাম (Cols)</label>
                <input
                  type="number"
                  min={1}
                  max={6}
                  value={tableCols}
                  onChange={(e) => setTableCols(Number(e.target.value) || 1)}
                  className="w-full rounded border px-2.5 py-1.5 outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setTableBuilderOpen(false)} className="rounded border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>
                বাতিল
              </button>
              <button
                type="button"
                onClick={handleInsertTable}
                className="rounded px-4 py-1.5 text-xs font-semibold text-white"
                style={{ backgroundColor: '#2d5a4c' }}
              >
                টেবিল যোগ করুন
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Media Picker Modal */}
      {mediaPickerTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-4xl max-h-[85vh] overflow-y-auto rounded-xl border p-5 space-y-4" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-xl font-bold">মিডিয়া লাইব্রেরি থেকে নির্বাচন করুন</h3>
              <button type="button" onClick={() => setMediaPickerTarget(null)} className="p-1.5 rounded hover:bg-[var(--surface-muted)]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <MediaLibraryView
              assets={mediaAssets}
              maxUploadSizeMb={cmsSettings.maxUploadSizeMb}
              uploaderName={editorName}
              pickerMode
              onAddAssets={onAddMediaAssets}
              onUpdateAsset={onUpdateMediaAsset}
              onDeleteAsset={onDeleteMediaAsset}
              onSelectAsset={(asset) => {
                if (mediaPickerTarget === 'cover') setImage(asset.url);
                else if (mediaPickerTarget === 'og') setSeo({ ...seo, ogImage: asset.url });
                else if (mediaPickerTarget === 'audio') {
                  setAudioUrl(asset.url);
                  insertHtmlIntoEditor(
                    `<figure class="cms-audio-embed"><figcaption>${asset.name}</figcaption><audio controls preload="none" src="${asset.url}"></audio></figure><p><br /></p>`
                  );
                } else {
                  const caption = asset.altText || asset.name;
                  insertHtmlIntoEditor(
                    `<figure><img src="${asset.url}" alt="${caption}" /><figcaption>${caption}</figcaption></figure><p><br /></p>`
                  );
                }
                setMediaPickerTarget(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
