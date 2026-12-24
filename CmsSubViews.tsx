import React, { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  KeyRound,
  Lock,
  Plus,
  Shield,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { ADMIN_EMAIL } from '../../firebase';
import {
  Article,
  Author,
  CategoryInfo,
  CmsActivityLog,
  CmsRole,
  CmsSettings,
  CommentItem,
  TagInfo,
} from '../../types';
import { downloadTextFile, formatScheduleDisplay, STATUS_META, TIMEZONES } from '../../utils/cmsUtils';
import { formatViews, sanitizeId, toBnNum } from '../../utils/helpers';

/* ============================================================================
   §21.10 Category & Tag Management
   ============================================================================ */
interface CategoriesViewProps {
  categories: CategoryInfo[];
  articles: Article[];
  onSaveCategory: (cat: CategoryInfo) => void;
  onDeleteCategory: (id: string) => void;
}

export const CmsCategoriesView: React.FC<CategoriesViewProps> = ({
  categories,
  articles,
  onSaveCategory,
  onDeleteCategory,
}) => {
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');
  const [image, setImage] = useState('');
  const [editId, setEditId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const id = editId || sanitizeId(slug || name);
    onSaveCategory({
      id,
      name: name.trim(),
      slug: sanitizeId(slug || name),
      description: description.trim(),
      parentId: parentId || undefined,
      image: image.trim() || undefined,
    });
    setName('');
    setSlug('');
    setDescription('');
    setParentId('');
    setImage('');
    setEditId(null);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-4 rounded-lg border p-5 space-y-3 h-fit"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <h3 className="font-editorial text-lg font-bold">
          {editId ? 'ক্যাটাগরি সম্পাদনা' : 'নতুন ক্যাটাগরি'}
        </h3>
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="ক্যাটাগরির নাম"
          className="w-full rounded-md border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
        />
        <input
          type="text"
          value={slug}
          onChange={(e) => setSlug(e.target.value)}
          placeholder="Slug (ইংরেজি, ঐচ্ছিক)"
          className="w-full rounded-md border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
        />
        <select
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          className="w-full rounded-md border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
        >
          <option value="">মূল ক্যাটাগরি (Parent নেই)</option>
          {categories
            .filter((c) => c.id !== editId)
            .map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
        </select>
        <input
          type="url"
          value={image}
          onChange={(e) => setImage(e.target.value)}
          placeholder="ক্যাটাগরি ছবির URL (ঐচ্ছিক)"
          className="w-full rounded-md border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
        />
        <textarea
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="সংক্ষিপ্ত বিবরণ"
          className="w-full rounded-md border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
        />
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md px-3 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            <Plus className="h-3.5 w-3.5" /> {editId ? 'আপডেট' : 'যোগ করুন'}
          </button>
          {editId && (
            <button
              type="button"
              onClick={() => {
                setEditId(null);
                setName('');
                setSlug('');
                setDescription('');
                setParentId('');
                setImage('');
              }}
              className="rounded-md border px-3 py-2 text-xs"
              style={{ borderColor: 'var(--border)' }}
            >
              বাতিল
            </button>
          )}
        </div>
      </form>

      <div className="lg:col-span-8 space-y-2.5">
        {categories.map((cat) => {
          const count = articles.filter((a) => a.category === cat.name && a.status !== 'trash').length;
          const parent = cat.parentId ? categories.find((p) => p.id === cat.parentId) : null;
          return (
            <div
              key={cat.id}
              className="flex items-center justify-between gap-3 rounded-lg border p-4"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div className="min-w-0">
                <p className="text-sm font-bold">
                  {parent ? `${parent.name} → ` : ''}
                  {cat.name}
                  <span className="ml-2 text-xs font-normal tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    ({toBnNum(count)} লেখা)
                  </span>
                </p>
                <p className="text-xs mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                  /{cat.slug} · {cat.description}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setEditId(cat.id);
                    setName(cat.name);
                    setSlug(cat.slug);
                    setDescription(cat.description);
                    setParentId(cat.parentId || '');
                    setImage(cat.image || '');
                  }}
                  className="rounded border px-2.5 py-1 text-xs"
                  style={{ borderColor: 'var(--border)' }}
                >
                  সম্পাদনা
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteCategory(cat.id)}
                  className="p-1.5 rounded opacity-70 hover:opacity-100"
                  style={{ color: '#B44332' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface TagsViewProps {
  tags: TagInfo[];
  articles: Article[];
  onAddTag: (name: string) => void;
  onDeleteTag: (id: string) => void;
}

export const CmsTagsView: React.FC<TagsViewProps> = ({ tags, articles, onAddTag, onDeleteTag }) => {
  const [tagName, setTagName] = useState('');
  return (
    <div className="space-y-5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!tagName.trim()) return;
          onAddTag(tagName.trim());
          setTagName('');
        }}
        className="flex gap-2 max-w-md"
      >
        <input
          type="text"
          value={tagName}
          onChange={(e) => setTagName(e.target.value)}
          placeholder="নতুন ট্যাগের নাম লিখুন..."
          className="flex-1 rounded-md border px-3 py-2 text-xs outline-none"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 rounded-md px-4 py-2 text-xs font-semibold"
          style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
        >
          <Tag className="h-3.5 w-3.5" /> যোগ করুন
        </button>
      </form>

      <div className="grid sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
        {tags.map((t) => {
          const count = articles.filter((a) => a.tags.includes(t.name) && a.status !== 'trash').length;
          return (
            <div
              key={t.id}
              className="flex items-center justify-between rounded-lg border px-3.5 py-2.5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div>
                <p className="text-sm font-medium">#{t.name}</p>
                <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {toBnNum(count)}টি লেখা
                </p>
              </div>
              <button type="button" onClick={() => onDeleteTag(t.id)} className="p-1 opacity-60 hover:opacity-100" style={{ color: '#B44332' }}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
   §21.13 Publishing Calendar
   ============================================================================ */
interface CalendarViewProps {
  articles: Article[];
  timezone: string;
  onEditArticle: (article: Article) => void;
  onCreateScheduled: (isoDate: string) => void;
}

export const CmsCalendarView: React.FC<CalendarViewProps> = ({
  articles,
  timezone,
  onEditArticle,
  onCreateScheduled,
}) => {
  const [cursor, setCursor] = useState(() => new Date());
  const [mode, setMode] = useState<'month' | 'agenda'>('month');

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthLabel = cursor.toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });

  const scheduledAndActive = useMemo(
    () => articles.filter((a) => a.status === 'scheduled' || a.status === 'published' || a.status === 'draft'),
    [articles]
  );

  const itemsForDay = (day: number) => {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return scheduledAndActive.filter((a) => {
      if (a.scheduledAt?.startsWith(key)) return true;
      if (a.updatedAt?.startsWith(key) && a.status === 'published') return true;
      return false;
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            className="rounded border p-1.5"
            style={{ borderColor: 'var(--border)' }}
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="font-editorial text-xl font-bold min-w-[140px] text-center">{monthLabel}</h2>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            className="rounded border p-1.5"
            style={{ borderColor: 'var(--border)' }}
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setMode('month')}
            className="rounded-md border px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: mode === 'month' ? 'var(--primary)' : 'var(--surface)',
              borderColor: mode === 'month' ? 'var(--primary)' : 'var(--border)',
              color: mode === 'month' ? 'var(--primary-ink)' : 'var(--text)',
            }}
          >
            মাসিক ক্যালেন্ডার
          </button>
          <button
            type="button"
            onClick={() => setMode('agenda')}
            className="rounded-md border px-3 py-1.5 text-xs font-medium"
            style={{
              backgroundColor: mode === 'agenda' ? 'var(--primary)' : 'var(--surface)',
              borderColor: mode === 'agenda' ? 'var(--primary)' : 'var(--border)',
              color: mode === 'agenda' ? 'var(--primary-ink)' : 'var(--text)',
            }}
          >
            তালিকা (Agenda)
          </button>
        </div>
      </div>

      {mode === 'month' ? (
        <div className="rounded-lg border overflow-hidden" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
          <div className="grid grid-cols-7 border-b text-center text-xs font-semibold py-2" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}>
            {['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {Array.from({ length: firstDay }).map((_, idx) => (
              <div key={`empty-${idx}`} className="min-h-[86px] border-r border-b p-1.5 opacity-40" style={{ borderColor: 'var(--border)' }} />
            ))}
            {Array.from({ length: daysInMonth }).map((_, idx) => {
              const day = idx + 1;
              const items = itemsForDay(day);
              const iso = new Date(year, month, day, 10, 0).toISOString();
              return (
                <div
                  key={day}
                  className="min-h-[86px] border-r border-b p-1.5 space-y-1 hover:bg-[var(--surface-muted)] transition-colors"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tabular-nums">{toBnNum(day)}</span>
                    <button
                      type="button"
                      onClick={() => onCreateScheduled(iso)}
                      title="এই তারিখে শিডিউল করুন"
                      className="text-[10px] opacity-50 hover:opacity-100"
                    >
                      +
                    </button>
                  </div>
                  {items.slice(0, 2).map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onEditArticle(a)}
                      className="block w-full truncate rounded px-1.5 py-0.5 text-left text-[10px] font-medium"
                      style={{
                        backgroundColor: STATUS_META[a.status].bg,
                        color: STATUS_META[a.status].color,
                      }}
                    >
                      {a.title}
                    </button>
                  ))}
                  {items.length > 2 && (
                    <p className="text-[9px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      +{toBnNum(items.length - 2)} আরও
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          {scheduledAndActive.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onEditArticle(a)}
              className="flex w-full items-center justify-between gap-3 rounded-lg border p-4 text-left hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px]">
                  <span
                    className="rounded px-1.5 py-0.5 font-semibold"
                    style={{ backgroundColor: STATUS_META[a.status].bg, color: STATUS_META[a.status].color }}
                  >
                    {STATUS_META[a.status].label}
                  </span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    <CalendarIcon className="h-3 w-3 inline mr-1" />
                    {a.status === 'scheduled' ? formatScheduleDisplay(a.scheduledAt, timezone) : a.publishDate}
                  </span>
                </div>
                <p className="font-editorial text-lg font-bold truncate mt-1">{a.title}</p>
              </div>
              <span className="text-xs shrink-0" style={{ color: 'var(--primary)' }}>সম্পাদনা →</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   §21.16 Content Analytics
   ============================================================================ */
interface AnalyticsViewProps {
  articles: Article[];
  comments: CommentItem[];
  categories: CategoryInfo[];
}

export const CmsAnalyticsView: React.FC<AnalyticsViewProps> = ({ articles, comments, categories }) => {
  const active = articles.filter((a) => a.status !== 'trash');
  const totalViews = active.reduce((s, a) => s + a.views, 0);
  const avgRead = active.length > 0 ? Math.round(active.reduce((s, a) => s + a.readTimeMinutes, 0) / active.length) : 0;
  const topArticles = [...active].sort((a, b) => b.views - a.views).slice(0, 6);
  const maxViews = Math.max(1, topArticles[0]?.views || 1);

  const catBreakdown = categories
    .map((c) => {
      const items = active.filter((a) => a.category === c.name);
      return {
        name: c.name,
        count: items.length,
        views: items.reduce((s, a) => s + a.views, 0),
      };
    })
    .filter((x) => x.count > 0)
    .sort((a, b) => b.views - a.views);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'মোট পাঠক (Views)', value: formatViews(totalViews) },
          { label: 'প্রকাশিত কনটেন্ট', value: toBnNum(active.filter((a) => a.status === 'published').length) },
          { label: 'গড় পাঠ সময়', value: `${toBnNum(avgRead)} মিনিট` },
          { label: 'মোট মন্তব্য', value: toBnNum(comments.length) },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-lg border p-5"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>{kpi.label}</p>
            <p className="font-editorial text-2xl font-bold mt-1 tabular-nums">{kpi.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-lg border p-5 space-y-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
          <h3 className="font-editorial text-lg font-bold">সর্বাধিক পঠিত লেখাসমূহ</h3>
          <div className="space-y-3">
            {topArticles.map((a) => (
              <div key={a.id} className="space-y-1">
                <div className="flex justify-between gap-2 text-xs">
                  <span className="font-medium truncate">{a.title}</span>
                  <span className="tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>{formatViews(a.views)}</span>
                </div>
                <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface-muted)' }}>
                  <div className="h-full rounded-full" style={{ width: `${Math.round((a.views / maxViews) * 100)}%`, backgroundColor: 'var(--primary)' }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-lg border p-5 space-y-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
          <h3 className="font-editorial text-lg font-bold">বিভাগভিত্তিক পরিসংখ্যান</h3>
          <div className="space-y-2.5 text-xs">
            {catBreakdown.map((c) => (
              <div key={c.name} className="flex items-center justify-between border-b pb-2" style={{ borderColor: 'var(--border)' }}>
                <span className="font-medium">{c.name}</span>
                <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {toBnNum(c.count)} লেখা · {formatViews(c.views)} পাঠক
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   §21.17 & §21.18 CMS Settings, Roles Matrix, Activity Log & Backup
   ============================================================================ */
interface SettingsViewProps {
  cmsSettings: CmsSettings;
  siteName: string;
  tagline: string;
  authors: Author[];
  activityLogs: CmsActivityLog[];
  sessionTimeoutMinutes?: number;
  suspiciousAttempts?: number;
  onChangeSessionTimeout?: (minutes: number) => void;
  onLockSession?: () => void;
  onResetAdminPin?: () => void;
  onClearSuspiciousAttempts?: () => void;
  onSaveCmsSettings: (next: CmsSettings) => void;
  onSaveSiteIdentity: (name: string, tagline: string) => void;
  onUpdateAuthorRole: (authorId: string, role: CmsRole) => void;
  onSeedFirestore: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
}

const ASSIGNABLE_ROLES: { role: 'editor' | 'author' | 'contributor'; label: string; perms: string }[] = [
  { role: 'editor', label: 'Editor', perms: 'লেখা সম্পাদনা ও খসড়া পর্যালোচনা (Admin নয়)' },
  { role: 'author', label: 'Author', perms: 'নিজের লেখা তৈরি ও খসড়া সংরক্ষণ (Admin নয়)' },
  { role: 'contributor', label: 'Contributor', perms: 'লেখা জমা (সরাসরি প্রকাশ নয়)' },
];

export const CmsSettingsView: React.FC<SettingsViewProps> = ({
  cmsSettings,
  siteName,
  tagline,
  authors,
  activityLogs,
  sessionTimeoutMinutes = 30,
  suspiciousAttempts = 0,
  onChangeSessionTimeout,
  onLockSession,
  onResetAdminPin,
  onClearSuspiciousAttempts,
  onSaveCmsSettings,
  onSaveSiteIdentity,
  onUpdateAuthorRole,
  onSeedFirestore,
  onExportBackup,
  onImportBackup,
}) => {
  const [name, setName] = useState(siteName);
  const [tag, setTag] = useState(tagline);
  const [localCms, setLocalCms] = useState(cmsSettings);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Site Identity */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveSiteIdentity(name.trim() || siteName, tag.trim() || tagline);
          }}
          className="rounded-lg border p-5 space-y-3"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <h3 className="font-editorial text-lg font-bold">ওয়েবসাইট পরিচিতি</h3>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-md border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <textarea
            rows={3}
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            className="w-full rounded-md border px-3 py-2 text-xs outline-none"
            style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
          />
          <button
            type="submit"
            className="rounded-md px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            সংরক্ষণ করুন
          </button>
        </form>

        {/* CMS Publishing Defaults */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSaveCmsSettings(localCms);
          }}
          className="rounded-lg border p-5 space-y-3"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <h3 className="font-editorial text-lg font-bold">CMS ডিফল্ট সেটিংস</h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block mb-1 font-medium">ডিফল্ট Time Zone</label>
              <select
                value={localCms.defaultTimezone}
                onChange={(e) => setLocalCms({ ...localCms, defaultTimezone: e.target.value })}
                className="w-full rounded border px-2 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">Auto Save (সেকেন্ড)</label>
              <input
                type="number"
                min={2}
                max={60}
                value={localCms.autoSaveSeconds}
                onChange={(e) => setLocalCms({ ...localCms, autoSaveSeconds: Number(e.target.value) || 3 })}
                className="w-full rounded border px-2 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="block mb-1 font-medium">ডিফল্ট Import অবস্থা</label>
              <select
                value={localCms.defaultImportStatus}
                onChange={(e) =>
                  setLocalCms({
                    ...localCms,
                    defaultImportStatus: e.target.value as CmsSettings['defaultImportStatus'],
                  })
                }
                className="w-full rounded border px-2 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <option value="draft">Draft</option>
                <option value="pending_review">Pending Review</option>
                <option value="published">Published</option>
              </select>
            </div>
            <div>
              <label className="block mb-1 font-medium">সর্বোচ্চ আপলোড (MB)</label>
              <input
                type="number"
                min={1}
                max={100}
                value={localCms.maxUploadSizeMb}
                onChange={(e) => setLocalCms({ ...localCms, maxUploadSizeMb: Number(e.target.value) || 10 })}
                className="w-full rounded border px-2 py-1.5 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={localCms.requireReviewBeforePublish}
              onChange={(e) => setLocalCms({ ...localCms, requireReviewBeforePublish: e.target.checked })}
            />
            প্রকাশের আগে সম্পাদকীয় অনুমোদন (Approval Workflow) আবশ্যক
          </label>
          <button
            type="submit"
            className="rounded-md px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            CMS সেটিংস সংরক্ষণ
          </button>
        </form>
      </div>

      {/* Backup & Sync */}
      <div className="rounded-lg border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
        <h3 className="font-editorial text-lg font-bold flex items-center gap-2">
          <Database className="h-4 w-4" style={{ color: 'var(--primary)' }} /> ব্যাকআপ ও Firestore সিঙ্ক
        </h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={onSeedFirestore}
            className="inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            <Database className="h-3.5 w-3.5" /> Firestore-এ প্রাথমিক ডেটা সিঙ্ক করুন
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium"
            style={{ borderColor: 'var(--border)' }}
          >
            <Download className="h-3.5 w-3.5" /> সম্পূর্ণ JSON ব্যাকআপ ডাউনলোড
          </button>
          <label
            className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2 text-xs font-medium cursor-pointer"
            style={{ borderColor: 'var(--border)' }}
          >
            <Upload className="h-3.5 w-3.5" /> ব্যাকআপ রিস্টোর করুন
            <input
              type="file"
              accept=".json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const text = await file.text();
                onImportBackup(text);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {/* §22 Single Super Admin Security Card */}
      <div className="rounded-lg border p-5 space-y-4" style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--surface)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-editorial text-lg font-bold flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--primary)' }} /> একক Super Admin নিরাপত্তা ব্যবস্থা
          </h3>
          <span className="rounded px-2 py-0.5 text-[11px] font-semibold" style={{ backgroundColor: 'var(--badge-bg)', color: 'var(--primary)' }}>
            সুরক্ষিত ও লককৃত
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="rounded border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
            <p className="opacity-70">একক অনুমোদিত মালিক (Immutable)</p>
            <p className="font-mono font-semibold mt-1 break-all">{ADMIN_EMAIL}</p>
          </div>
          <div className="rounded border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
            <label className="block opacity-70 mb-1">নিষ্ক্রিয়তায় অটো-লক (Session Timeout)</label>
            <select
              value={sessionTimeoutMinutes}
              onChange={(e) => onChangeSessionTimeout?.(Number(e.target.value))}
              className="w-full rounded border px-2 py-1 outline-none"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              <option value={15}>১৫ মিনিট</option>
              <option value={30}>৩০ মিনিট</option>
              <option value={60}>৬০ মিনিট</option>
            </select>
          </div>
          <div className="rounded border p-3 flex items-center justify-between" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
            <div>
              <p className="opacity-70">সন্দেহজনক/ব্যর্থ চেষ্টা</p>
              <p className="text-base font-bold tabular-nums mt-0.5" style={{ color: suspiciousAttempts > 0 ? '#B44332' : 'var(--text)' }}>
                {toBnNum(suspiciousAttempts)} বার
              </p>
            </div>
            {suspiciousAttempts > 0 && onClearSuspiciousAttempts && (
              <button type="button" onClick={onClearSuspiciousAttempts} className="rounded border px-2 py-1 text-[11px]" style={{ borderColor: 'var(--border)' }}>
                রিসেট
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 text-xs">
          {onLockSession && (
            <button
              type="button"
              onClick={onLockSession}
              className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 font-semibold"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            >
              <Lock className="h-3.5 w-3.5" /> এখনই সেশন লক করুন
            </button>
          )}
          {onResetAdminPin && (
            <button
              type="button"
              onClick={onResetAdminPin}
              className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 font-medium"
              style={{ borderColor: 'var(--border)' }}
            >
              <KeyRound className="h-3.5 w-3.5" /> 2FA Security PIN পরিবর্তন / রিসেট
            </button>
          )}
        </div>
        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          Firestore Rules দ্বারা অন্য কোনো অ্যাকাউন্ট, ইমেইল-পাসওয়ার্ড লগইন বা নন-Google সেশনকে Admin বা Super Admin অ্যাক্সেস দেওয়া সম্পূর্ণ নিষিদ্ধ। শুধুমাত্র যাচাইকৃত Google অ্যাকাউন্ট ({ADMIN_EMAIL})-ই অনুমোদিত।
        </p>
      </div>

      {/* Roles Matrix — strictly read-only Super Admin + non-admin editorial roles */}
      <div className="rounded-lg border p-5 space-y-4" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
        <h3 className="font-editorial text-lg font-bold flex items-center gap-2">
          <Shield className="h-4 w-4" style={{ color: 'var(--primary)' }} /> সম্পাদকীয় রোল ব্যবস্থাপনা
        </h3>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded border p-3" style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--badge-bg)' }}>
            <p className="font-bold flex items-center gap-1">
              <Lock className="h-3 w-3" style={{ color: 'var(--primary)' }} /> Super Admin (একক)
            </p>
            <p className="mt-1 opacity-80">শুধুমাত্র {ADMIN_EMAIL} — অন্য কাউকে দেওয়া যাবে না।</p>
          </div>
          {ASSIGNABLE_ROLES.map((r) => (
            <div key={r.role} className="rounded border p-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}>
              <p className="font-bold">{r.label}</p>
              <p className="mt-1" style={{ color: 'var(--text-muted)' }}>{r.perms}</p>
            </div>
          ))}
        </div>
        <div className="pt-2 space-y-2">
          {authors.slice(0, 8).map((au) => (
            <div key={au.id} className="flex items-center justify-between text-xs border-b pb-2" style={{ borderColor: 'var(--border)' }}>
              <span className="font-medium">{au.name}</span>
              <select
                value={au.cmsRole === 'editor' || au.cmsRole === 'contributor' ? au.cmsRole : 'author'}
                onChange={(e) => onUpdateAuthorRole(au.id, e.target.value as CmsRole)}
                className="rounded border px-2 py-1 outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r.role} value={r.role}>{r.label}</option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Immutable Activity & Security Log */}
      <div className="rounded-lg border p-5 space-y-3" style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}>
        <h3 className="font-editorial text-lg font-bold">নিরাপত্তা ও সম্পাদকীয় Activity Log</h3>
        {activityLogs.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>এখনো কোনো কার্যক্রম নথিভুক্ত হয়নি।</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto text-xs">
            {activityLogs.slice(0, 50).map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-2 border-b pb-1.5" style={{ borderColor: 'var(--border)' }}>
                <div className="min-w-0">
                  <span
                    className="font-semibold"
                    style={{
                      color:
                        log.severity === 'security'
                          ? '#B44332'
                          : log.severity === 'warning'
                            ? '#B47B16'
                            : 'var(--primary)',
                    }}
                  >
                    {log.action}
                  </span>
                  <span className="mx-1.5">·</span>
                  <span>{log.target}</span>
                </div>
                <span className="tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                  {log.actor} · {log.timestamp}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
