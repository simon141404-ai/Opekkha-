export type LightThemeId = 'paper' | 'sepia' | 'mint' | 'sky' | 'clay' | 'bright';
export type DarkThemeId = 'darkblue' | 'ink' | 'charcoal' | 'forest' | 'jamun' | 'river' | 'black';
export type ThemeId = LightThemeId | DarkThemeId;

export type BengaliFontId =
  | 'hind-siliguri'
  | 'noto-sans-bengali'
  | 'noto-serif-bengali'
  | 'tiro-bangla';

export type LineSpacingId = 'tight' | 'normal' | 'loose';

export interface ReaderSettings {
  theme: ThemeId;
  autoMatchDevice: boolean;
  font: BengaliFontId;
  fontSize: number; // 80 - 160
  lineSpacing: LineSpacingId;
}

export type ArticleSection = 'article' | 'history' | 'parenting' | 'ramadan';

export type ContentStatus =
  | 'draft'
  | 'pending_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'archived'
  | 'trash';

export type ContentType =
  | 'article'
  | 'history'
  | 'poem'
  | 'pearl'
  | 'wall'
  | 'ramadan'
  | 'parenting'
  | 'audio'
  | 'video'
  | 'series'
  | 'episode'
  | 'special';

export type CmsRole = 'super_admin' | 'admin' | 'editor' | 'author' | 'contributor';

export interface SeoMeta {
  seoTitle?: string;
  metaDescription?: string;
  focusKeyword?: string;
  canonicalUrl?: string;
  ogImage?: string;
  socialDescription?: string;
  noIndex?: boolean;
}

export interface ContentVersion {
  id: string;
  timestamp: string;
  editorName: string;
  title: string;
  body: string;
  note?: string;
}

export interface Article {
  id: string;
  title: string;
  slug: string;
  subtitle: string;
  excerpt?: string;
  body: string; // Markdown/Rich blocks separated by double newlines (##, ###, >, ---, tables, embeds)
  category: string;
  section: ArticleSection;
  contentType?: ContentType;
  authorId: string;
  authorName: string;
  authorAvatar?: string;
  image?: string;
  additionalImages?: string[];
  audioUrl?: string;
  videoUrl?: string;
  readTimeMinutes: number;
  views: number;
  featured: boolean;
  status: ContentStatus;
  publishDate: string;
  scheduledAt?: string; // ISO string
  timezone?: string; // e.g., 'Asia/Dhaka'
  updatedAt?: string;
  deletedAt?: string;
  tags: string[];
  seo?: SeoMeta;
  versions?: ContentVersion[];
}

export interface Poem {
  id: string;
  title: string;
  authorId: string;
  authorName: string;
  stanzas: string;
  theme: string;
  publishDate: string;
  status: ContentStatus;
}

export interface Pearl {
  id: string;
  text: string;
  source: string;
  category: string;
  status: ContentStatus;
}

export interface WallImage {
  id: string;
  title: string;
  quote: string;
  attribution: string;
  category: string;
  palette: 'forest' | 'terracotta' | 'indigo' | 'parchment';
  pattern: 'arch' | 'star' | 'lines' | 'botanical';
}

export interface Episode {
  id: string;
  number: number;
  title: string;
  durationSec: number;
  summary: string;
  transcript: string;
  audioUrl?: string;
  publishDate: string;
}

export interface Series {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: string;
  authorId: string;
  authorName: string;
  coverImage?: string;
  accent: 'forest' | 'amber' | 'slate' | 'terracotta';
  episodes: Episode[];
}

export interface Author {
  id: string;
  name: string;
  slug: string;
  role: string;
  bio: string;
  email?: string;
  cmsRole?: CmsRole;
  articleCount: number;
  initials: string;
  accent: string;
  socials?: {
    facebook?: string;
    website?: string;
  };
}

export interface CategoryInfo {
  id: string;
  name: string;
  slug: string;
  description: string;
  parentId?: string;
  image?: string;
}

export interface TagInfo {
  id: string;
  name: string;
  slug: string;
}

export type MediaAssetType = 'image' | 'audio' | 'video' | 'document';

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaAssetType;
  mimeType: string;
  sizeBytes: number;
  url: string;
  altText?: string;
  caption?: string;
  description?: string;
  uploadedBy: string;
  uploadedAt: string;
}

export interface CmsActivityLog {
  id: string;
  action: string;
  target: string;
  actor: string;
  timestamp: string;
  severity?: 'info' | 'warning' | 'security';
  createdAt?: string;
}

export interface CmsSettings {
  defaultTimezone: string;
  autoSaveSeconds: number;
  defaultImportStatus: 'draft' | 'pending_review' | 'published';
  maxUploadSizeMb: number;
  requireReviewBeforePublish: boolean;
}

export interface CommentItem {
  id: string;
  articleId: string;
  articleTitle: string;
  parentId?: string;
  authorUid: string;
  authorName: string;
  body: string;
  likesCount: number;
  status: 'approved' | 'pending' | 'flagged';
  createdAt: string;
  updatedAt?: string;
}

export interface InAppNotification {
  id: string;
  title: string;
  message: string;
  articleId?: string;
  read: boolean;
  createdAt: string;
}

export type BookmarkItemType = 'article' | 'poem' | 'pearl' | 'wall' | 'series';

export interface BookmarkItem {
  id: string;
  itemId: string;
  itemType: BookmarkItemType;
  title: string;
  subtitle?: string;
  collectionId: string;
  createdAt: string;
}

export interface BookmarkCollection {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface ReadingHistoryItem {
  itemId: string;
  itemType: 'article' | 'poem' | 'series';
  title: string;
  category: string;
  progress: number;
  lastReadAt: string;
  readDate?: string; // YYYY-MM-DD local date
}

export interface ReadingGoalState {
  monthlyTarget: number; // articles per month
  activeDates: string[]; // unique YYYY-MM-DD dates when reader engaged
  completedByMonth: Record<string, string[]>; // YYYY-MM -> articleIds completed (>= 60%)
  bestStreak: number;
}

export interface ReadingNote {
  id: string;
  articleId: string;
  articleTitle: string;
  quote?: string;
  note: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  role: 'reader' | 'author' | 'admin';
  emailNotifications: boolean;
  newsletterSubscribed: boolean;
}

export interface NewsletterState {
  email: string;
  active: boolean;
  frequency: 'weekly' | 'instant';
  categories: string[];
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface SiteSettings {
  siteName: string;
  tagline: string;
  featuredArticleId: string;
}

export type PageRoute =
  | { view: 'home' }
  | { view: 'media' }
  | { view: 'wall' }
  | { view: 'history' }
  | { view: 'pearls' }
  | { view: 'ramadan' }
  | { view: 'series' }
  | { view: 'series-detail'; seriesId: string; episodeId?: string }
  | { view: 'parenting' }
  | { view: 'poems' }
  | { view: 'lists' }
  | { view: 'writers' }
  | { view: 'writer'; authorId: string }
  | { view: 'category'; category: string }
  | { view: 'article'; articleId: string }
  | { view: 'profile'; tab?: 'overview' | 'saved' | 'comments' | 'history' | 'notes' }
  | { view: 'contact' }
  | { view: 'about' }
  | { view: 'terms' }
  | { view: 'privacy' }
  | { view: 'admin' };

export interface AudioTrack {
  seriesId: string;
  seriesTitle: string;
  episode: Episode;
  coverImage?: string;
  accent: Series['accent'];
}
