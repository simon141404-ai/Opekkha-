import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getIdTokenResult, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ADMIN_EMAIL,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isStrictSuperAdmin,
  OperationType,
  testConnection,
} from './firebase';
import {
  DEFAULT_COLLECTIONS,
  SEED_ARTICLES,
  SEED_AUTHORS,
  SEED_CATEGORIES,
  SEED_COMMENTS,
  SEED_PEARLS,
  SEED_POEMS,
  SEED_SERIES,
  SEED_WALL_IMAGES,
} from './data/seedData';
import {
  Article,
  AudioTrack,
  Author,
  BookmarkCollection,
  BookmarkItem,
  BookmarkItemType,
  CategoryInfo,
  CmsActivityLog,
  CmsRole,
  CmsSettings,
  CommentItem,
  ContactMessage,
  InAppNotification,
  MediaAsset,
  NewsletterState,
  PageRoute,
  Pearl,
  Poem,
  ReaderSettings,
  ReadingGoalState,
  ReadingHistoryItem,
  ReadingNote,
  Series,
  SiteSettings,
  TagInfo,
  UserProfile,
  WallImage,
} from './types';
import { downloadTextFile } from './utils/cmsUtils';
import {
  computeReadingStreak,
  copyText,
  downloadQuoteCardPng,
  downloadWallPosterPng,
  downloadXmlFeed,
  generateArticlesRSS,
  generateAudioRSS,
  getLocalDateKey,
  getMonthKey,
  sanitizeId,
} from './utils/helpers';
import {
  exportArticleToPdf,
  exportPoemToPdf,
  exportReadingReportToPdf,
} from './utils/pdfExport';
import { ambientAudio, speakBengali, stopSpeaking } from './utils/audioSynth';
import { exportArticleToEpub, exportSeriesToEpub } from './utils/epubExport';
import { getOfflineArticle } from './utils/offlineArticles';
import { parseCurrentLocationToRoute, parsePathToRoute, routeToPath } from './utils/routing';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { ArticleView } from './components/ArticleView';
import { ArchivesView } from './components/ArchivesView';
import { ProfileView } from './components/ProfileView';
import { AdminDashboard } from './components/AdminDashboard';
import {
  AdminSecurityGate,
  loadAdminSecurityState,
  resetAdminPinHash,
  saveAdminSecurityState,
} from './components/cms/AdminSecurityGate';
import { ReaderSettingsDrawer } from './components/ReaderSettingsDrawer';
import { SearchModal } from './components/SearchModal';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { OfflineIndicator } from './components/PWAHelpers';
import { SignInModal } from './components/SignInModal';

const DEFAULT_READER_SETTINGS: ReaderSettings = {
  theme: 'paper',
  autoMatchDevice: false,
  font: 'noto-serif-bengali',
  fontSize: 100,
  lineSpacing: 'normal',
};

const STORAGE_KEYS = {
  reader: 'opekkha_reader_settings',
  bookmarks: 'opekkha_bookmarks',
  collections: 'opekkha_collections',
  history: 'opekkha_history',
  notes: 'opekkha_notes',
  newsletter: 'opekkha_newsletter',
  audio: 'opekkha_audio_state',
  notifications: 'opekkha_notifications',
  readingGoal: 'opekkha_reading_goal',
  cmsCategories: 'opekkha_cms_categories',
  cmsTags: 'opekkha_cms_tags',
  cmsMedia: 'opekkha_cms_media',
  cmsLogs: 'opekkha_cms_logs',
  cmsSettings: 'opekkha_cms_settings',
  articleViews: 'opekkha_article_views_v1',
};

const DARK_THEMES = new Set<ReaderSettings['theme']>([
  'darkblue',
  'ink',
  'charcoal',
  'forest',
  'jamun',
  'river',
  'black',
]);

const DEFAULT_CMS_SETTINGS: CmsSettings = {
  defaultTimezone: 'Asia/Dhaka',
  autoSaveSeconds: 3,
  defaultImportStatus: 'draft',
  maxUploadSizeMb: 10,
  requireReviewBeforePublish: false,
};

const DEFAULT_READING_GOAL: ReadingGoalState = {
  monthlyTarget: 10,
  activeDates: [],
  completedByMonth: {},
  bestStreak: 0,
};

interface SavedAudioState {
  seriesId: string;
  episodeId: string;
  currentTime: number;
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeRemoteImageUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.length > 800) return undefined;
  return trimmed;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined) out[k] = v;
  });
  return out;
}

function toFirestoreArticle(art: Article): Record<string, unknown> {
  const image = safeRemoteImageUrl(art.image);
  const audioUrl = safeRemoteImageUrl(art.audioUrl);
  const videoUrl = safeRemoteImageUrl(art.videoUrl);
  return stripUndefined({
    id: sanitizeId(art.id),
    title: art.title.slice(0, 240),
    slug: sanitizeId(art.slug || art.id).slice(0, 160),
    subtitle: (art.subtitle || '').slice(0, 600),
    excerpt: art.excerpt ? art.excerpt.slice(0, 600) : undefined,
    body: art.body.slice(0, 60000),
    category: art.category.slice(0, 80),
    section: art.section,
    contentType: art.contentType,
    authorId: sanitizeId(art.authorId || 'admin'),
    authorName: art.authorName.slice(0, 120),
    image,
    audioUrl,
    videoUrl,
    tags: (art.tags || []).slice(0, 20),
    readTimeMinutes: Math.min(180, Math.max(1, Number(art.readTimeMinutes) || 1)),
    views: Math.max(0, Number(art.views) || 0),
    featured: Boolean(art.featured),
    status: art.status,
    publishDate: (art.publishDate || '').slice(0, 60),
    scheduledAt: art.scheduledAt,
    timezone: art.timezone,
    deletedAt: art.deletedAt,
    seo: art.seo,
    updatedAt: new Date().toISOString(),
  });
}

function toFirestorePoem(poem: Poem): Record<string, unknown> {
  return stripUndefined({
    id: sanitizeId(poem.id),
    title: poem.title.slice(0, 200),
    authorId: sanitizeId(poem.authorId || 'admin'),
    authorName: poem.authorName.slice(0, 120),
    stanzas: poem.stanzas.slice(0, 8000),
    theme: (poem.theme || '').slice(0, 80),
    publishDate: (poem.publishDate || '').slice(0, 40),
    status: poem.status,
  });
}

function toFirestorePearl(pearl: Pearl): Record<string, unknown> {
  return stripUndefined({
    id: sanitizeId(pearl.id),
    text: pearl.text.slice(0, 1000),
    source: pearl.source.slice(0, 160),
    category: (pearl.category || '').slice(0, 80),
    status: pearl.status,
  });
}

function toFirestoreAuthor(author: Author): Record<string, unknown> {
  return stripUndefined({
    id: sanitizeId(author.id),
    name: author.name.slice(0, 120),
    slug: sanitizeId(author.slug || author.id).slice(0, 120),
    role: (author.role || '').slice(0, 100),
    bio: (author.bio || '').slice(0, 1000),
    email: author.email ? author.email.slice(0, 200) : undefined,
    cmsRole: author.cmsRole,
    initials: (author.initials || author.name.slice(0, 1)).slice(0, 8),
    accent: (author.accent || '#286B4B').slice(0, 32),
    articleCount: Math.max(0, Number(author.articleCount) || 0),
    socials: author.socials,
  });
}

function toFirestoreSeries(series: Series): Record<string, unknown> {
  const coverImage = safeRemoteImageUrl(series.coverImage);
  return stripUndefined({
    id: sanitizeId(series.id),
    title: series.title.slice(0, 200),
    slug: sanitizeId(series.slug || series.id).slice(0, 140),
    description: (series.description || '').slice(0, 1000),
    category: series.category.slice(0, 80),
    authorId: sanitizeId(series.authorId || 'admin'),
    authorName: series.authorName.slice(0, 120),
    coverImage,
    accent: series.accent,
    episodes: (series.episodes || []).slice(0, 60),
  });
}

const PEARL_PALETTES: WallImage['palette'][] = ['forest', 'indigo', 'terracotta', 'parchment'];

export default function App() {
  const [route, setRoute] = useState<PageRoute>(() => parseCurrentLocationToRoute());
  const [searchOpen, setSearchOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Content state (seeded + synced from Firestore)
  const [articles, setArticles] = useState<Article[]>(SEED_ARTICLES);
  const [poems, setPoems] = useState<Poem[]>(SEED_POEMS);
  const [pearls, setPearls] = useState<Pearl[]>(SEED_PEARLS);
  const [seriesList, setSeriesList] = useState<Series[]>(SEED_SERIES);
  const [wallImages] = useState<WallImage[]>(SEED_WALL_IMAGES);
  const [authors, setAuthors] = useState<Author[]>(SEED_AUTHORS);
  const [categories, setCategories] = useState<CategoryInfo[]>(() =>
    loadJson(STORAGE_KEYS.cmsCategories, SEED_CATEGORIES)
  );
  const [tags, setTags] = useState<TagInfo[]>(() => {
    const initialNames = Array.from(new Set(SEED_ARTICLES.flatMap((a) => a.tags)));
    return loadJson(
      STORAGE_KEYS.cmsTags,
      initialNames.map((name) => ({ id: sanitizeId(name), name, slug: sanitizeId(name) }))
    );
  });
  const [mediaAssets, setMediaAssets] = useState<MediaAsset[]>(() => {
    const seedMedia: MediaAsset[] = SEED_ARTICLES.filter((a) => a.image).map((a, idx) => ({
      id: `seed-media-${idx}`,
      name: `${a.slug}.jpg`,
      type: 'image',
      mimeType: 'image/jpeg',
      sizeBytes: 0,
      url: a.image || '',
      altText: a.title,
      uploadedBy: 'অপেক্ষা সম্পাদকীয়',
      uploadedAt: a.publishDate,
    }));
    return loadJson(STORAGE_KEYS.cmsMedia, seedMedia);
  });
  const [activityLogs, setActivityLogs] = useState<CmsActivityLog[]>(() =>
    loadJson(STORAGE_KEYS.cmsLogs, [])
  );
  const [cmsSettings, setCmsSettings] = useState<CmsSettings>(() =>
    loadJson(STORAGE_KEYS.cmsSettings, DEFAULT_CMS_SETTINGS)
  );
  const [comments, setComments] = useState<CommentItem[]>(SEED_COMMENTS);
  const [contactMessages, setContactMessages] = useState<ContactMessage[]>([]);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>({
    siteName: 'অপেক্ষা',
    tagline:
      'সাহিত্য, প্রবন্ধ, ইসলামিক ইতিহাস, কবিতা, অডিওবুক ও ছড়ানো মুক্তার একটি শান্ত ও পাঠকবান্ধব বাংলা ডিজিটাল প্রকাশনা প্ল্যাটফর্ম।',
    featuredArticleId: SEED_ARTICLES[0].id,
  });

  // Reader settings & real-time local view counts
  const [readerSettings, setReaderSettings] = useState<ReaderSettings>(() =>
    loadJson(STORAGE_KEYS.reader, DEFAULT_READER_SETTINGS)
  );
  const [articleViews, setArticleViews] = useState<Record<string, number>>(() =>
    loadJson<Record<string, number>>(STORAGE_KEYS.articleViews, {})
  );
  const lastCountedArticleRef = useRef<string | null>(null);

  // User & personalization state
  const [user, setUser] = useState<UserProfile | null>(null);
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => loadJson(STORAGE_KEYS.bookmarks, []));
  const [collections, setCollections] = useState<BookmarkCollection[]>(() =>
    loadJson(STORAGE_KEYS.collections, DEFAULT_COLLECTIONS)
  );
  const [history, setHistory] = useState<ReadingHistoryItem[]>(() => loadJson(STORAGE_KEYS.history, []));
  const [notes, setNotes] = useState<ReadingNote[]>(() => loadJson(STORAGE_KEYS.notes, []));
  const [notifications, setNotifications] = useState<InAppNotification[]>(() =>
    loadJson(STORAGE_KEYS.notifications, [])
  );
  const [readingGoal, setReadingGoal] = useState<ReadingGoalState>(() =>
    loadJson(STORAGE_KEYS.readingGoal, DEFAULT_READING_GOAL)
  );
  const [newsletter, setNewsletter] = useState<NewsletterState>(() =>
    loadJson(STORAGE_KEYS.newsletter, { email: '', active: false, frequency: 'weekly', categories: [] })
  );

  // Audio player state
  const [audioTrack, setAudioTrack] = useState<AudioTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(0.6);
  const [sleepMinutes, setSleepMinutes] = useState<number | null>(null);
  const [sleepAtEnd, setSleepAtEnd] = useState(false);
  const [zenFocusActive, setZenFocusActive] = useState(false);
  const [narrationActive, setNarrationActive] = useState(false);
  const sleepTimerRef = useRef<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const restoredAudioRef = useRef(false);
  const lastAudioSecRef = useRef<number>(-1);
  const lastAudioPersistRef = useRef<number>(0);

  // §22 Single Super Admin session security state
  const [adminSessionUnlocked, setAdminSessionUnlocked] = useState(false);
  const [activeSignInProvider, setActiveSignInProvider] = useState<string | null>(null);
  const [sessionTimeoutMinutes, setSessionTimeoutMinutes] = useState<number>(
    () => loadAdminSecurityState().sessionTimeoutMinutes || 30
  );
  const [suspiciousAttempts, setSuspiciousAttempts] = useState<number>(
    () => loadAdminSecurityState().suspiciousAttempts || 0
  );

  // Strictly enforce sole verified Google Account (simon141.404@gmail.com) + google.com active provider
  const emailVerified = Boolean(auth.currentUser?.emailVerified);
  const isAdmin = Boolean(
    user &&
      isStrictSuperAdmin(auth.currentUser, activeSignInProvider) &&
      activeSignInProvider === 'google.com'
  );
  const hasRealAudio = Boolean(audioTrack?.episode.audioUrl?.trim());
  const effectiveDuration = audioDuration || audioTrack?.episode.durationSec || 0;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // History routing sync (browser Back / Forward + shareable clean URLs)
  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathToRoute(window.location.pathname));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((next: PageRoute) => {
    setRoute(next);
    const nextPath = routeToPath(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState(null, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Apply theme, font, size, line spacing to <html>
  useEffect(() => {
    const root = document.documentElement;
    const fontMap: Record<ReaderSettings['font'], string> = {
      'hind-siliguri': "'Hind Siliguri', 'Noto Sans Bengali', sans-serif",
      'noto-sans-bengali': "'Noto Sans Bengali', 'Hind Siliguri', sans-serif",
      'noto-serif-bengali': "'Noto Serif Bengali', 'Tiro Bangla', Georgia, serif",
      'tiro-bangla': "'Tiro Bangla', 'Noto Serif Bengali', Georgia, serif",
    };
    const leadingMap = { tight: '1.45', normal: '1.75', loose: '2.1' };
    const clampedSize = Math.min(150, Math.max(75, readerSettings.fontSize));

    const applyThemeAttrs = () => {
      let resolvedTheme = readerSettings.theme;
      if (readerSettings.autoMatchDevice && typeof window !== 'undefined' && window.matchMedia) {
        resolvedTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'ink' : 'paper';
      }
      root.setAttribute('data-theme', resolvedTheme);
    };

    applyThemeAttrs();
    root.setAttribute('data-font', readerSettings.font);
    root.style.setProperty('--font-family', fontMap[readerSettings.font] || fontMap['noto-serif-bengali']);
    root.style.setProperty('--reader-font', fontMap[readerSettings.font] || fontMap['noto-serif-bengali']);
    root.style.setProperty('--reader-scale', String(clampedSize / 100));
    root.style.setProperty('--reader-leading', leadingMap[readerSettings.lineSpacing]);

    try {
      localStorage.setItem(STORAGE_KEYS.reader, JSON.stringify({ ...readerSettings, fontSize: clampedSize }));
    } catch {
      // ignore
    }

    if (readerSettings.autoMatchDevice && typeof window !== 'undefined' && window.matchMedia) {
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => applyThemeAttrs();
      mql.addEventListener('change', onSchemeChange);
      return () => mql.removeEventListener('change', onSchemeChange);
    }
  }, [readerSettings]);

  // Persist local state per slice so changing one item doesn't re-serialize unrelated collections
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(bookmarks)); } catch { /* ignore */ }
  }, [bookmarks]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.collections, JSON.stringify(collections)); } catch { /* ignore */ }
  }, [collections]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history)); } catch { /* ignore */ }
  }, [history]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.notes, JSON.stringify(notes)); } catch { /* ignore */ }
  }, [notes]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.newsletter, JSON.stringify(newsletter)); } catch { /* ignore */ }
  }, [newsletter]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.notifications, JSON.stringify(notifications)); } catch { /* ignore */ }
  }, [notifications]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.readingGoal, JSON.stringify(readingGoal)); } catch { /* ignore */ }
  }, [readingGoal]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.cmsCategories, JSON.stringify(categories)); } catch { /* ignore */ }
  }, [categories]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.cmsTags, JSON.stringify(tags)); } catch { /* ignore */ }
  }, [tags]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.cmsMedia, JSON.stringify(mediaAssets.slice(0, 60))); } catch { /* ignore */ }
  }, [mediaAssets]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.cmsLogs, JSON.stringify(activityLogs.slice(0, 100))); } catch { /* ignore */ }
  }, [activityLogs]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEYS.cmsSettings, JSON.stringify(cmsSettings)); } catch { /* ignore */ }
  }, [cmsSettings]);

  const logCmsAction = useCallback(
    (action: string, target: string, severity: 'info' | 'warning' | 'security' = 'info') => {
      const nowIso = new Date().toISOString();
      const id = `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const entry: CmsActivityLog = {
        id,
        action: action.slice(0, 120),
        target: target.slice(0, 240),
        actor: (user?.displayName || 'অ্যাডমিন').slice(0, 120),
        timestamp: new Date().toLocaleTimeString('bn-BD', { hour: '2-digit', minute: '2-digit' }),
        severity,
        createdAt: nowIso,
      };
      setActivityLogs((prev) => [entry, ...prev].slice(0, 100));
      if (isStrictSuperAdmin(auth.currentUser, activeSignInProvider) && activeSignInProvider === 'google.com') {
        void setDoc(doc(db, 'admin_logs', sanitizeId(id)), stripUndefined({ ...entry })).catch(() => {});
      }
    },
    [user?.displayName, activeSignInProvider]
  );

  // §22 Auto-lock Admin session after inactivity timeout
  useEffect(() => {
    if (!isAdmin || !adminSessionUnlocked || route.view !== 'admin') return;
    let timer: number | undefined;
    const resetTimer = () => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        setAdminSessionUnlocked(false);
        logCmsAction('Session Auto-Locked', 'নিষ্ক্রিয়তার কারণে লক হয়েছে', 'warning');
        showToast('নিরাপত্তার স্বার্থে নিষ্ক্রিয়তার কারণে অ্যাডমিন সেশন লক করা হয়েছে');
      }, Math.max(5, sessionTimeoutMinutes) * 60 * 1000);
    };
    const events: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    resetTimer();
    return () => {
      if (timer) window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [isAdmin, adminSessionUnlocked, route.view, sessionTimeoutMinutes, logCmsAction, showToast]);

  // Automatic Scheduled Post Publishing check (every 30s)
  useEffect(() => {
    const checkScheduled = () => {
      const now = Date.now();
      const due = articles.filter(
        (a) => a.status === 'scheduled' && a.scheduledAt && new Date(a.scheduledAt).getTime() <= now
      );
      if (due.length === 0) return;
      const dueIds = new Set(due.map((a) => a.id));
      setArticles((prev) =>
        prev.map((a) => (dueIds.has(a.id) ? { ...a, status: 'published', updatedAt: new Date().toISOString() } : a))
      );
      due.forEach((a) => {
        logCmsAction('Auto-Published (Scheduled)', a.title);
        if (isAdmin) {
          void setDoc(
            doc(db, 'articles', sanitizeId(a.id)),
            toFirestoreArticle({ ...a, status: 'published' })
          ).catch(() => {});
        }
      });
      showToast(`${due.length}টি নির্ধারিত লেখা স্বয়ংক্রিয়ভাবে প্রকাশিত হয়েছে`);
    };
    checkScheduled();
    const timer = window.setInterval(checkScheduled, 30000);
    return () => window.clearInterval(timer);
  }, [articles, isAdmin, logCmsAction, showToast]);

  // Restore Continue Listening once seriesList is ready
  useEffect(() => {
    if (restoredAudioRef.current || seriesList.length === 0) return;
    restoredAudioRef.current = true;
    const saved = loadJson<SavedAudioState | null>(STORAGE_KEYS.audio, null);
    if (!saved) return;
    const series = seriesList.find((s) => s.id === saved.seriesId);
    const ep = series?.episodes.find((e) => e.id === saved.episodeId);
    if (series && ep) {
      setAudioTrack({
        seriesId: series.id,
        seriesTitle: series.title,
        episode: ep,
        coverImage: series.coverImage,
        accent: series.accent,
      });
      setAudioTime(Math.max(0, Math.min(ep.durationSec, saved.currentTime || 0)));
      setAudioDuration(ep.durationSec);
    }
  }, [seriesList]);

  // Save Continue Listening progress (throttled to every 3s while playing, immediate on pause/track change)
  useEffect(() => {
    if (!audioTrack) return;
    const now = Date.now();
    if (isPlaying && now - lastAudioPersistRef.current < 3000) return;
    lastAudioPersistRef.current = now;
    try {
      const state: SavedAudioState = {
        seriesId: audioTrack.seriesId,
        episodeId: audioTrack.episode.id,
        currentTime: Math.floor(audioTime),
      };
      localStorage.setItem(STORAGE_KEYS.audio, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [audioTrack, audioTime, isPlaying]);

  // Load public collections from Firestore (with seed fallback)
  const loadPublicContent = useCallback(async (adminView: boolean) => {
    try {
      const sSnap = await getDoc(doc(db, 'site_settings', 'global'));
      if (sSnap.exists()) {
        const data = sSnap.data() as Partial<SiteSettings>;
        setSiteSettings((prev) => ({
          siteName: data.siteName || prev.siteName,
          tagline: data.tagline || prev.tagline,
          featuredArticleId: data.featuredArticleId || prev.featuredArticleId,
        }));
      }
    } catch {
      // fallback to defaults
    }

    try {
      const artQ = adminView
        ? query(collection(db, 'articles'), limit(100))
        : query(collection(db, 'articles'), where('status', '==', 'published'), limit(100));
      const snap = await getDocs(artQ);
      if (!snap.empty) {
        const loaded = snap.docs.map((d) => {
          const data = d.data() as Article;
          const seedMatch = SEED_ARTICLES.find((sa) => sa.id === d.id);
          return {
            ...data,
            id: d.id,
            image: data.image || seedMatch?.image,
            tags: data.tags || seedMatch?.tags || [],
          };
        });
        setArticles(loaded);
      }
    } catch {
      // keep seed articles
    }

    try {
      const poemQ = adminView
        ? query(collection(db, 'poems'), limit(100))
        : query(collection(db, 'poems'), where('status', '==', 'published'), limit(100));
      const snap = await getDocs(poemQ);
      if (!snap.empty) {
        setPoems(snap.docs.map((d) => ({ ...(d.data() as Poem), id: d.id })));
      }
    } catch {
      // keep seed poems
    }

    try {
      const pearlQ = adminView
        ? query(collection(db, 'pearls'), limit(100))
        : query(collection(db, 'pearls'), where('status', '==', 'published'), limit(100));
      const snap = await getDocs(pearlQ);
      if (!snap.empty) {
        setPearls(snap.docs.map((d) => ({ ...(d.data() as Pearl), id: d.id })));
      }
    } catch {
      // keep seed pearls
    }

    try {
      const snap = await getDocs(query(collection(db, 'authors'), limit(100)));
      if (!snap.empty) {
        setAuthors(snap.docs.map((d) => ({ ...(d.data() as Author), id: d.id })));
      }
    } catch {
      // keep seed authors
    }

    try {
      const snap = await getDocs(query(collection(db, 'series'), limit(60)));
      if (!snap.empty) {
        const loaded = snap.docs.map((d) => {
          const data = d.data() as Series;
          const seedMatch = SEED_SERIES.find((ss) => ss.id === d.id);
          return {
            ...data,
            id: d.id,
            coverImage: data.coverImage || seedMatch?.coverImage,
            episodes: data.episodes || [],
          };
        });
        setSeriesList(loaded);
      }
    } catch {
      // keep seed series
    }

    try {
      const cQ = adminView
        ? query(collection(db, 'comments'), limit(150))
        : query(collection(db, 'comments'), where('status', '==', 'approved'), limit(150));
      const snap = await getDocs(cQ);
      if (!snap.empty) {
        setComments(snap.docs.map((d) => ({ ...(d.data() as CommentItem), id: d.id })));
      }
    } catch {
      // keep seed comments
    }
  }, []);

  useEffect(() => {
    void testConnection();
    void loadPublicContent(false);
  }, [loadPublicContent]);

  // Auth listener + user subcollections sync
  const authSeqRef = useRef(0);
  const isFirebaseUser = useCallback(
    (uid?: string | null) => Boolean(uid && auth.currentUser && auth.currentUser.uid === uid),
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      const seq = ++authSeqRef.current;
      if (!fbUser) {
        setActiveSignInProvider(null);
        setAdminSessionUnlocked(false);
        try {
          const res = await fetch('/api/auth/session', { credentials: 'include' });
          if (seq !== authSeqRef.current || auth.currentUser) return;
          if (res.ok) {
            const data = (await res.json()) as {
              user?: { uid: string; email: string; displayName: string; role: 'reader' } | null;
            };
            if (seq !== authSeqRef.current || auth.currentUser) return;
            if (data.user) {
              setUser({
                uid: data.user.uid,
                displayName: data.user.displayName,
                email: data.user.email,
                role: 'reader',
                emailNotifications: true,
                newsletterSubscribed: false,
              });
              setActiveSignInProvider('email-otp');
              return;
            }
          }
        } catch {
          // ignore offline session check
        }
        if (seq !== authSeqRef.current || auth.currentUser) return;
        setUser(null);
        return;
      }
      let providerId: string | null = null;
      try {
        const tokenRes = await getIdTokenResult(fbUser);
        providerId = tokenRes.signInProvider || null;
      } catch {
        providerId = null;
      }
      if (seq !== authSeqRef.current) return;
      setActiveSignInProvider(providerId);
      const adminFlag = isStrictSuperAdmin(fbUser, providerId) && providerId === 'google.com';
      if (!adminFlag) {
        setAdminSessionUnlocked(false);
      }
      const safeDisplayName = (fbUser.displayName || 'পাঠক').trim().slice(0, 100) || 'পাঠক';
      const safeEmail = (fbUser.email || '').trim().slice(0, 200);
      const safePhotoURL = fbUser.photoURL ? fbUser.photoURL.slice(0, 500) : undefined;
      const baseProfile: UserProfile = {
        uid: fbUser.uid,
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: adminFlag ? 'admin' : 'reader',
        emailNotifications: true,
        newsletterSubscribed: false,
      };
      setUser(baseProfile);

      try {
        const userRef = doc(db, 'users', fbUser.uid);
        const snap = await getDoc(userRef);
        if (seq !== authSeqRef.current) return;
        if (snap.exists()) {
          const data = snap.data() as Partial<UserProfile>;
          setUser({
            ...baseProfile,
            displayName: (data.displayName || baseProfile.displayName).slice(0, 100),
            role: adminFlag ? 'admin' : data.role === 'author' ? 'author' : 'reader',
            emailNotifications: data.emailNotifications ?? true,
            newsletterSubscribed: data.newsletterSubscribed ?? false,
          });
        } else {
          await setDoc(userRef, {
            uid: fbUser.uid,
            displayName: baseProfile.displayName,
            email: baseProfile.email,
            photoURL: baseProfile.photoURL || '',
            role: 'reader',
            emailNotifications: true,
            newsletterSubscribed: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          });
        }

        const [bmSnap, colSnap, hSnap, nSnap, notifSnap] = await Promise.all([
          getDocs(query(collection(db, 'users', fbUser.uid, 'bookmarks'), limit(100))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'collections'), limit(40))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'history'), limit(50))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'notes'), limit(100))),
          getDocs(query(collection(db, 'users', fbUser.uid, 'notifications'), limit(50))),
        ]);

        if (!bmSnap.empty) {
          setBookmarks(bmSnap.docs.map((d) => ({ ...(d.data() as BookmarkItem), id: d.id })));
        }
        if (!colSnap.empty) {
          setCollections(colSnap.docs.map((d) => ({ ...(d.data() as BookmarkCollection), id: d.id })));
        }
        if (!hSnap.empty) {
          setHistory(hSnap.docs.map((d) => d.data() as ReadingHistoryItem));
        }
        if (!nSnap.empty) {
          setNotes(nSnap.docs.map((d) => ({ ...(d.data() as ReadingNote), id: d.id })));
        }
        if (!notifSnap.empty) {
          setNotifications(notifSnap.docs.map((d) => ({ ...(d.data() as InAppNotification), id: d.id })));
        }

        if (adminFlag) {
          void loadPublicContent(true);
          try {
            const [mSnap, logSnap] = await Promise.all([
              getDocs(query(collection(db, 'contact_messages'), limit(100))),
              getDocs(query(collection(db, 'admin_logs'), limit(60))),
            ]);
            if (!mSnap.empty) {
              setContactMessages(mSnap.docs.map((d) => ({ ...(d.data() as ContactMessage), id: d.id })));
            }
            if (!logSnap.empty) {
              const remoteLogs = logSnap.docs
                .map((d) => ({ ...(d.data() as CmsActivityLog), id: d.id }))
                .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
              setActivityLogs(remoteLogs.slice(0, 100));
            }
          } catch {
            // ignore
          }
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `users/${fbUser.uid}`);
      }
    });
    return () => unsub();
  }, [loadPublicContent]);

  // Real HTML5 audio sync when episode has audioUrl
  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    if (audioTrack && hasRealAudio) {
      el.playbackRate = playbackRate;
      el.volume = Math.max(0, Math.min(1, volume));
      if (isPlaying) {
        void el.play().catch(() => {
          setIsPlaying(false);
          showToast('অডিও ফাইলটি চালু করা যায়নি — URL যাচাই করুন');
        });
      } else {
        el.pause();
      }
    } else {
      el.pause();
    }
  }, [audioTrack, hasRealAudio, isPlaying, playbackRate, volume, showToast]);

  // Fallback ambient soundscape + clock when episode has NO real audioUrl (1 Hz ticks to avoid unnecessary re-renders)
  useEffect(() => {
    if (!audioTrack || hasRealAudio || !isPlaying) {
      ambientAudio.stop();
      return;
    }
    ambientAudio.start();
    const timer = window.setInterval(() => {
      setAudioTime((prev) => {
        const next = prev + playbackRate;
        if (next >= audioTrack.episode.durationSec) {
          setIsPlaying(false);
          if (sleepAtEnd) {
            setSleepAtEnd(false);
            showToast('পর্ব শেষে অডিও থামানো হয়েছে');
          }
          return audioTrack.episode.durationSec;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [audioTrack, hasRealAudio, isPlaying, playbackRate, sleepAtEnd, showToast]);

  useEffect(() => {
    ambientAudio.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    if (sleepTimerRef.current) {
      window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (sleepMinutes && isPlaying) {
      sleepTimerRef.current = window.setTimeout(() => {
        setIsPlaying(false);
        stopSpeaking();
        setNarrationActive(false);
        setSleepMinutes(null);
        showToast('স্লিপ টাইমার অনুযায়ী অডিও থামানো হয়েছে');
      }, sleepMinutes * 60 * 1000);
    }
    return () => {
      if (sleepTimerRef.current) window.clearTimeout(sleepTimerRef.current);
    };
  }, [sleepMinutes, isPlaying, showToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setReaderOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Auth handlers
  const handleGoogleSignIn = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('সফলভাবে সাইন ইন হয়েছে');
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      console.warn('Google sign-in error:', code || err);
      switch (code) {
        case 'auth/popup-closed-by-user':
        case 'auth/cancelled-popup-request':
          return { ok: false, error: 'Google sign-in popup was closed before completing.' };
        case 'auth/popup-blocked':
          return { ok: false, error: 'Popup blocked by browser. Please allow popups and try again.' };
        case 'auth/unauthorized-domain':
          return {
            ok: false,
            error:
              'This domain is not authorized for Google Sign-In yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.',
          };
        case 'auth/operation-not-allowed':
          return {
            ok: false,
            error: 'Google Sign-In is not enabled in Firebase Authentication yet.',
          };
        case 'auth/network-request-failed':
          return {
            ok: false,
            error: 'Network error during Google sign-in. Please check your connection and try again.',
          };
        case 'auth/web-storage-unsupported':
          return {
            ok: false,
            error: 'Browser storage/cookies are blocked. Please enable cookies for this site and try again.',
          };
        case 'auth/too-many-requests':
          return {
            ok: false,
            error: 'Too many sign-in attempts. Please wait a minute and try again.',
          };
        default:
          return {
            ok: false,
            error: code
              ? `Google sign-in failed (${code}). Please try again.`
              : 'Google sign-in could not be completed. Please try again.',
          };
      }
    }
  }, [showToast]);

  const handleEmailOtpSignedIn = useCallback((otpUser: UserProfile) => {
    authSeqRef.current += 1;
    setUser({ ...otpUser, role: 'reader' });
    setActiveSignInProvider('email-otp');
    setAdminSessionUnlocked(false);
    showToast(`সফলভাবে সাইন ইন হয়েছে (${otpUser.email})`);
  }, [showToast]);

  const handleSignIn = useCallback(() => {
    setSignInOpen(true);
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      if (isAdmin) {
        logCmsAction('Super Admin Logout', ADMIN_EMAIL, 'info');
      }
      setAdminSessionUnlocked(false);
      await Promise.allSettled([
        auth.currentUser ? signOut(auth) : Promise.resolve(),
        fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Requested-With': 'fetch' },
        }),
      ]);
      setUser(null);
      setActiveSignInProvider(null);
      showToast('সফলভাবে সাইন আউট হয়েছে');
      if (route.view === 'admin') navigate({ view: 'home' });
    } catch {
      showToast('সাইন আউট করা যায়নি');
    }
  }, [isAdmin, logCmsAction, showToast, route.view, navigate]);

  // Notifications handlers
  const handleMarkNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (user && isFirebaseUser(user.uid)) {
      try {
        await updateDoc(doc(db, 'users', user.uid, 'notifications', sanitizeId(id)), { read: true });
      } catch {
        // ignore
      }
    }
  }, [user, isFirebaseUser]);

  const handleMarkAllNotificationsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    if (user && isFirebaseUser(user.uid) && unreadIds.length > 0) {
      await Promise.allSettled(
        unreadIds.map((id) =>
          updateDoc(doc(db, 'users', user.uid, 'notifications', sanitizeId(id)), { read: true })
        )
      );
    }
  }, [notifications, user, isFirebaseUser]);

  // Bookmark handlers
  const isBookmarked = useCallback(
    (itemId: string) => bookmarks.some((b) => b.itemId === itemId),
    [bookmarks]
  );

  const toggleBookmark = useCallback(async (
    item: { itemId: string; itemType: BookmarkItemType; title: string; subtitle?: string },
    collectionId = 'read-later'
  ) => {
    const docId = sanitizeId(item.itemId);
    const exists = bookmarks.find((b) => b.itemId === item.itemId);
    if (exists) {
      setBookmarks((prev) => prev.filter((b) => b.itemId !== item.itemId));
      showToast('সংরক্ষিত তালিকা থেকে সরানো হয়েছে');
      if (user && isFirebaseUser(user.uid)) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', docId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/bookmarks`);
        }
      }
    } else {
      const bm: BookmarkItem = {
        id: docId,
        itemId: item.itemId,
        itemType: item.itemType,
        title: item.title,
        subtitle: item.subtitle,
        collectionId,
        createdAt: new Date().toISOString(),
      };
      setBookmarks((prev) => [bm, ...prev]);
      showToast('সংরক্ষিত তালিকায় যুক্ত হয়েছে');
      if (user && isFirebaseUser(user.uid)) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'bookmarks', bm.id), stripUndefined({ ...bm }));
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/bookmarks`);
        }
      }
    }
  }, [bookmarks, user, isFirebaseUser, showToast]);

  const handleToggleBookmarkVoid = useCallback(
    (item: { itemId: string; itemType: BookmarkItemType; title: string; subtitle?: string }) => {
      void toggleBookmark(item);
    },
    [toggleBookmark]
  );

  const handleRemoveBookmarkVoid = useCallback((id: string) => {
    setBookmarks((prev) => prev.filter((b) => b.itemId !== id));
    if (user && isFirebaseUser(user.uid)) {
      void deleteDoc(doc(db, 'users', user.uid, 'bookmarks', sanitizeId(id))).catch(() => {});
    }
  }, [user, isFirebaseUser]);

  // Audio handlers
  const playSeries = useCallback((series: Series, episodeIdx = 0) => {
    const ep = series.episodes[episodeIdx] || series.episodes[0];
    if (!ep) return;
    stopSpeaking();
    setNarrationActive(false);
    setAudioTrack({
      seriesId: series.id,
      seriesTitle: series.title,
      episode: ep,
      coverImage: series.coverImage,
      accent: series.accent,
    });
    lastAudioSecRef.current = 0;
    setAudioTime(0);
    setAudioDuration(ep.durationSec);
    if (audioRef.current) {
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(true);
    showToast(`চলছে: ${ep.title}`);
  }, [showToast]);

  const handleToggleNarration = useCallback(() => {
    if (!audioTrack) return;
    if (narrationActive) {
      stopSpeaking();
      setNarrationActive(false);
      return;
    }
    const text = audioTrack.episode.transcript || audioTrack.episode.summary || audioTrack.episode.title;
    const ok = speakBengali(text, () => setNarrationActive(false));
    if (ok) {
      setNarrationActive(true);
      showToast('বাংলায় পর্বের ট্রান্সক্রিপ্ট পড়ে শোনানো হচ্ছে');
    } else {
      showToast('এই ব্রাউজারে স্পিচ ন্যারেশন সমর্থিত নয়');
    }
  }, [audioTrack, narrationActive, showToast]);

  const handleAudioSeek = useCallback((sec: number) => {
    const clamped = Math.max(0, Math.min(effectiveDuration, sec));
    lastAudioSecRef.current = Math.floor(clamped);
    setAudioTime(clamped);
    if (hasRealAudio && audioRef.current) {
      audioRef.current.currentTime = clamped;
    }
  }, [effectiveDuration, hasRealAudio]);

  const currentAudioSeries = useMemo(
    () => (audioTrack ? seriesList.find((s) => s.id === audioTrack.seriesId) : undefined),
    [audioTrack, seriesList]
  );

  const stepEpisode = (dir: -1 | 1) => {
    if (!audioTrack || !currentAudioSeries) return;
    const idx = currentAudioSeries.episodes.findIndex((e) => e.id === audioTrack.episode.id);
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < currentAudioSeries.episodes.length) {
      playSeries(currentAudioSeries, nextIdx);
    }
  };

  // Seed Firestore (Admin one-click sync)
  const handleSeedFirestore = async () => {
    if (!isAdmin) {
      showToast('শুধুমাত্র অ্যাডমিন এই কাজটি করতে পারবেন');
      return;
    }
    try {
      await Promise.all([
        ...SEED_ARTICLES.map((a) => setDoc(doc(db, 'articles', sanitizeId(a.id)), toFirestoreArticle(a))),
        ...SEED_POEMS.map((p) => setDoc(doc(db, 'poems', sanitizeId(p.id)), toFirestorePoem(p))),
        ...SEED_PEARLS.map((p) => setDoc(doc(db, 'pearls', sanitizeId(p.id)), toFirestorePearl(p))),
        ...SEED_AUTHORS.map((au) => setDoc(doc(db, 'authors', sanitizeId(au.id)), toFirestoreAuthor(au))),
        ...SEED_SERIES.map((s) => setDoc(doc(db, 'series', sanitizeId(s.id)), toFirestoreSeries(s))),
        setDoc(doc(db, 'site_settings', 'global'), {
          siteName: siteSettings.siteName,
          tagline: siteSettings.tagline,
          featuredArticleId: siteSettings.featuredArticleId,
          updatedAt: new Date().toISOString(),
        }),
      ]);
      showToast('Firestore-এ সব প্রাথমিক ডেটা সফলভাবে সিঙ্ক হয়েছে!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed');
      showToast('ডেটা সিঙ্ক করতে সমস্যা হয়েছে — অ্যাডমিন অনুমতি যাচাই করুন');
    }
  };

  // Random Featured Hero on every page load/refresh (avoids immediate repeat via sessionStorage)
  const [randomHeroId, setRandomHeroId] = useState<string | null>(() => {
    try {
      const published = SEED_ARTICLES.filter((a) => a.status === 'published');
      if (published.length === 0) return null;
      const lastId = sessionStorage.getItem('opekkha_last_hero_article_id');
      const pool = published.length > 1 ? published.filter((a) => a.id !== lastId) : published;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      sessionStorage.setItem('opekkha_last_hero_article_id', picked.id);
      return picked.id;
    } catch {
      return SEED_ARTICLES[0]?.id || null;
    }
  });

  const handleShuffleFeatured = useCallback(() => {
    const published = articles.filter((a) => a.status === 'published');
    if (published.length === 0) return;
    const pool = published.length > 1 ? published.filter((a) => a.id !== randomHeroId) : published;
    const picked = pool[Math.floor(Math.random() * pool.length)];
    setRandomHeroId(picked.id);
    try {
      sessionStorage.setItem('opekkha_last_hero_article_id', picked.id);
    } catch {
      // ignore
    }
  }, [articles, randomHeroId]);

  const featuredArticle = useMemo(
    () =>
      (randomHeroId
        ? articles.find((a) => a.id === randomHeroId && a.status === 'published')
        : undefined) ||
      articles.find((a) => a.status === 'published') ||
      articles[0],
    [articles, randomHeroId]
  );

  const handleCycleFontSize = useCallback(() => {
    setReaderSettings((prev) => {
      const nextSize = prev.fontSize < 110 ? 115 : prev.fontSize < 125 ? 130 : 100;
      const label = nextSize === 100 ? 'স্বাভাবিক (Normal)' : nextSize === 115 ? 'বড় (Large)' : 'আরও বড় (Extra Large)';
      showToast(`ফন্ট সাইজ: ${label}`);
      return { ...prev, fontSize: nextSize };
    });
  }, [showToast]);

  const continueReading = useMemo(() => {
    for (const h of history) {
      if (h.itemType !== 'article') continue;
      if (h.progress <= 0 || h.progress >= 100) continue;
      const art = articles.find((a) => a.id === h.itemId && a.status === 'published');
      if (art) return { history: h, article: art };
    }
    return null;
  }, [history, articles]);

  const handleShare = useCallback(async (title: string, text: string) => {
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url: window.location.href });
        return;
      } catch {
        // fallback to copy
      }
    }
    const ok = await copyText(`${title}\n${text}`);
    showToast(ok ? 'শেয়ার করার জন্য কপি করা হয়েছে' : 'কপি করা যায়নি');
  }, [showToast]);

  const handleCopy = useCallback(async (text: string) => {
    const ok = await copyText(text);
    showToast(ok ? 'ক্লিপবোর্ডে কপি করা হয়েছে' : 'কপি করা যায়নি');
  }, [showToast]);

  const handleDownloadPearl = useCallback((pearl: Pearl) => {
    const idx = pearls.findIndex((p) => p.id === pearl.id);
    const palette = PEARL_PALETTES[Math.max(0, idx) % PEARL_PALETTES.length];
    downloadQuoteCardPng({
      filename: `opekkha-pearl-${sanitizeId(pearl.id)}.png`,
      category: pearl.category || 'ছড়ানো মুক্তা',
      quote: pearl.text,
      attribution: pearl.source,
      palette,
    });
    showToast('মুক্তা কার্ড PNG হিসেবে ডাউনলোড হচ্ছে');
  }, [pearls, showToast]);

  const handleNewsletterSubscribe = useCallback(async (email: string, frequency: 'weekly' | 'instant') => {
    const next: NewsletterState = { email, active: true, frequency, categories: newsletter.categories };
    setNewsletter(next);
    showToast('নিউজলেটারে সফলভাবে সাবস্ক্রাইব করা হয়েছে');
    if (user && isFirebaseUser(user.uid)) {
      try {
        await setDoc(doc(db, 'newsletter', user.uid), {
          email,
          userId: user.uid,
          active: true,
          frequency,
          updatedAt: new Date().toISOString(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `newsletter/${user.uid}`);
      }
    }
  }, [newsletter.categories, user, isFirebaseUser, showToast]);

  const handleNewsletterUnsubscribe = useCallback(async () => {
    setNewsletter((prev) => ({ ...prev, active: false }));
    showToast('নিউজলেটার সাবস্ক্রিপশন বাতিল করা হয়েছে');
    if (user && isFirebaseUser(user.uid)) {
      try {
        await updateDoc(doc(db, 'newsletter', user.uid), {
          active: false,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // ignore
      }
    }
  }, [user, isFirebaseUser, showToast]);

  const handleUpdateProgress = useCallback(
    (article: Article, pct: number) => {
      const clamped = Math.min(100, Math.max(0, Math.round(pct)));
      const todayKey = getLocalDateKey();
      const monthKey = getMonthKey();

      setHistory((prev) => {
        const filtered = prev.filter((h) => h.itemId !== article.id);
        const existingPct = prev.find((h) => h.itemId === article.id)?.progress || 0;
        const entry: ReadingHistoryItem = {
          itemId: article.id,
          itemType: 'article',
          title: article.title,
          category: article.category,
          progress: Math.max(clamped, existingPct),
          lastReadAt: 'আজ',
          readDate: todayKey,
        };
        if (user && isFirebaseUser(user.uid) && clamped >= 25 && clamped % 25 === 0) {
          void setDoc(doc(db, 'users', user.uid, 'history', sanitizeId(article.id)), entry).catch(() => {});
        }
        return [entry, ...filtered].slice(0, 30);
      });

      if (clamped >= 20) {
        setReadingGoal((prev) => {
          const hasDate = prev.activeDates.includes(todayKey);
          const nextDates = hasDate ? prev.activeDates : [...prev.activeDates, todayKey].slice(-180);
          const prevMonthList = prev.completedByMonth[monthKey] || [];
          const shouldMarkDone = clamped >= 60 && !prevMonthList.includes(article.id);
          if (hasDate && !shouldMarkDone) return prev;
          const nextBest = Math.max(prev.bestStreak, computeReadingStreak(nextDates).best);
          return {
            ...prev,
            activeDates: nextDates,
            completedByMonth: shouldMarkDone
              ? { ...prev.completedByMonth, [monthKey]: [...prevMonthList, article.id] }
              : prev.completedByMonth,
            bestStreak: nextBest,
          };
        });
      }
    },
    [user, isFirebaseUser]
  );

  const handleCheckInToday = useCallback(() => {
    const todayKey = getLocalDateKey();
    setReadingGoal((prev) => {
      if (prev.activeDates.includes(todayKey)) return prev;
      const nextDates = [...prev.activeDates, todayKey].slice(-180);
      const nextBest = Math.max(prev.bestStreak, computeReadingStreak(nextDates).best);
      return { ...prev, activeDates: nextDates, bestStreak: nextBest };
    });
    showToast('আজকের পাঠ স্ট্রিকে যুক্ত হয়েছে!');
  }, [showToast]);

  const handleUpdateMonthlyTarget = useCallback((target: number) => {
    const clamped = Math.max(1, Math.min(100, Math.round(target)));
    setReadingGoal((prev) => ({ ...prev, monthlyTarget: clamped }));
    showToast('মাসিক পাঠ লক্ষ্য হালনাগাদ হয়েছে');
  }, [showToast]);

  // Derive dark mode status from active theme (respecting autoMatchDevice)
  const isDarkMode = useMemo(() => {
    if (readerSettings.autoMatchDevice && typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return DARK_THEMES.has(readerSettings.theme);
  }, [readerSettings.theme, readerSettings.autoMatchDevice]);

  const handleToggleDarkMode = useCallback(() => {
    setReaderSettings((prev) => ({
      ...prev,
      autoMatchDevice: false,
      theme: DARK_THEMES.has(prev.theme) ? 'mint' : 'forest',
    }));
  }, []);

  // Merge real-time incremental local views with base article view counts
  const displayArticles = useMemo(
    () =>
      articles.map((a) => ({
        ...a,
        views: Math.max(0, Number(a.views) || 0) + Math.max(0, articleViews[a.id] || 0),
      })),
    [articles, articleViews]
  );

  // Memoized slices so audio ticks / toasts / modal toggles don't pass new array references to memoized views
  const publishedArticles = useMemo(
    () => displayArticles.filter((a) => a.status === 'published'),
    [displayArticles]
  );
  const historyArticles = useMemo(
    () => publishedArticles.filter((a) => a.section === 'history' || a.category === 'ইতিহাস'),
    [publishedArticles]
  );
  const featuredDisplayArticle = useMemo(
    () => displayArticles.find((a) => a.id === featuredArticle?.id) || featuredArticle,
    [displayArticles, featuredArticle]
  );
  const myComments = useMemo(
    () => (user ? comments.filter((c) => c.authorUid === user.uid) : []),
    [comments, user]
  );

  // Stable UI callbacks for React.memo children
  const handleOpenSearch = useCallback(() => setSearchOpen(true), []);
  const handleCloseSearch = useCallback(() => setSearchOpen(false), []);
  const handleOpenReader = useCallback(() => setReaderOpen(true), []);
  const handleCloseReader = useCallback(() => setReaderOpen(false), []);
  const handleCloseSignIn = useCallback(() => setSignInOpen(false), []);
  const handleTogglePlay = useCallback(() => setIsPlaying((p) => !p), []);
  const handleLogoOrHomeClick = useCallback(() => {
    handleShuffleFeatured();
    navigate({ view: 'home' });
  }, [handleShuffleFeatured, navigate]);
  const handleDownloadPoster = useCallback((p: WallImage) => {
    downloadWallPosterPng(p);
    showToast('পোস্টার PNG হিসেবে ডাউনলোড হচ্ছে');
  }, [showToast]);
  const handleDownloadArticlesRSS = useCallback(() => {
    downloadXmlFeed(
      'opekkha-articles.xml',
      generateArticlesRSS(articles, siteSettings.siteName, window.location.origin)
    );
    showToast('Articles RSS ডাউনলোড হচ্ছে');
  }, [articles, siteSettings.siteName, showToast]);
  const handleDownloadAudioRSS = useCallback(() => {
    downloadXmlFeed(
      'opekkha-audio.xml',
      generateAudioRSS(seriesList, siteSettings.siteName, window.location.origin)
    );
    showToast('Audio RSS ডাউনলোড হচ্ছে');
  }, [seriesList, siteSettings.siteName, showToast]);
  const handleReaderChange = useCallback(
    (patch: Partial<ReaderSettings>) => setReaderSettings((prev) => ({ ...prev, ...patch })),
    []
  );
  const handleResetReader = useCallback(() => {
    setReaderSettings(DEFAULT_READER_SETTINGS);
    showToast('রিডার সেটিংস ডিফল্টে ফিরিয়ে আনা হয়েছে');
  }, [showToast]);
  const handleCloseAudio = useCallback(() => {
    setIsPlaying(false);
    stopSpeaking();
    setNarrationActive(false);
    ambientAudio.stop();
    setSleepAtEnd(false);
    setAudioTrack(null);
    lastAudioSecRef.current = -1;
    try {
      localStorage.removeItem(STORAGE_KEYS.audio);
    } catch {
      // ignore
    }
  }, []);
  const handleToggleSleepAtEnd = useCallback(() => {
    setSleepAtEnd((v) => {
      const next = !v;
      if (next) setSleepMinutes(null);
      return next;
    });
  }, []);

  // Increment real-time article view count once per article visit
  const activeRouteArticleId = route.view === 'article' ? route.articleId : null;
  useEffect(() => {
    if (!activeRouteArticleId) {
      lastCountedArticleRef.current = null;
      return;
    }
    if (lastCountedArticleRef.current === activeRouteArticleId) return;
    lastCountedArticleRef.current = activeRouteArticleId;
    setArticleViews((prev) => {
      const next = { ...prev, [activeRouteArticleId]: (prev[activeRouteArticleId] || 0) + 1 };
      try {
        localStorage.setItem(STORAGE_KEYS.articleViews, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, [activeRouteArticleId]);

  // Active article (with offline cache fallback and live views)
  const activeArticle = useMemo(
    () =>
      route.view === 'article'
        ? displayArticles.find((a) => a.id === route.articleId) ||
          getOfflineArticle(route.articleId) ||
          featuredDisplayArticle
        : null,
    [route, displayArticles, featuredDisplayArticle]
  );

  const hideChrome = zenFocusActive && route.view === 'article';

  // Dynamic browser tab title: "অপেক্ষা" on home, "[Page Name] • অপেক্ষা" elsewhere
  useEffect(() => {
    const brand = (siteSettings.siteName || 'অপেক্ষা').trim();
    if (route.view === 'home') {
      document.title = brand;
      return;
    }

    let pageName = '';
    switch (route.view) {
      case 'media':
        pageName = 'মিডিয়া';
        break;
      case 'history':
        pageName = 'ইতিহাস';
        break;
      case 'series':
        pageName = 'সিরিজ';
        break;
      case 'series-detail': {
        const s = seriesList.find((x) => x.id === route.seriesId);
        pageName = s?.title || 'সিরিজ';
        break;
      }
      case 'poems':
        pageName = 'কবিতা';
        break;
      case 'lists':
        pageName = 'তালিকাসমূহ';
        break;
      case 'wall':
        pageName = 'দেওয়াল চিত্র';
        break;
      case 'pearls':
        pageName = 'ছড়ানো মুক্তা';
        break;
      case 'ramadan':
        pageName = 'রামাদান';
        break;
      case 'parenting':
        pageName = 'প্যারেন্টিং';
        break;
      case 'writers':
        pageName = 'লেখক তালিকা';
        break;
      case 'writer': {
        const au = authors.find((a) => a.id === route.authorId);
        pageName = au?.name || 'লেখক';
        break;
      }
      case 'category':
        pageName = route.category || 'বিভাগ';
        break;
      case 'article':
        pageName = activeArticle?.title || 'প্রবন্ধ';
        break;
      case 'profile':
        pageName = 'প্রোফাইল';
        break;
      case 'contact':
        pageName = 'যোগাযোগ';
        break;
      case 'about':
        pageName = 'আমাদের সম্পর্কে';
        break;
      case 'terms':
        pageName = 'শর্তাবলী';
        break;
      case 'privacy':
        pageName = 'গোপনীয়তা নীতি';
        break;
      case 'admin':
        pageName = 'অ্যাডমিন ড্যাশবোর্ড';
        break;
      default:
        pageName = '';
    }

    document.title = pageName ? `${pageName} • ${brand}` : brand;
  }, [route, activeArticle?.title, seriesList, authors, siteSettings.siteName]);

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg)', color: 'var(--text)' }}>
      {/* Hidden real HTML5 Audio Element for custom episode audioUrl */}
      <audio
        ref={audioRef}
        src={audioTrack?.episode.audioUrl || undefined}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setAudioDuration(d);
          if (audioTime > 0 && audioTime < d) e.currentTarget.currentTime = audioTime;
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime;
          const wholeSec = Math.floor(t);
          if (wholeSec !== lastAudioSecRef.current) {
            lastAudioSecRef.current = wholeSec;
            setAudioTime(t);
          }
        }}
        onEnded={() => {
          setIsPlaying(false);
          if (sleepAtEnd) {
            setSleepAtEnd(false);
            showToast('পর্ব শেষে অডিও থামানো হয়েছে');
            return;
          }
          if (currentAudioSeries && audioTrack) {
            const idx = currentAudioSeries.episodes.findIndex((ep) => ep.id === audioTrack.episode.id);
            if (idx >= 0 && idx + 1 < currentAudioSeries.episodes.length) {
              playSeries(currentAudioSeries, idx + 1);
            }
          }
        }}
      />

      {!hideChrome && (
        <Header
          siteName={siteSettings.siteName}
          route={route}
          categories={categories}
          user={user}
          isAdmin={isAdmin}
          notifications={notifications}
          onMarkNotificationRead={handleMarkNotificationRead}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onNavigate={navigate}
          onLogoOrHomeClick={handleLogoOrHomeClick}
          onOpenSearch={handleOpenSearch}
          onOpenReaderSettings={handleOpenReader}
          onSignIn={handleSignIn}
          onSignOut={handleSignOut}
          isDarkMode={isDarkMode}
          onToggleDarkMode={handleToggleDarkMode}
        />
      )}

      <main className="flex-1">
        {route.view === 'home' && (
          <HomeView
            featuredArticle={featuredDisplayArticle}
            articles={displayArticles}
            historyArticles={historyArticles}
            seriesList={seriesList}
            poems={poems}
            pearls={pearls}
            wallImages={wallImages}
            authors={authors}
            isBookmarked={isBookmarked}
            onToggleBookmark={handleToggleBookmarkVoid}
            onNavigate={navigate}
            onPlaySeries={playSeries}
            onDownloadPoster={handleDownloadPoster}
            onDownloadPearl={handleDownloadPearl}
            onShareText={handleShare}
            onCopyText={handleCopy}
            newsletter={newsletter}
            onSubscribeNewsletter={handleNewsletterSubscribe}
            onUnsubscribeNewsletter={handleNewsletterUnsubscribe}
            onShuffleFeatured={handleShuffleFeatured}
            continueReading={continueReading}
          />
        )}

        {route.view === 'article' && activeArticle && (
          <ArticleView
            article={activeArticle}
            allArticles={publishedArticles}
            comments={comments}
            collections={collections}
            notes={notes}
            user={user}
            saved={isBookmarked(activeArticle.id)}
            onToggleBookmark={(colId) =>
              void toggleBookmark(
                {
                  itemId: activeArticle.id,
                  itemType: 'article',
                  title: activeArticle.title,
                  subtitle: activeArticle.category,
                },
                colId
              )
            }
            onOpenReaderSettings={handleOpenReader}
            onNavigate={navigate}
            fontSizePct={readerSettings.fontSize}
            onCycleFontSize={handleCycleFontSize}
            onUpdateProgress={(pct) => handleUpdateProgress(activeArticle, pct)}
            onAddComment={async (body, parentId) => {
              if (!user) return;
              const id = `c-${Date.now()}`;
              const item: CommentItem = {
                id,
                articleId: activeArticle.id,
                articleTitle: activeArticle.title,
                parentId,
                authorUid: user.uid,
                authorName: user.displayName,
                body,
                likesCount: 0,
                status: 'approved',
                createdAt: 'এইমাত্র',
              };
              setComments((prev) => [item, ...prev]);
              showToast('আপনার মন্তব্য প্রকাশ করা হয়েছে');
              if (isFirebaseUser(user.uid)) {
                try {
                  await setDoc(doc(db, 'comments', id), stripUndefined({ ...item }));
                  if (parentId) {
                    const parent = comments.find((c) => c.id === parentId);
                    if (parent && parent.authorUid && parent.authorUid !== user.uid && !parent.authorUid.startsWith('otp_')) {
                      const notifId = `notif-${Date.now()}`;
                      const notif: InAppNotification = {
                        id: notifId,
                        title: `${user.displayName} আপনার মন্তব্যে উত্তর দিয়েছেন`,
                        message: body.slice(0, 120),
                        articleId: activeArticle.id,
                        read: false,
                        createdAt: 'এইমাত্র',
                      };
                      await setDoc(doc(db, 'users', parent.authorUid, 'notifications', notifId), notif);
                    }
                  }
                } catch {
                  // kept in local state
                }
              }
            }}
            onEditComment={async (cid, body) => {
              const updatedAt = 'সম্পাদিত';
              setComments((prev) =>
                prev.map((c) => (c.id === cid ? { ...c, body, updatedAt } : c))
              );
              showToast('মন্তব্যটি হালনাগাদ করা হয়েছে');
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await updateDoc(doc(db, 'comments', sanitizeId(cid)), {
                    body: body.slice(0, 2000),
                    updatedAt: new Date().toISOString(),
                  });
                } catch {
                  // ignore
                }
              }
            }}
            onLikeComment={async (cid) => {
              const target = comments.find((c) => c.id === cid);
              setComments((prev) =>
                prev.map((c) => (c.id === cid ? { ...c, likesCount: c.likesCount + 1 } : c))
              );
              if (user && isFirebaseUser(user.uid) && target) {
                try {
                  await updateDoc(doc(db, 'comments', sanitizeId(cid)), {
                    likesCount: target.likesCount + 1,
                  });
                } catch {
                  // ignore
                }
              }
            }}
            onDeleteComment={async (cid) => {
              setComments((prev) => prev.filter((c) => c.id !== cid && c.parentId !== cid));
              showToast('মন্তব্য মুছে ফেলা হয়েছে');
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await deleteDoc(doc(db, 'comments', sanitizeId(cid)));
                } catch {
                  // ignore
                }
              }
            }}
            onFlagComment={async (cid) => {
              setComments((prev) => prev.map((c) => (c.id === cid ? { ...c, status: 'flagged' } : c)));
              showToast('মন্তব্যটি পর্যালোচনার জন্য রিপোর্ট করা হয়েছে');
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await updateDoc(doc(db, 'comments', sanitizeId(cid)), { status: 'flagged' });
                } catch {
                  // ignore
                }
              }
            }}
            onAddNote={async (quote, note) => {
              const id = `n-${Date.now()}`;
              const item: ReadingNote = {
                id,
                articleId: activeArticle.id,
                articleTitle: activeArticle.title,
                quote,
                note,
                createdAt: 'আজ',
              };
              setNotes((prev) => [item, ...prev]);
              showToast('ব্যক্তিগত নোট সংরক্ষিত হয়েছে');
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await setDoc(doc(db, 'users', user.uid, 'notes', id), stripUndefined({ ...item }));
                } catch {
                  // ignore
                }
              }
            }}
            onDeleteNote={async (nid) => {
              setNotes((prev) => prev.filter((n) => n.id !== nid));
              showToast('নোট মুছে ফেলা হয়েছে');
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await deleteDoc(doc(db, 'users', user.uid, 'notes', sanitizeId(nid)));
                } catch {
                  // ignore
                }
              }
            }}
            onCopyLink={() => handleCopy(`${activeArticle.title} — ${window.location.href}`)}
            onShare={() => handleShare(activeArticle.title, activeArticle.subtitle)}
            onExportPdf={() => {
              const ok = exportArticleToPdf(activeArticle, siteSettings.siteName);
              showToast(ok ? 'PDF প্রিভিউ খোলা হয়েছে — Save as PDF নির্বাচন করুন' : 'PDF তৈরি করা যায়নি');
            }}
            onExportEpub={async (contentEl) => {
              const res = await exportArticleToEpub(activeArticle, siteSettings.siteName, contentEl);
              if (res.ok) {
                showToast(`EPUB ডাউনলোড হয়েছে: ${res.filename}`);
              } else {
                showToast(`EPUB তৈরি করা যায়নি: ${res.error || 'অজানা ত্রুটি'}`);
              }
            }}
            onSignIn={handleSignIn}
            onFocusModeChange={setZenFocusActive}
            onNotify={showToast}
          />
        )}

        {[
          'media',
          'series',
          'series-detail',
          'history',
          'parenting',
          'ramadan',
          'category',
          'poems',
          'pearls',
          'wall',
          'writers',
          'writer',
          'lists',
          'contact',
          'about',
          'terms',
          'privacy',
        ].includes(route.view) && (
          <ArchivesView
            route={route}
            articles={displayArticles}
            poems={poems}
            pearls={pearls}
            wallImages={wallImages}
            seriesList={seriesList}
            authors={authors}
            categories={categories}
            siteName={siteSettings.siteName}
            isBookmarked={isBookmarked}
            onToggleBookmark={handleToggleBookmarkVoid}
            onNavigate={navigate}
            onPlaySeries={playSeries}
            onDownloadPoster={handleDownloadPoster}
            onDownloadPearl={handleDownloadPearl}
            onExportPoemPdf={(poem) => {
              const ok = exportPoemToPdf(poem, siteSettings.siteName);
              showToast(ok ? 'কবিতার PDF প্রিভিউ খোলা হয়েছে — Save as PDF নির্বাচন করুন' : 'PDF তৈরি করা যায়নি');
            }}
            onShareText={handleShare}
            onCopyText={handleCopy}
            onSubmitContact={async (payload) => {
              const id = `msg-${Date.now()}`;
              const msg: ContactMessage = {
                id,
                ...payload,
                createdAt: 'আজ',
              };
              setContactMessages((prev) => [msg, ...prev]);
              showToast('আপনার বার্তা সফলভাবে পাঠানো হয়েছে');
              try {
                await setDoc(doc(db, 'contact_messages', id), {
                  ...payload,
                  createdAt: new Date().toISOString(),
                });
              } catch {
                // saved locally in state
              }
            }}
            onExportSeriesEpub={async (series) => {
              const res = await exportSeriesToEpub(series, siteSettings.siteName);
              if (res.ok) {
                showToast(`EPUB ডাউনলোড হয়েছে: ${res.filename}`);
              } else {
                showToast(`EPUB তৈরি করা যায়নি: ${res.error || 'অজানা ত্রুটি'}`);
              }
            }}
            audioTrack={audioTrack}
            isPlaying={isPlaying}
            audioTime={audioTime}
            audioDuration={effectiveDuration}
            playbackRate={playbackRate}
            sleepMinutes={sleepMinutes}
            sleepAtEnd={sleepAtEnd}
            onToggleAudioPlay={handleTogglePlay}
            onAudioSeek={handleAudioSeek}
            onAudioSkip={(delta) => handleAudioSeek(audioTime + delta)}
            onRateChange={setPlaybackRate}
            onSleepChange={setSleepMinutes}
            onToggleSleepAtEnd={handleToggleSleepAtEnd}
          />
        )}

        {route.view === 'profile' && (
          <ProfileView
            initialTab={route.tab}
            user={user}
            bookmarks={bookmarks}
            collections={collections}
            history={history}
            notes={notes}
            myComments={myComments}
            newsletter={newsletter}
            readingGoal={readingGoal}
            onUpdateMonthlyTarget={handleUpdateMonthlyTarget}
            onCheckInToday={handleCheckInToday}
            onExportReportPdf={(stats) => {
              const ok = exportReadingReportToPdf({
                siteName: siteSettings.siteName,
                user,
                goal: readingGoal,
                monthlyCompleted: stats.monthlyCompleted,
                currentStreak: stats.currentStreak,
                bestStreak: stats.bestStreak,
                history,
                bookmarks,
                notes,
              });
              showToast(ok ? 'পাঠকের রিপোর্ট PDF প্রস্তুত হচ্ছে — Save as PDF নির্বাচন করুন' : 'PDF তৈরি করা যায়নি');
            }}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onUpdateProfile={async (patch) => {
              if (!user) return;
              const safePatch = {
                ...patch,
                displayName: patch.displayName.trim().slice(0, 100) || user.displayName,
              };
              setUser({ ...user, ...safePatch });
              showToast('প্রোফাইল হালনাগাদ হয়েছে');
              if (isFirebaseUser(user.uid)) {
                try {
                  await updateDoc(doc(db, 'users', user.uid), {
                    ...safePatch,
                    updatedAt: new Date().toISOString(),
                  });
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
                }
              }
            }}
            onCreateCollection={async (name) => {
              const colId = sanitizeId(name);
              const col: BookmarkCollection = { id: colId, name, createdAt: 'আজ' };
              setCollections((prev) => [...prev, col]);
              showToast(`“${name}” তালিকা তৈরি হয়েছে`);
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await setDoc(doc(db, 'users', user.uid, 'collections', colId), col);
                } catch {
                  // ignore
                }
              }
            }}
            onRemoveBookmark={async (id) => {
              setBookmarks((prev) => prev.filter((b) => b.itemId !== id));
              showToast('তালিকা থেকে সরানো হয়েছে');
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await deleteDoc(doc(db, 'users', user.uid, 'bookmarks', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onDeleteNote={async (id) => {
              setNotes((prev) => prev.filter((n) => n.id !== id));
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await deleteDoc(doc(db, 'users', user.uid, 'notes', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onDeleteComment={async (id) => {
              setComments((prev) => prev.filter((c) => c.id !== id));
              if (user && isFirebaseUser(user.uid)) {
                try {
                  await deleteDoc(doc(db, 'comments', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onNavigate={navigate}
          />
        )}

        {route.view === 'admin' && (!isAdmin || !adminSessionUnlocked) && (
          <AdminSecurityGate
            user={user}
            isAdmin={isAdmin}
            emailVerified={emailVerified}
            onUnlocked={() => {
              setAdminSessionUnlocked(true);
              setSuspiciousAttempts(loadAdminSecurityState().suspiciousAttempts);
            }}
            onBackHome={() => navigate({ view: 'home' })}
            onLogSecurityEvent={(action, target, severity) => {
              setSuspiciousAttempts(loadAdminSecurityState().suspiciousAttempts);
              logCmsAction(action, target, severity || 'security');
            }}
            onNotify={showToast}
          />
        )}

        {route.view === 'admin' && isAdmin && adminSessionUnlocked && (
          <AdminDashboard
            articles={displayArticles}
            poems={poems}
            pearls={pearls}
            authors={authors}
            seriesList={seriesList}
            categories={categories}
            tags={tags}
            mediaAssets={mediaAssets}
            activityLogs={activityLogs}
            comments={comments}
            contactMessages={contactMessages}
            siteSettings={siteSettings}
            cmsSettings={cmsSettings}
            isAdmin={isAdmin}
            editorName={user?.displayName || 'অ্যাডমিন'}
            sessionTimeoutMinutes={sessionTimeoutMinutes}
            suspiciousAttempts={suspiciousAttempts}
            onChangeSessionTimeout={(minutes) => {
              setSessionTimeoutMinutes(minutes);
              const cur = loadAdminSecurityState();
              saveAdminSecurityState({ ...cur, sessionTimeoutMinutes: minutes });
              logCmsAction('Update Session Timeout', `${minutes} মিনিট`, 'info');
              showToast(`সেশন অটো-লক ${minutes} মিনিট নির্ধারিত হয়েছে`);
            }}
            onLockSession={() => {
              setAdminSessionUnlocked(false);
              logCmsAction('Manual Session Lock', ADMIN_EMAIL, 'info');
              showToast('অ্যাডমিন সেশন লক করা হয়েছে');
            }}
            onSignOut={() => void handleSignOut()}
            onResetAdminPin={() => {
              resetAdminPinHash();
              setAdminSessionUnlocked(false);
              logCmsAction('2FA PIN Reset', ADMIN_EMAIL, 'warning');
              showToast('নতুন 2FA Security PIN সেট করার জন্য সেশন লক করা হয়েছে');
            }}
            onClearSuspiciousAttempts={() => {
              const cur = loadAdminSecurityState();
              saveAdminSecurityState({ ...cur, suspiciousAttempts: 0, failedAttempts: 0, lockoutUntil: undefined });
              setSuspiciousAttempts(0);
              logCmsAction('Clear Failed Attempt Counter', ADMIN_EMAIL, 'info');
              showToast('সন্দেহজনক চেষ্টার হিসাব রিসেট হয়েছে');
            }}
            onSeedFirestore={() => {
              logCmsAction('Firestore Seed', 'প্রাথমিক ডেটা');
              void handleSeedFirestore();
            }}
            onSaveArticle={async (art, asDup) => {
              setArticles((prev) => {
                const exists = prev.some((x) => x.id === art.id);
                return exists ? prev.map((x) => (x.id === art.id ? art : x)) : [art, ...prev];
              });
              // Auto-register any new tags
              if (art.tags.length > 0) {
                setTags((prev) => {
                  const existing = new Set(prev.map((t) => t.name));
                  const added = art.tags
                    .filter((name) => !existing.has(name))
                    .map((name) => ({ id: sanitizeId(name), name, slug: sanitizeId(name) }));
                  return added.length > 0 ? [...prev, ...added] : prev;
                });
              }
              logCmsAction(asDup ? 'Duplicate Content' : 'Save Content', art.title);
              showToast(asDup ? 'লেখার কপি (Draft) তৈরি হয়েছে' : 'কনটেন্টটি সংরক্ষিত হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'articles', sanitizeId(art.id)), toFirestoreArticle(art));
                } catch (err) {
                  handleFirestoreError(err, OperationType.WRITE, `articles/${art.id}`);
                }
              }
            }}
            onBulkUpdateArticles={(ids, patch, addTag) => {
              const idSet = new Set(ids);
              setArticles((prev) =>
                prev.map((a) => {
                  if (!idSet.has(a.id)) return a;
                  const nextTags = addTag && !a.tags.includes(addTag) ? [...a.tags, addTag] : a.tags;
                  const updated: Article = { ...a, ...patch, tags: nextTags, updatedAt: new Date().toISOString() };
                  if (isAdmin) {
                    void setDoc(doc(db, 'articles', sanitizeId(updated.id)), toFirestoreArticle(updated)).catch(() => {});
                  }
                  return updated;
                })
              );
              if (addTag) {
                setTags((prev) =>
                  prev.some((t) => t.name === addTag)
                    ? prev
                    : [...prev, { id: sanitizeId(addTag), name: addTag, slug: sanitizeId(addTag) }]
                );
              }
              logCmsAction('Bulk Update', `${ids.length}টি লেখা`);
              showToast(`${ids.length}টি লেখা হালনাগাদ হয়েছে`);
            }}
            onDeleteArticle={async (id, permanent = false) => {
              const target = articles.find((a) => a.id === id);
              if (!permanent) {
                setArticles((prev) =>
                  prev.map((a) =>
                    a.id === id ? { ...a, status: 'trash', deletedAt: new Date().toISOString() } : a
                  )
                );
                logCmsAction('Move to Trash', target?.title || id);
                showToast('লেখাটি Trash-এ পাঠানো হয়েছে (Restore করা যাবে)');
                if (isAdmin && target) {
                  void setDoc(
                    doc(db, 'articles', sanitizeId(id)),
                    toFirestoreArticle({ ...target, status: 'trash', deletedAt: new Date().toISOString() })
                  ).catch(() => {});
                }
                return;
              }
              setArticles((prev) => prev.filter((a) => a.id !== id));
              logCmsAction('Permanent Delete', target?.title || id);
              showToast('লেখাটি স্থায়ীভাবে মুছে ফেলা হয়েছে');
              if (isAdmin) {
                try {
                  await deleteDoc(doc(db, 'articles', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onImportArticles={(imported) => {
              setArticles((prev) => [...imported, ...prev]);
              logCmsAction('Bulk Import', `${imported.length}টি লেখা`);
              showToast(`${imported.length}টি লেখা সফলভাবে ইমপোর্ট হয়েছে`);
              if (isAdmin) {
                imported.slice(0, 40).forEach((art) => {
                  void setDoc(doc(db, 'articles', sanitizeId(art.id)), toFirestoreArticle(art)).catch(() => {});
                });
              }
            }}
            onSetFeatured={async (id) => {
              const next = { ...siteSettings, featuredArticleId: id };
              setSiteSettings(next);
              logCmsAction('Set Featured', id);
              showToast('নির্বাচিত লেখা (Featured) আপডেট হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'site_settings', 'global'), {
                    ...next,
                    updatedAt: new Date().toISOString(),
                  });
                } catch {
                  // ignore
                }
              }
            }}
            onSavePoem={async (p) => {
              setPoems((prev) => {
                const exists = prev.some((x) => x.id === p.id);
                return exists ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...prev];
              });
              logCmsAction('Save Poem', p.title);
              showToast('কবিতা সংরক্ষিত হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'poems', sanitizeId(p.id)), toFirestorePoem(p));
                } catch {
                  // ignore
                }
              }
            }}
            onDeletePoem={async (id) => {
              setPoems((prev) => prev.filter((p) => p.id !== id));
              logCmsAction('Delete Poem', id);
              if (isAdmin) {
                try {
                  await deleteDoc(doc(db, 'poems', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onSavePearl={async (p) => {
              setPearls((prev) => {
                const exists = prev.some((x) => x.id === p.id);
                return exists ? prev.map((x) => (x.id === p.id ? p : x)) : [p, ...prev];
              });
              logCmsAction('Save Pearl', p.source);
              showToast('ছড়ানো মুক্তা সংরক্ষিত হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'pearls', sanitizeId(p.id)), toFirestorePearl(p));
                } catch {
                  // ignore
                }
              }
            }}
            onDeletePearl={async (id) => {
              setPearls((prev) => prev.filter((p) => p.id !== id));
              logCmsAction('Delete Pearl', id);
              if (isAdmin) {
                try {
                  await deleteDoc(doc(db, 'pearls', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onSaveAuthor={async (au) => {
              setAuthors((prev) => {
                const exists = prev.some((x) => x.id === au.id);
                return exists ? prev.map((x) => (x.id === au.id ? au : x)) : [...prev, au];
              });
              logCmsAction('Save Author', au.name);
              showToast('লেখকের তথ্য সংরক্ষিত হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'authors', sanitizeId(au.id)), toFirestoreAuthor(au));
                } catch (err) {
                  handleFirestoreError(err, OperationType.WRITE, `authors/${au.id}`);
                }
              }
            }}
            onDeleteAuthor={async (id) => {
              setAuthors((prev) => prev.filter((a) => a.id !== id));
              logCmsAction('Delete Author', id);
              showToast('লেখক তালিকা থেকে মুছে ফেলা হয়েছে');
              if (isAdmin) {
                try {
                  await deleteDoc(doc(db, 'authors', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onUpdateAuthorRole={(authorId, role: CmsRole) => {
              const safeRole: CmsRole =
                role === 'editor' || role === 'contributor' ? role : 'author';
              setAuthors((prev) =>
                prev.map((a) => (a.id === authorId ? { ...a, cmsRole: safeRole } : a))
              );
              const target = authors.find((a) => a.id === authorId);
              if (isAdmin && target) {
                void setDoc(
                  doc(db, 'authors', sanitizeId(authorId)),
                  toFirestoreAuthor({ ...target, cmsRole: safeRole })
                ).catch(() => {});
              }
              logCmsAction('Update Role', `${authorId} → ${safeRole}`, 'warning');
              showToast('সম্পাদকীয় রোল হালনাগাদ হয়েছে (Admin রোল নয়)');
            }}
            onSaveSeries={async (s) => {
              setSeriesList((prev) => {
                const exists = prev.some((x) => x.id === s.id);
                return exists ? prev.map((x) => (x.id === s.id ? s : x)) : [...prev, s];
              });
              logCmsAction('Save Series', s.title);
              showToast('সিরিজ ও পর্ব সংরক্ষিত হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'series', sanitizeId(s.id)), toFirestoreSeries(s));
                } catch (err) {
                  handleFirestoreError(err, OperationType.WRITE, `series/${s.id}`);
                }
              }
            }}
            onDeleteSeries={async (id) => {
              setSeriesList((prev) => prev.filter((s) => s.id !== id));
              logCmsAction('Delete Series', id);
              showToast('সিরিজ মুছে ফেলা হয়েছে');
              if (isAdmin) {
                try {
                  await deleteDoc(doc(db, 'series', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onSaveCategory={(cat) => {
              setCategories((prev) => {
                const exists = prev.some((c) => c.id === cat.id);
                return exists ? prev.map((c) => (c.id === cat.id ? cat : c)) : [...prev, cat];
              });
              logCmsAction('Save Category', cat.name);
              showToast('ক্যাটাগরি সংরক্ষিত হয়েছে');
              if (isAdmin) {
                void setDoc(doc(db, 'categories', sanitizeId(cat.id)), stripUndefined({ ...cat })).catch(() => {});
              }
            }}
            onDeleteCategory={(id) => {
              setCategories((prev) => prev.filter((c) => c.id !== id));
              logCmsAction('Delete Category', id);
              showToast('ক্যাটাগরি মুছে ফেলা হয়েছে');
              if (isAdmin) {
                void deleteDoc(doc(db, 'categories', sanitizeId(id))).catch(() => {});
              }
            }}
            onAddTag={(name) => {
              const id = sanitizeId(name);
              setTags((prev) => (prev.some((t) => t.name === name) ? prev : [...prev, { id, name, slug: id }]));
              logCmsAction('Add Tag', name);
              showToast(`#${name} ট্যাগ যুক্ত হয়েছে`);
            }}
            onDeleteTag={(id) => {
              setTags((prev) => prev.filter((t) => t.id !== id));
              showToast('ট্যাগ মুছে ফেলা হয়েছে');
            }}
            onAddMediaAssets={(newAssets) => {
              setMediaAssets((prev) => [...newAssets, ...prev]);
              logCmsAction('Upload Media', `${newAssets.length}টি ফাইল`);
              showToast(`${newAssets.length}টি মিডিয়া ফাইল যুক্ত হয়েছে`);
            }}
            onUpdateMediaAsset={(asset) => {
              setMediaAssets((prev) => prev.map((m) => (m.id === asset.id ? asset : m)));
              showToast('মিডিয়া তথ্য হালনাগাদ হয়েছে');
            }}
            onDeleteMediaAsset={(id) => {
              setMediaAssets((prev) => prev.filter((m) => m.id !== id));
              logCmsAction('Delete Media', id);
              showToast('মিডিয়া ফাইল মুছে ফেলা হয়েছে');
            }}
            onModerateComment={async (id, status) => {
              setComments((prev) => prev.map((c) => (c.id === id ? { ...c, status } : c)));
              logCmsAction('Moderate Comment', `${id} → ${status}`);
              showToast('মন্তব্যের অবস্থা হালনাগাদ হয়েছে');
              if (isAdmin) {
                try {
                  await updateDoc(doc(db, 'comments', sanitizeId(id)), { status });
                } catch {
                  // ignore
                }
              }
            }}
            onDeleteComment={async (id) => {
              setComments((prev) => prev.filter((c) => c.id !== id));
              logCmsAction('Delete Comment', id);
              if (isAdmin) {
                try {
                  await deleteDoc(doc(db, 'comments', sanitizeId(id)));
                } catch {
                  // ignore
                }
              }
            }}
            onSaveSettings={async (next) => {
              setSiteSettings(next);
              logCmsAction('Save Site Settings', next.siteName);
              showToast('ওয়েবসাইটের সেটিংস সংরক্ষিত হয়েছে');
              if (isAdmin) {
                try {
                  await setDoc(doc(db, 'site_settings', 'global'), {
                    ...next,
                    updatedAt: new Date().toISOString(),
                  });
                } catch (err) {
                  handleFirestoreError(err, OperationType.WRITE, 'site_settings/global');
                }
              }
            }}
            onSaveCmsSettings={(next) => {
              setCmsSettings(next);
              logCmsAction('Save CMS Settings', next.defaultTimezone);
              showToast('CMS সেটিংস সংরক্ষিত হয়েছে');
            }}
            onExportBackup={() => {
              const payload = {
                exportedAt: new Date().toISOString(),
                siteSettings,
                cmsSettings,
                articles,
                poems,
                pearls,
                authors,
                seriesList,
                categories,
                tags,
                comments,
              };
              downloadTextFile(
                `opekkha-cms-backup-${new Date().toISOString().slice(0, 10)}.json`,
                JSON.stringify(payload, null, 2),
                'application/json'
              );
              logCmsAction('Export Backup', 'JSON ব্যাকআপ');
              showToast('সম্পূর্ণ CMS ব্যাকআপ ডাউনলোড হয়েছে');
            }}
            onImportBackup={(jsonText) => {
              try {
                const parsed = JSON.parse(jsonText) as Record<string, unknown>;
                if (Array.isArray(parsed.articles)) setArticles(parsed.articles as Article[]);
                if (Array.isArray(parsed.poems)) setPoems(parsed.poems as Poem[]);
                if (Array.isArray(parsed.pearls)) setPearls(parsed.pearls as Pearl[]);
                if (Array.isArray(parsed.authors)) setAuthors(parsed.authors as Author[]);
                if (Array.isArray(parsed.seriesList)) setSeriesList(parsed.seriesList as Series[]);
                if (Array.isArray(parsed.categories)) setCategories(parsed.categories as CategoryInfo[]);
                if (Array.isArray(parsed.tags)) setTags(parsed.tags as TagInfo[]);
                logCmsAction('Restore Backup', 'JSON থেকে রিস্টোর');
                showToast('ব্যাকআপ সফলভাবে রিস্টোর করা হয়েছে!');
              } catch {
                showToast('অবৈধ ব্যাকআপ JSON ফাইল');
              }
            }}
            isDarkMode={isDarkMode}
            onToggleDarkMode={handleToggleDarkMode}
          />
        )}
      </main>

      {!hideChrome && (
        <Footer
          siteName={siteSettings.siteName}
          tagline={siteSettings.tagline}
          onNavigate={navigate}
          onDownloadArticlesRSS={handleDownloadArticlesRSS}
          onDownloadAudioRSS={handleDownloadAudioRSS}
          hasActiveAudio={Boolean(audioTrack)}
        />
      )}

      {/* Aa Reader Settings Drawer */}
      <ReaderSettingsDrawer
        open={readerOpen}
        settings={readerSettings}
        bookmarks={bookmarks}
        onClose={handleCloseReader}
        onChange={handleReaderChange}
        onReset={handleResetReader}
        onNavigate={navigate}
        onRemoveBookmark={handleRemoveBookmarkVoid}
      />

      {/* Live Search Modal */}
      <SearchModal
        open={searchOpen}
        articles={displayArticles}
        poems={poems}
        pearls={pearls}
        seriesList={seriesList}
        wallImages={wallImages}
        authors={authors}
        onClose={handleCloseSearch}
        onNavigate={navigate}
      />

      {/* Sticky Mini Audio Player */}
      {audioTrack && !hideChrome && (
        <AudioPlayerBar
          track={audioTrack}
          series={currentAudioSeries}
          isPlaying={isPlaying}
          currentTime={audioTime}
          duration={effectiveDuration}
          playbackRate={playbackRate}
          volume={volume}
          sleepMinutes={sleepMinutes}
          narrationActive={narrationActive}
          hasRealAudio={hasRealAudio}
          onTogglePlay={handleTogglePlay}
          onToggleNarration={handleToggleNarration}
          onSeek={handleAudioSeek}
          onSkip={(delta) => handleAudioSeek(audioTime + delta)}
          onPrev={() => stepEpisode(-1)}
          onNext={() => stepEpisode(1)}
          onRateChange={setPlaybackRate}
          onVolumeChange={setVolume}
          onSleepChange={setSleepMinutes}
          onSelectEpisode={(sid, eid) => {
            const s = seriesList.find((x) => x.id === sid);
            if (!s) return;
            const idx = s.episodes.findIndex((e) => e.id === eid);
            if (idx >= 0) playSeries(s, idx);
          }}
          onClose={handleCloseAudio}
        />
      )}

      {/* Sign In Modal Popup */}
      <SignInModal
        open={signInOpen}
        onClose={handleCloseSignIn}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailOtpSignedIn={handleEmailOtpSignedIn}
        onNavigate={navigate}
      />

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed left-1/2 -translate-x-1/2 z-50 rounded-md border px-4 py-2 text-xs font-medium shadow-lg animate-fade no-print ${
            audioTrack ? 'bottom-20' : 'bottom-6'
          }`}
          style={{
            backgroundColor: 'var(--surface)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
          }}
        >
          {toast}
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
