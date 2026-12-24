import React, { useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  FileEdit,
  FileText,
  FolderTree,
  Headphones,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Moon,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Star,
  Sun,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  Article,
  Author,
  CategoryInfo,
  CmsActivityLog,
  CmsRole,
  CmsSettings,
  CommentItem,
  ContactMessage,
  ContentStatus,
  Episode,
  MediaAsset,
  Pearl,
  Poem,
  Series,
  SiteSettings,
  TagInfo,
} from '../types';
import { formatScheduleDisplay, STATUS_META } from '../utils/cmsUtils';
import { formatBengaliDate, formatDuration, formatViews, sanitizeId, toBnNum } from '../utils/helpers';
import { BulkImportView } from './cms/BulkImportView';
import {
  CmsAnalyticsView,
  CmsCalendarView,
  CmsCategoriesView,
  CmsSettingsView,
  CmsTagsView,
} from './cms/CmsSubViews';
import { DashboardInsights } from './cms/DashboardInsights';
import { MediaLibraryView } from './cms/MediaLibraryView';
import { UniversalEditor } from './cms/UniversalEditor';

export interface AdminDashboardProps {
  articles: Article[];
  poems: Poem[];
  pearls: Pearl[];
  authors: Author[];
  seriesList: Series[];
  categories: CategoryInfo[];
  tags: TagInfo[];
  mediaAssets: MediaAsset[];
  activityLogs: CmsActivityLog[];
  comments: CommentItem[];
  contactMessages: ContactMessage[];
  siteSettings: SiteSettings;
  cmsSettings: CmsSettings;
  isAdmin: boolean;
  editorName: string;
  onSeedFirestore: () => void;
  onSaveArticle: (article: Article, asDuplicate?: boolean) => void;
  onBulkUpdateArticles: (ids: string[], patch: Partial<Article>, addTag?: string) => void;
  onDeleteArticle: (id: string, permanent?: boolean) => void;
  onImportArticles: (articles: Article[]) => void;
  onSetFeatured: (id: string) => void;
  onSavePoem: (poem: Poem) => void;
  onDeletePoem: (id: string) => void;
  onSavePearl: (pearl: Pearl) => void;
  onDeletePearl: (id: string) => void;
  onSaveAuthor: (author: Author) => void;
  onDeleteAuthor: (id: string) => void;
  onUpdateAuthorRole: (authorId: string, role: CmsRole) => void;
  onSaveSeries: (series: Series) => void;
  onDeleteSeries: (id: string) => void;
  onSaveCategory: (cat: CategoryInfo) => void;
  onDeleteCategory: (id: string) => void;
  onAddTag: (name: string) => void;
  onDeleteTag: (id: string) => void;
  onAddMediaAssets: (assets: MediaAsset[]) => void;
  onUpdateMediaAsset: (asset: MediaAsset) => void;
  onDeleteMediaAsset: (id: string) => void;
  onModerateComment: (id: string, status: CommentItem['status']) => void;
  onDeleteComment: (id: string) => void;
  onSaveSettings: (settings: SiteSettings) => void;
  onSaveCmsSettings: (settings: CmsSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  sessionTimeoutMinutes?: number;
  suspiciousAttempts?: number;
  onChangeSessionTimeout?: (minutes: number) => void;
  onLockSession?: () => void;
  onSignOut?: () => void;
  onResetAdminPin?: () => void;
  onClearSuspiciousAttempts?: () => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
}

type CmsSection =
  | 'overview'
  | 'all'
  | 'editor'
  | 'articles'
  | 'drafts'
  | 'scheduled'
  | 'published'
  | 'pending'
  | 'archived'
  | 'trash'
  | 'categories'
  | 'tags'
  | 'authors'
  | 'series'
  | 'poems'
  | 'pearls'
  | 'media'
  | 'import'
  | 'comments'
  | 'messages'
  | 'analytics'
  | 'calendar'
  | 'settings';

const PAGE_SIZE = 15;

export const AdminDashboard: React.FC<AdminDashboardProps> = (props) => {
  const {
    articles,
    poems,
    pearls,
    authors,
    seriesList,
    categories,
    tags,
    mediaAssets,
    activityLogs,
    comments,
    contactMessages,
    siteSettings,
    cmsSettings,
    isAdmin,
    editorName,
  } = props;

  const [section, setSection] = useState<CmsSection>('overview');
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [scheduledPresetIso, setScheduledPresetIso] = useState<string | undefined>(undefined);

  // List search, filter, sort, pagination & bulk selection
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'latest' | 'oldest' | 'views' | 'updated'>('latest');
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCategory, setBulkCategory] = useState('');
  const [bulkAuthor, setBulkAuthor] = useState('');
  const [bulkTag, setBulkTag] = useState('');
  const [confirmPermanentDelete, setConfirmPermanentDelete] = useState(false);

  // Author & Series quick editors
  const [authorDraft, setAuthorDraft] = useState<Partial<Author> | null>(null);
  const [seriesDraft, setSeriesDraft] = useState<Partial<Series> | null>(null);
  const [episodeDraft, setEpisodeDraft] = useState<Partial<Episode> | null>(null);

  // Live overview stats
  const stats = useMemo(() => {
    const active = articles.filter((a) => a.status !== 'trash');
    return {
      total: active.length,
      published: articles.filter((a) => a.status === 'published').length,
      drafts: articles.filter((a) => a.status === 'draft').length,
      scheduled: articles.filter((a) => a.status === 'scheduled').length,
      pending: articles.filter((a) => a.status === 'pending_review').length,
      archived: articles.filter((a) => a.status === 'archived').length,
      trash: articles.filter((a) => a.status === 'trash').length,
      poems: poems.length,
      audioSeries: seriesList.length,
      media: mediaAssets.length,
      authors: authors.length,
      flaggedComments: comments.filter((c) => c.status === 'flagged').length,
    };
  }, [articles, poems, seriesList, mediaAssets, authors, comments]);

  const navGroups: { group: string; items: { id: CmsSection; label: string; icon: React.ComponentType<{ className?: string }>; count?: number }[] }[] = [
    {
      group: 'প্রধান',
      items: [
        { id: 'overview', label: 'ওভারভিউ', icon: LayoutDashboard },
        { id: 'editor', label: 'নতুন কনটেন্ট', icon: Plus },
        { id: 'all', label: 'সব কনটেন্ট', icon: FileText, count: stats.total },
      ],
    },
    {
      group: 'প্রকাশনা ওয়ার্কফ্লো',
      items: [
        { id: 'published', label: 'প্রকাশিত', icon: CheckCircle2, count: stats.published },
        { id: 'drafts', label: 'খসড়া (Drafts)', icon: FileEdit, count: stats.drafts },
        { id: 'scheduled', label: 'শিডিউলড', icon: Clock, count: stats.scheduled },
        { id: 'pending', label: 'পর্যালোচনা', icon: FileCheck2, count: stats.pending },
        { id: 'archived', label: 'আর্কাইভ', icon: Archive, count: stats.archived },
        { id: 'trash', label: 'ট্র্যাশ', icon: Trash2, count: stats.trash },
      ],
    },
    {
      group: 'বিভাগ ও লাইব্রেরি',
      items: [
        { id: 'media', label: 'মিডিয়া লাইব্রেরি', icon: ImageIcon, count: stats.media },
        { id: 'import', label: 'বাল্ক ইমপোর্ট', icon: Upload },
        { id: 'categories', label: 'ক্যাটাগরি', icon: FolderTree, count: categories.length },
        { id: 'tags', label: 'ট্যাগ', icon: Tag, count: tags.length },
        { id: 'authors', label: 'লেখক', icon: Users, count: stats.authors },
        { id: 'series', label: 'সিরিজ ও অডিও', icon: Headphones, count: stats.audioSeries },
        { id: 'poems', label: 'কবিতা ও মুক্তা', icon: FileText, count: poems.length + pearls.length },
      ],
    },
    {
      group: 'পর্যবেক্ষণ ও সেটিংস',
      items: [
        { id: 'calendar', label: 'ক্যালেন্ডার', icon: Calendar },
        { id: 'analytics', label: 'অ্যানালিটিক্স', icon: BarChart3 },
        { id: 'comments', label: 'মন্তব্য', icon: MessageSquare, count: stats.flaggedComments || undefined },
        { id: 'messages', label: 'বার্তা', icon: Mail, count: contactMessages.length || undefined },
        { id: 'settings', label: 'CMS সেটিংস', icon: Settings },
      ],
    },
  ];

  // Filtered articles for table views
  const isContentList = ['all', 'articles', 'drafts', 'scheduled', 'published', 'pending', 'archived', 'trash'].includes(section);

  const filteredArticles = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = articles.filter((a) => {
      if (section === 'published' && a.status !== 'published') return false;
      if (section === 'drafts' && a.status !== 'draft') return false;
      if (section === 'scheduled' && a.status !== 'scheduled') return false;
      if (section === 'pending' && a.status !== 'pending_review') return false;
      if (section === 'archived' && a.status !== 'archived') return false;
      if (section === 'trash' && a.status !== 'trash') return false;
      if ((section === 'all' || section === 'articles') && a.status === 'trash') return false;
      if (catFilter !== 'all' && a.category !== catFilter) return false;
      if (!q) return true;
      return (
        a.title.toLowerCase().includes(q) ||
        a.authorName.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q)) ||
        a.body.toLowerCase().includes(q)
      );
    });

    if (sortBy === 'views') list = [...list].sort((a, b) => b.views - a.views);
    else if (sortBy === 'oldest') list = [...list].reverse();
    else if (sortBy === 'updated') {
      list = [...list].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    }
    return list;
  }, [articles, section, search, catFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / PAGE_SIZE));
  const pagedArticles = filteredArticles.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openEditor = (article: Article | null = null, presetIso?: string) => {
    setEditingArticle(article);
    setScheduledPresetIso(presetIso);
    setSection('editor');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleSelectAllPage = () => {
    const pageIds = pagedArticles.map((a) => a.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    else setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
  };

  if (!isAdmin) {
    return (
      <div className="mx-auto max-w-xl px-5 py-20 text-center space-y-4">
        <h1 className="font-editorial text-3xl font-bold">অ্যাডমিন CMS অ্যাক্সেস সীমিত</h1>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          অপেক্ষার পূর্ণাঙ্গ Content Management System (CMS) শুধুমাত্র অনুমোদিত অ্যাডমিন অ্যাকাউন্ট দিয়ে ব্যবহার করা যাবে। অনুগ্রহ করে অ্যাডমিন Google অ্যাকাউন্ট দিয়ে সাইন ইন করুন।
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 pt-6 pb-16 animate-fade">
      {/* Top Banner */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4" style={{ borderColor: 'var(--border)' }}>
        <div>
          <p className="text-xs font-medium" style={{ color: 'var(--primary)' }}>অপেক্ষা Editorial CMS</p>
          <h1 className="font-editorial text-2xl sm:text-3xl font-bold">পূর্ণাঙ্গ কনটেন্ট ব্যবস্থাপনা ড্যাশবোর্ড</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-55" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (section === 'overview' && e.target.value.trim()) {
                  setSection('all');
                }
              }}
              placeholder="লেখা, লেখক বা ট্যাগ খুঁজুন..."
              className="w-48 sm:w-56 rounded-md border pl-8 pr-3 py-2 text-xs outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
            />
          </div>
          {props.onToggleDarkMode && (
            <button
              type="button"
              onClick={props.onToggleDarkMode}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)' }}
              title={props.isDarkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
              aria-label="ডার্ক মোড টগল"
            >
              {props.isDarkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setSection('import')}
            className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            style={{ borderColor: 'var(--border)' }}
          >
            <Upload className="h-3.5 w-3.5" /> বাল্ক ইমপোর্ট
          </button>
          <button
            type="button"
            onClick={() => openEditor(null)}
            className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: '#2d5a4c', color: '#ffffff' }}
          >
            <Plus className="h-3.5 w-3.5" /> নতুন কনটেন্ট
          </button>
          {props.onLockSession && (
            <button
              type="button"
              onClick={props.onLockSession}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)' }}
              title="সেশন লক করুন"
            >
              <Lock className="h-3.5 w-3.5" /> লক
            </button>
          )}
          {props.onSignOut && (
            <button
              type="button"
              onClick={props.onSignOut}
              className="inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
              style={{ borderColor: '#B44332', color: '#B44332' }}
              title="লগআউট"
            >
              <LogOut className="h-3.5 w-3.5" /> লগআউট
            </button>
          )}
        </div>
      </div>

      {/* Layout: Left Sidebar + Main Workspace */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Sidebar */}
        <nav className="lg:col-span-3 xl:col-span-2 space-y-4">
          {/* Mobile horizontal scroll bar */}
          <div className="flex lg:hidden gap-1.5 overflow-x-auto pb-2">
            {navGroups.flatMap((g) => g.items).map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setSection(item.id);
                    setPage(1);
                    setSelectedIds([]);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    color: active ? 'var(--primary-ink)' : 'var(--text)',
                  }}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {/* Desktop vertical grouped sidebar */}
          <div className="hidden lg:block rounded-lg border p-3 space-y-4 sticky top-20" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
            {navGroups.map((g) => (
              <div key={g.group} className="space-y-1">
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  {g.group}
                </p>
                {g.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSection(item.id);
                        setPage(1);
                        setSelectedIds([]);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--primary)' : 'transparent',
                        color: active ? 'var(--primary-ink)' : 'var(--text)',
                      }}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.count === 'number' && (
                        <span className="text-[10px] tabular-nums opacity-75">{toBnNum(item.count)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </nav>

        {/* Main Workspace */}
        <div className="lg:col-span-9 xl:col-span-10 min-w-0 space-y-6">
          {/* OVERVIEW */}
          {section === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                {[
                  { label: 'প্রকাশিত লেখা', value: stats.published, go: 'published' as CmsSection },
                  { label: 'খসড়া (Drafts)', value: stats.drafts, go: 'drafts' as CmsSection },
                  { label: 'শিডিউলড পোস্ট', value: stats.scheduled, go: 'scheduled' as CmsSection },
                  { label: 'পর্যালোচনায়', value: stats.pending, go: 'pending' as CmsSection },
                  { label: 'মোট কবিতা', value: stats.poems, go: 'poems' as CmsSection },
                  { label: 'অডিও সিরিজ', value: stats.audioSeries, go: 'series' as CmsSection },
                  { label: 'মিডিয়া ফাইল', value: stats.media, go: 'media' as CmsSection },
                  { label: 'মোট লেখক', value: stats.authors, go: 'authors' as CmsSection },
                ].map((kpi) => (
                  <button
                    key={kpi.label}
                    type="button"
                    onClick={() => setSection(kpi.go)}
                    className="rounded-lg border p-4 text-left hover:bg-[var(--surface-muted)] transition-colors"
                    style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                  >
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{kpi.label}</p>
                    <p className="font-editorial text-2xl sm:text-3xl font-bold tabular-nums mt-1">{toBnNum(kpi.value)}</p>
                  </button>
                ))}
              </div>

              <DashboardInsights
                articles={articles}
                onQuickSaveDraft={(draftTitle, draftNote) => {
                  const id = `draft-${Date.now()}`;
                  const nowDate = formatBengaliDate();
                  const draft: Article = {
                    id,
                    title: draftTitle,
                    slug: sanitizeId(draftTitle),
                    subtitle: draftNote.slice(0, 120) || 'কুইক ড্রাফট নোট',
                    category: categories[0]?.name || 'ইসলাম',
                    section: 'article',
                    contentType: 'article',
                    authorId: authors[0]?.id || 'opekkha-editorial',
                    authorName: editorName || authors[0]?.name || 'অপেক্ষা সম্পাদকীয়',
                    body: draftNote || draftTitle,
                    readTimeMinutes: 1,
                    views: 0,
                    featured: false,
                    status: 'draft',
                    publishDate: nowDate,
                    tags: [],
                    updatedAt: new Date().toISOString(),
                  };
                  props.onSaveArticle(draft);
                }}
              />

              <div className="grid gap-5 lg:grid-cols-3">
                <div className="rounded-xl border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                  <h3 className="font-editorial text-lg font-bold">সর্বশেষ সম্পাদিত ও প্রকাশিত</h3>
                  <div className="space-y-2.5">
                    {articles.filter((a) => a.status !== 'trash').slice(0, 5).map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 border-b pb-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                        <div className="min-w-0">
                          <button type="button" onClick={() => openEditor(a)} className="font-semibold hover:underline truncate block text-left">
                            {a.title}
                          </button>
                          <span style={{ color: 'var(--text-muted)' }}>{a.authorName} · {a.category}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="rounded px-1.5 py-0.5 text-[10px] font-semibold" style={{ backgroundColor: STATUS_META[a.status].bg, color: STATUS_META[a.status].color }}>
                            {STATUS_META[a.status].label}
                          </span>
                          <button
                            type="button"
                            onClick={() => openEditor(a)}
                            title="সম্পাদনা করুন"
                            aria-label="সম্পাদনা"
                            className="rounded p-1 hover:bg-[var(--surface-muted)]"
                          >
                            <Pencil className="h-3.5 w-3.5" style={{ color: '#2d5a4c' }} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                  <h3 className="font-editorial text-lg font-bold">সর্বাধিক পঠিত</h3>
                  <div className="space-y-2.5">
                    {[...articles].sort((a, b) => b.views - a.views).slice(0, 5).map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 border-b pb-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                        <button type="button" onClick={() => openEditor(a)} className="font-medium truncate hover:underline text-left">
                          {a.title}
                        </button>
                        <span className="tabular-nums shrink-0 font-semibold" style={{ color: '#2d5a4c' }}>
                          {formatViews(a.views)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                  <div className="flex items-center justify-between">
                    <h3 className="font-editorial text-lg font-bold">সাম্প্রতিক মন্তব্য</h3>
                    <button
                      type="button"
                      onClick={() => setSection('comments')}
                      className="text-[11px] font-semibold hover:underline"
                      style={{ color: '#2d5a4c' }}
                    >
                      সব দেখুন
                    </button>
                  </div>
                  {comments.length === 0 ? (
                    <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                      এখনো কোনো মতামত নেই
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {comments.slice(0, 4).map((c) => (
                        <div key={c.id} className="rounded-lg border p-2.5 text-xs space-y-1.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold truncate">{c.authorName}</span>
                            <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{c.createdAt}</span>
                          </div>
                          <p className="line-clamp-2 opacity-85">{c.body}</p>
                          <div className="flex items-center gap-2 pt-0.5">
                            {c.status !== 'approved' && (
                              <button
                                type="button"
                                onClick={() => props.onModerateComment(c.id, 'approved')}
                                className="rounded px-2 py-0.5 text-[10px] font-semibold text-white"
                                style={{ backgroundColor: '#2d5a4c' }}
                              >
                                অনুমোদন
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSection('comments')}
                              className="text-[10px] font-medium hover:underline"
                              style={{ color: 'var(--primary)' }}
                            >
                              মতামত দেখুন
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* UNIVERSAL EDITOR */}
          {section === 'editor' && (
            <UniversalEditor
              initialArticle={editingArticle}
              initialScheduledIso={scheduledPresetIso}
              articles={articles}
              categories={categories}
              authors={authors}
              mediaAssets={mediaAssets}
              cmsSettings={cmsSettings}
              editorName={editorName}
              onSaveArticle={(art, asDup) => {
                props.onSaveArticle(art, asDup);
                setEditingArticle(art);
              }}
              onSavePoem={props.onSavePoem}
              onSavePearl={props.onSavePearl}
              onOpenSeriesManager={() => setSection('series')}
              onAddMediaAssets={props.onAddMediaAssets}
              onUpdateMediaAsset={props.onUpdateMediaAsset}
              onDeleteMediaAsset={props.onDeleteMediaAsset}
              onClose={() => {
                setEditingArticle(null);
                setScheduledPresetIso(undefined);
                setSection('all');
              }}
            />
          )}

          {/* CONTENT LIST + SEARCH + FILTER + PAGINATION + BULK ACTIONS */}
          {isContentList && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    placeholder="শিরোনাম, লেখক, ট্যাগ বা মূল লেখা দিয়ে খুঁজুন..."
                    className="w-full rounded-md border pl-9 pr-3 py-2 text-xs outline-none"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
                <select
                  value={catFilter}
                  onChange={(e) => {
                    setCatFilter(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-md border px-3 py-2 text-xs outline-none"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <option value="all">সব ক্যাটাগরি</option>
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="rounded-md border px-3 py-2 text-xs outline-none"
                  style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <option value="latest">নতুন আগে</option>
                  <option value="oldest">পুরোনো আগে</option>
                  <option value="views">সর্বাধিক পঠিত</option>
                  <option value="updated">সর্বশেষ সম্পাদিত</option>
                </select>
              </div>

              {/* Bulk Actions Bar */}
              {selectedIds.length > 0 && (
                <div className="rounded-lg border p-3 flex flex-wrap items-center gap-2 text-xs" style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--surface)' }}>
                  <span className="font-bold mr-1 tabular-nums">{toBnNum(selectedIds.length)}টি নির্বাচিত:</span>
                  <button type="button" onClick={() => { props.onBulkUpdateArticles(selectedIds, { status: 'published' }); setSelectedIds([]); }} className="rounded px-2.5 py-1 font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>Publish</button>
                  <button type="button" onClick={() => { props.onBulkUpdateArticles(selectedIds, { status: 'draft' }); setSelectedIds([]); }} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--border)' }}>Draft</button>
                  <button type="button" onClick={() => { props.onBulkUpdateArticles(selectedIds, { status: 'archived' }); setSelectedIds([]); }} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--border)' }}>Archive</button>

                  <select value={bulkCategory} onChange={(e) => { if (e.target.value) { props.onBulkUpdateArticles(selectedIds, { category: e.target.value }); setBulkCategory(''); setSelectedIds([]); } }} className="rounded border px-2 py-1" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                    <option value="">ক্যাটাগরি বদলান...</option>
                    {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                  </select>

                  <select value={bulkAuthor} onChange={(e) => { const au = authors.find((x) => x.id === e.target.value); if (au) { props.onBulkUpdateArticles(selectedIds, { authorId: au.id, authorName: au.name }); setBulkAuthor(''); setSelectedIds([]); } }} className="rounded border px-2 py-1" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}>
                    <option value="">লেখক বদলান...</option>
                    {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>

                  <input
                    type="text"
                    value={bulkTag}
                    onChange={(e) => setBulkTag(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && bulkTag.trim()) {
                        props.onBulkUpdateArticles(selectedIds, {}, bulkTag.trim());
                        setBulkTag('');
                        setSelectedIds([]);
                      }
                    }}
                    placeholder="+ ট্যাগ যোগ (Enter)"
                    className="w-32 rounded border px-2 py-1 outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }}
                  />

                  {section === 'trash' ? (
                    <>
                      <button type="button" onClick={() => { props.onBulkUpdateArticles(selectedIds, { status: 'draft' }); setSelectedIds([]); }} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>Restore</button>
                      <button type="button" onClick={() => setConfirmPermanentDelete(true)} className="rounded px-2.5 py-1 text-white" style={{ backgroundColor: '#B44332' }}>স্থায়ীভাবে মুছুন</button>
                    </>
                  ) : (
                    <button type="button" onClick={() => { props.onBulkUpdateArticles(selectedIds, { status: 'trash', deletedAt: new Date().toISOString() }); setSelectedIds([]); }} className="rounded border px-2.5 py-1" style={{ borderColor: '#B44332', color: '#B44332' }}>Trash-এ পাঠান</button>
                  )}
                </div>
              )}

              {confirmPermanentDelete && (
                <div className="rounded-lg border p-4 flex flex-wrap items-center justify-between gap-3 text-xs" style={{ borderColor: '#B44332', backgroundColor: 'var(--surface)' }}>
                  <span>সতর্কতা: নির্বাচিত {toBnNum(selectedIds.length)}টি লেখা স্থায়ীভাবে মুছে ফেলা হবে! এটি ফিরিয়ে আনা যাবে না।</span>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setConfirmPermanentDelete(false)} className="rounded border px-3 py-1" style={{ borderColor: 'var(--border)' }}>বাতিল</button>
                    <button
                      type="button"
                      onClick={() => {
                        selectedIds.forEach((id) => props.onDeleteArticle(id, true));
                        setSelectedIds([]);
                        setConfirmPermanentDelete(false);
                      }}
                      className="rounded px-3 py-1 font-semibold text-white"
                      style={{ backgroundColor: '#B44332' }}
                    >
                      নিশ্চিত মুছুন
                    </button>
                  </div>
                </div>
              )}

              {/* Table */}
              <div className="rounded-lg border overflow-x-auto" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                <table className="w-full text-xs">
                  <thead style={{ backgroundColor: 'var(--surface-muted)' }}>
                    <tr>
                      <th className="p-3 w-10">
                        <input
                          type="checkbox"
                          checked={pagedArticles.length > 0 && pagedArticles.every((a) => selectedIds.includes(a.id))}
                          onChange={toggleSelectAllPage}
                        />
                      </th>
                      <th className="text-left p-3">শিরোনাম</th>
                      <th className="text-left p-3">অবস্থা</th>
                      <th className="text-left p-3">ক্যাটাগরি</th>
                      <th className="text-left p-3">লেখক</th>
                      <th className="text-right p-3">পাঠক</th>
                      <th className="text-right p-3">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                    {pagedArticles.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-10 text-center" style={{ color: 'var(--text-muted)' }}>
                          এই বিভাগে কোনো কনটেন্ট পাওয়া যায়নি।
                        </td>
                      </tr>
                    ) : (
                      pagedArticles.map((a) => (
                        <tr key={a.id} className="hover:bg-[var(--surface-muted)]">
                          <td className="p-3">
                            <input type="checkbox" checked={selectedIds.includes(a.id)} onChange={() => toggleSelect(a.id)} />
                          </td>
                          <td className="p-3 min-w-[220px]">
                            <button type="button" onClick={() => openEditor(a)} className="font-semibold hover:underline text-left block">
                              {a.title}
                            </button>
                            <p className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {a.status === 'scheduled'
                                ? `শিডিউল: ${formatScheduleDisplay(a.scheduledAt, a.timezone)}`
                                : a.publishDate}
                            </p>
                          </td>
                          <td className="p-3">
                            <span className="rounded px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap" style={{ backgroundColor: STATUS_META[a.status].bg, color: STATUS_META[a.status].color }}>
                              {STATUS_META[a.status].label}
                            </span>
                          </td>
                          <td className="p-3 whitespace-nowrap">{a.category}</td>
                          <td className="p-3 whitespace-nowrap">{a.authorName}</td>
                          <td className="p-3 text-right tabular-nums">{formatViews(a.views)}</td>
                          <td className="p-3">
                            <div className="flex justify-end gap-1">
                              <button type="button" title="সম্পাদনা" onClick={() => openEditor(a)} className="p-1 rounded hover:bg-[var(--bg)]"><Pencil className="h-3.5 w-3.5" /></button>
                              <button type="button" title="Featured" onClick={() => props.onSetFeatured(a.id)} className="p-1 rounded hover:bg-[var(--bg)]" style={{ color: siteSettings.featuredArticleId === a.id ? 'var(--accent)' : 'inherit' }}>
                                <Star className="h-3.5 w-3.5" fill={siteSettings.featuredArticleId === a.id ? 'currentColor' : 'none'} />
                              </button>
                              <button type="button" title="কপি" onClick={() => props.onSaveArticle({ ...a, id: `${a.id}-copy-${Date.now().toString(36).slice(-3)}`, slug: `${a.slug}-copy-${Date.now().toString(36).slice(-3)}`, title: `${a.title} (কপি)`, status: 'draft', views: 0 }, true)} className="p-1 rounded hover:bg-[var(--bg)]"><Copy className="h-3.5 w-3.5" /></button>
                              {a.status === 'trash' ? (
                                <button type="button" title="Restore" onClick={() => props.onBulkUpdateArticles([a.id], { status: 'draft' })} className="p-1 rounded hover:bg-[var(--bg)]" style={{ color: 'var(--primary)' }}><RotateCcw className="h-3.5 w-3.5" /></button>
                              ) : (
                                <button type="button" title="Trash-এ পাঠান" onClick={() => props.onDeleteArticle(a.id, false)} className="p-1 rounded hover:bg-[var(--bg)]" style={{ color: '#B44332' }}><Trash2 className="h-3.5 w-3.5" /></button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span style={{ color: 'var(--text-muted)' }}>
                    পৃষ্ঠা {toBnNum(page)} / {toBnNum(totalPages)} (মোট {toBnNum(filteredArticles.length)}টি)
                  </span>
                  <div className="flex gap-1.5">
                    <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-3 py-1 disabled:opacity-40" style={{ borderColor: 'var(--border)' }}>আগেরটি</button>
                    <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} className="rounded border px-3 py-1 disabled:opacity-40" style={{ borderColor: 'var(--border)' }}>পরেরটি</button>
                  </div>
                </div>
              )}
            </div>
          )}

          {section === 'media' && (
            <MediaLibraryView
              assets={mediaAssets}
              maxUploadSizeMb={cmsSettings.maxUploadSizeMb}
              uploaderName={editorName}
              onAddAssets={props.onAddMediaAssets}
              onUpdateAsset={props.onUpdateMediaAsset}
              onDeleteAsset={props.onDeleteMediaAsset}
            />
          )}

          {section === 'import' && (
            <BulkImportView
              existingArticles={articles}
              categories={categories}
              authors={authors}
              defaultImportStatus={cmsSettings.defaultImportStatus}
              onImportArticles={props.onImportArticles}
            />
          )}

          {section === 'categories' && (
            <CmsCategoriesView
              categories={categories}
              articles={articles}
              onSaveCategory={props.onSaveCategory}
              onDeleteCategory={props.onDeleteCategory}
            />
          )}

          {section === 'tags' && (
            <CmsTagsView
              tags={tags}
              articles={articles}
              onAddTag={props.onAddTag}
              onDeleteTag={props.onDeleteTag}
            />
          )}

          {section === 'calendar' && (
            <CmsCalendarView
              articles={articles}
              timezone={cmsSettings.defaultTimezone}
              onEditArticle={(a) => openEditor(a)}
              onCreateScheduled={(iso) => openEditor(null, iso)}
            />
          )}

          {section === 'analytics' && (
            <CmsAnalyticsView articles={articles} comments={comments} categories={categories} />
          )}

          {section === 'settings' && (
            <CmsSettingsView
              cmsSettings={cmsSettings}
              siteName={siteSettings.siteName}
              tagline={siteSettings.tagline}
              authors={authors}
              activityLogs={activityLogs}
              sessionTimeoutMinutes={props.sessionTimeoutMinutes}
              suspiciousAttempts={props.suspiciousAttempts}
              onChangeSessionTimeout={props.onChangeSessionTimeout}
              onLockSession={props.onLockSession}
              onResetAdminPin={props.onResetAdminPin}
              onClearSuspiciousAttempts={props.onClearSuspiciousAttempts}
              onSaveCmsSettings={props.onSaveCmsSettings}
              onSaveSiteIdentity={(name, tag) => props.onSaveSettings({ ...siteSettings, siteName: name, tagline: tag })}
              onUpdateAuthorRole={props.onUpdateAuthorRole}
              onSeedFirestore={props.onSeedFirestore}
              onExportBackup={props.onExportBackup}
              onImportBackup={props.onImportBackup}
            />
          )}

          {/* AUTHORS CRUD */}
          {section === 'authors' && (
            <div className="space-y-5">
              <div className="flex justify-between items-center">
                <h2 className="font-editorial text-xl font-bold">লেখক ব্যবস্থাপনা</h2>
                <button
                  type="button"
                  onClick={() => setAuthorDraft({ name: '', role: 'লেখক', bio: '', accent: '#286B4B', cmsRole: 'author' })}
                  className="inline-flex items-center gap-1 rounded-md px-3.5 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  <Plus className="h-3.5 w-3.5" /> নতুন লেখক
                </button>
              </div>
              {authorDraft && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!authorDraft.name?.trim()) return;
                    const id = authorDraft.id || sanitizeId(authorDraft.name);
                    props.onSaveAuthor({
                      id,
                      name: authorDraft.name.trim(),
                      slug: authorDraft.slug || id,
                      role: authorDraft.role || 'লেখক',
                      bio: authorDraft.bio || '',
                      email: authorDraft.email || undefined,
                      cmsRole:
                        authorDraft.cmsRole === 'editor' || authorDraft.cmsRole === 'contributor'
                          ? authorDraft.cmsRole
                          : 'author',
                      initials: authorDraft.initials || authorDraft.name.trim().slice(0, 1),
                      accent: authorDraft.accent || '#286B4B',
                      articleCount: authorDraft.articleCount || 0,
                    });
                    setAuthorDraft(null);
                  }}
                  className="rounded-lg border p-5 space-y-3"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <div className="grid sm:grid-cols-3 gap-3 text-xs">
                    <input type="text" required value={authorDraft.name || ''} onChange={(e) => setAuthorDraft({ ...authorDraft, name: e.target.value })} placeholder="লেখকের নাম" className="rounded border px-3 py-2" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                    <input type="text" value={authorDraft.role || ''} onChange={(e) => setAuthorDraft({ ...authorDraft, role: e.target.value })} placeholder="পদবি" className="rounded border px-3 py-2" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                    <input type="email" value={authorDraft.email || ''} onChange={(e) => setAuthorDraft({ ...authorDraft, email: e.target.value })} placeholder="ইমেইল (ঐচ্ছিক)" className="rounded border px-3 py-2" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                  </div>
                  <textarea rows={2} value={authorDraft.bio || ''} onChange={(e) => setAuthorDraft({ ...authorDraft, bio: e.target.value })} placeholder="সংক্ষিপ্ত পরিচিতি" className="w-full rounded border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                  <div className="flex gap-2">
                    <button type="submit" className="rounded px-4 py-1.5 text-xs font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>সংরক্ষণ</button>
                    <button type="button" onClick={() => setAuthorDraft(null)} className="rounded border px-3 py-1.5 text-xs" style={{ borderColor: 'var(--border)' }}>বাতিল</button>
                  </div>
                </form>
              )}
              <div className="grid sm:grid-cols-2 gap-3.5">
                {authors.map((au) => (
                  <div key={au.id} className="flex items-start justify-between gap-3 rounded-lg border p-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                    <div className="flex gap-3 min-w-0">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-white" style={{ backgroundColor: au.accent }}>{au.initials}</div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{au.name}</p>
                        <p className="text-xs" style={{ color: 'var(--primary)' }}>{au.role} · {au.cmsRole || 'author'}</p>
                        <p className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--text-muted)' }}>{au.bio}</p>
                      </div>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <button type="button" onClick={() => setAuthorDraft(au)} className="p-1.5"><Pencil className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => props.onDeleteAuthor(au.id)} className="p-1.5" style={{ color: '#B44332' }}><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SERIES & EPISODES CRUD */}
          {section === 'series' && (
            <div className="space-y-5">
              <div className="flex justify-between items-center">
                <h2 className="font-editorial text-xl font-bold">সিরিজ ও অডিও পর্ব</h2>
                <button
                  type="button"
                  onClick={() => setSeriesDraft({ title: '', description: '', category: 'ইসলাম', accent: 'forest', episodes: [] })}
                  className="inline-flex items-center gap-1 rounded-md px-3.5 py-2 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  <Plus className="h-3.5 w-3.5" /> নতুন সিরিজ
                </button>
              </div>
              {seriesDraft && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!seriesDraft.title?.trim()) return;
                    const id = seriesDraft.id || sanitizeId(seriesDraft.title);
                    const au = authors.find((a) => a.id === seriesDraft.authorId) || authors[0];
                    props.onSaveSeries({
                      id,
                      slug: seriesDraft.slug || id,
                      title: seriesDraft.title.trim(),
                      description: seriesDraft.description || '',
                      category: seriesDraft.category || 'ইসলাম',
                      authorId: au?.id || 'opekkha-editorial',
                      authorName: au?.name || editorName,
                      coverImage: seriesDraft.coverImage,
                      accent: (seriesDraft.accent as Series['accent']) || 'forest',
                      episodes: seriesDraft.episodes || [],
                    });
                    setSeriesDraft(null);
                  }}
                  className="rounded-lg border p-5 space-y-3 text-xs"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <div className="grid sm:grid-cols-2 gap-3">
                    <input type="text" required value={seriesDraft.title || ''} onChange={(e) => setSeriesDraft({ ...seriesDraft, title: e.target.value })} placeholder="সিরিজের নাম" className="rounded border px-3 py-2" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                    <input type="text" value={seriesDraft.category || ''} onChange={(e) => setSeriesDraft({ ...seriesDraft, category: e.target.value })} placeholder="ক্যাটাগরি" className="rounded border px-3 py-2" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                  </div>
                  <textarea rows={2} value={seriesDraft.description || ''} onChange={(e) => setSeriesDraft({ ...seriesDraft, description: e.target.value })} placeholder="সিরিজের বিবরণ" className="w-full rounded border px-3 py-2" style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)' }} />
                  <div className="flex gap-2">
                    <button type="submit" className="rounded px-4 py-1.5 font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>সংরক্ষণ</button>
                    <button type="button" onClick={() => setSeriesDraft(null)} className="rounded border px-3 py-1.5" style={{ borderColor: 'var(--border)' }}>বাতিল</button>
                  </div>
                </form>
              )}
              <div className="space-y-4">
                {seriesList.map((s) => (
                  <div key={s.id} className="rounded-lg border p-4 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-editorial text-lg font-bold">{s.title}</p>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{s.category} · {toBnNum(s.episodes.length)} পর্ব</p>
                      </div>
                      <div className="flex gap-2 text-xs">
                        <button type="button" onClick={() => setEpisodeDraft({ id: `ep-${Date.now()}`, number: s.episodes.length + 1, durationSec: 300, summary: '', transcript: '', publishDate: 'আজ', title: '' })} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>+ পর্ব</button>
                        <button type="button" onClick={() => props.onDeleteSeries(s.id)} className="p-1" style={{ color: '#B44332' }}><Trash2 className="h-3.5 w-3.5" /></button>
                      </div>
                    </div>
                    {episodeDraft && (
                      <div className="rounded border p-3 space-y-2 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
                        <input type="text" value={episodeDraft.title || ''} onChange={(e) => setEpisodeDraft({ ...episodeDraft, title: e.target.value })} placeholder="পর্বের শিরোনাম" className="w-full rounded border px-2.5 py-1.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }} />
                        <input type="url" value={episodeDraft.audioUrl || ''} onChange={(e) => setEpisodeDraft({ ...episodeDraft, audioUrl: e.target.value })} placeholder="কাস্টম অডিও MP3 URL (ঐচ্ছিক)" className="w-full rounded border px-2.5 py-1.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }} />
                        <textarea rows={2} value={episodeDraft.transcript || ''} onChange={(e) => setEpisodeDraft({ ...episodeDraft, transcript: e.target.value })} placeholder="পর্বের ট্রান্সক্রিপ্ট (বাংলা ন্যারেশনের জন্য)" className="w-full rounded border px-2.5 py-1.5" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }} />
                        <div className="flex gap-2">
                          <button type="button" onClick={() => { if (!episodeDraft.title?.trim()) return; const ep: Episode = { id: episodeDraft.id || `ep-${Date.now()}`, number: episodeDraft.number || s.episodes.length + 1, title: episodeDraft.title.trim(), durationSec: episodeDraft.durationSec || 300, summary: episodeDraft.summary || '', transcript: episodeDraft.transcript || '', audioUrl: episodeDraft.audioUrl || undefined, publishDate: 'আজ' }; props.onSaveSeries({ ...s, episodes: [...s.episodes, ep] }); setEpisodeDraft(null); }} className="rounded px-3 py-1 font-semibold" style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}>পর্ব যুক্ত করুন</button>
                          <button type="button" onClick={() => setEpisodeDraft(null)} className="rounded border px-3 py-1" style={{ borderColor: 'var(--border)' }}>বাতিল</button>
                        </div>
                      </div>
                    )}
                    <div className="divide-y text-xs" style={{ borderColor: 'var(--border)' }}>
                      {s.episodes.map((ep) => (
                        <div key={ep.id} className="py-2 flex items-center justify-between gap-2">
                          <span>পর্ব {toBnNum(ep.number)}: {ep.title} {ep.audioUrl ? '· (MP3)' : ''}</span>
                          <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>{formatDuration(ep.durationSec)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* POEMS & PEARLS */}
          {section === 'poems' && (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-lg border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                <div className="flex items-center justify-between">
                  <h3 className="font-editorial text-lg font-bold">কবিতাসমূহ ({toBnNum(poems.length)})</h3>
                  <button type="button" onClick={() => openEditor(null)} className="text-xs font-semibold" style={{ color: 'var(--primary)' }}>+ নতুন কবিতা</button>
                </div>
                {poems.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b pb-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                    <div>
                      <p className="font-semibold">{p.title}</p>
                      <p style={{ color: 'var(--text-muted)' }}>{p.authorName} · {p.theme}</p>
                    </div>
                    <button type="button" onClick={() => props.onDeletePoem(p.id)} style={{ color: '#B44332' }}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
              <div className="rounded-lg border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                <h3 className="font-editorial text-lg font-bold">ছড়ানো মুক্তা ({toBnNum(pearls.length)})</h3>
                {pearls.map((p) => (
                  <div key={p.id} className="flex items-start justify-between gap-2 border-b pb-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                    <p className="line-clamp-2">“{p.text}” — <span style={{ color: 'var(--text-muted)' }}>{p.source}</span></p>
                    <button type="button" onClick={() => props.onDeletePearl(p.id)} className="shrink-0" style={{ color: '#B44332' }}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* COMMENTS MODERATION */}
          {section === 'comments' && (
            <div className="space-y-3">
              {comments.map((c) => (
                <div key={c.id} className="rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                  <div>
                    <p className="font-semibold">{c.authorName} <span className="font-normal" style={{ color: 'var(--text-muted)' }}>· {c.articleTitle} · {c.status}</span></p>
                    <p className="mt-1">{c.body}</p>
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <button type="button" onClick={() => props.onModerateComment(c.id, 'approved')} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>Approve</button>
                    <button type="button" onClick={() => props.onModerateComment(c.id, 'pending')} className="rounded border px-2.5 py-1" style={{ borderColor: 'var(--border)' }}>Hide</button>
                    <button type="button" onClick={() => props.onDeleteComment(c.id)} className="p-1" style={{ color: '#B44332' }}><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* CONTACT MESSAGES */}
          {section === 'messages' && (
            <div className="space-y-3">
              {contactMessages.length === 0 ? (
                <p className="text-sm text-center py-12" style={{ color: 'var(--text-muted)' }}>কোনো বার্তা এখনো আসেনি।</p>
              ) : (
                contactMessages.map((m) => (
                  <div key={m.id} className="rounded-lg border p-4 space-y-1 text-xs" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
                    <p className="font-bold text-sm">{m.subject}</p>
                    <p style={{ color: 'var(--primary)' }}>{m.name} · {m.email} · {m.createdAt}</p>
                    <p className="pt-1">{m.message}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
