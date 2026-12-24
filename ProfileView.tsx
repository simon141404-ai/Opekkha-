import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  FileDown,
  Flame,
  FolderPlus,
  History,
  LogIn,
  LogOut,
  MessageSquare,
  Minus,
  Plus,
  StickyNote,
  Trash2,
  User,
} from 'lucide-react';
import {
  BookmarkCollection,
  BookmarkItem,
  CommentItem,
  NewsletterState,
  PageRoute,
  ReadingGoalState,
  ReadingHistoryItem,
  ReadingNote,
  UserProfile,
} from '../types';
import {
  computeReadingStreak,
  getLast7DaysActivity,
  getLocalDateKey,
  getMonthKey,
  toBnNum,
} from '../utils/helpers';

interface ProfileViewProps {
  initialTab?: 'overview' | 'saved' | 'comments' | 'history' | 'notes';
  user: UserProfile | null;
  bookmarks: BookmarkItem[];
  collections: BookmarkCollection[];
  history: ReadingHistoryItem[];
  notes: ReadingNote[];
  myComments: CommentItem[];
  newsletter: NewsletterState;
  readingGoal: ReadingGoalState;
  onUpdateMonthlyTarget: (target: number) => void;
  onCheckInToday: () => void;
  onExportReportPdf: (stats: {
    monthlyCompleted: number;
    currentStreak: number;
    bestStreak: number;
  }) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onUpdateProfile: (patch: { displayName: string; emailNotifications: boolean; newsletterSubscribed: boolean }) => void;
  onCreateCollection: (name: string) => void;
  onRemoveBookmark: (itemId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onDeleteComment: (commentId: string) => void;
  onNavigate: (route: PageRoute) => void;
}

const GOAL_PRESETS = [5, 10, 15, 20, 30];

export const ProfileView: React.FC<ProfileViewProps> = ({
  initialTab = 'overview',
  user,
  bookmarks,
  collections,
  history,
  notes,
  myComments,
  newsletter,
  readingGoal,
  onUpdateMonthlyTarget,
  onCheckInToday,
  onExportReportPdf,
  onSignIn,
  onSignOut,
  onUpdateProfile,
  onCreateCollection,
  onRemoveBookmark,
  onDeleteNote,
  onDeleteComment,
  onNavigate,
}) => {
  const [tab, setTab] = useState(initialTab);
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [emailNotif, setEmailNotif] = useState(user?.emailNotifications ?? true);
  const [nlSub, setNlSub] = useState(user?.newsletterSubscribed ?? newsletter.active);
  const [newColName, setNewColName] = useState('');
  const [selectedCol, setSelectedCol] = useState<string>('all');
  const [editingGoal, setEditingGoal] = useState(false);

  useEffect(() => {
    setDisplayName(user?.displayName || '');
    setEmailNotif(user?.emailNotifications ?? true);
    setNlSub(user?.newsletterSubscribed ?? newsletter.active);
  }, [user?.uid, user?.displayName, user?.emailNotifications, user?.newsletterSubscribed, newsletter.active]);

  const monthKey = getMonthKey();
  const todayKey = getLocalDateKey();

  const monthlyCompleted = useMemo(() => {
    const tracked = new Set(readingGoal.completedByMonth[monthKey] || []);
    history.forEach((h) => {
      if (h.progress >= 60 && (!h.readDate || h.readDate.startsWith(monthKey))) {
        tracked.add(h.itemId);
      }
    });
    return tracked.size;
  }, [readingGoal.completedByMonth, monthKey, history]);

  const { current: currentStreak, best: computedBest } = useMemo(
    () => computeReadingStreak(readingGoal.activeDates),
    [readingGoal.activeDates]
  );
  const bestStreak = Math.max(computedBest, readingGoal.bestStreak || 0);
  const last7Days = useMemo(
    () => getLast7DaysActivity(readingGoal.activeDates),
    [readingGoal.activeDates]
  );
  const checkedInToday = readingGoal.activeDates.includes(todayKey);

  const target = Math.max(1, readingGoal.monthlyTarget || 10);
  const progressRatio = Math.min(1, monthlyCompleted / target);
  const progressPct = Math.round(progressRatio * 100);

  // SVG progress ring geometry
  const ringSize = 148;
  const strokeWidth = 11;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressRatio);

  const monthLabel = useMemo(() => {
    try {
      return new Date().toLocaleDateString('bn-BD', { month: 'long', year: 'numeric' });
    } catch {
      return 'চলতি মাস';
    }
  }, []);

  const tabs = [
    { id: 'overview', label: 'প্রোফাইল', icon: User },
    { id: 'saved', label: `সংরক্ষিত (${toBnNum(bookmarks.length)})`, icon: Bookmark },
    { id: 'history', label: `ইতিহাস (${toBnNum(history.length)})`, icon: History },
    { id: 'notes', label: `নোট (${toBnNum(notes.length)})`, icon: StickyNote },
    { id: 'comments', label: `মন্তব্য (${toBnNum(myComments.length)})`, icon: MessageSquare },
  ] as const;

  const filteredBookmarks =
    selectedCol === 'all' ? bookmarks : bookmarks.filter((b) => b.collectionId === selectedCol);

  return (
    <div className="mx-auto max-w-[1000px] px-5 sm:px-8 pt-10 animate-fade">
      <div
        className="mb-8 border-b pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        style={{ borderColor: 'var(--border)' }}
      >
        <div>
          <h1 className="font-editorial text-3xl font-bold">পাঠক ড্যাশবোর্ড</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
            {user ? `${user.displayName} · ${user.email}` : 'স্থানীয়ভাবে সংরক্ষিত তালিকা ও পড়ার ইতিহাস'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onExportReportPdf({
                monthlyCompleted,
                currentStreak,
                bestStreak,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
            style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <FileDown className="h-3.5 w-3.5" /> রিপোর্ট PDF
          </button>
          {user ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)', color: '#B44332' }}
            >
              <LogOut className="h-3.5 w-3.5" /> সাইন আউট
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            >
              <LogIn className="h-3.5 w-3.5" /> Google দিয়ে সাইন ইন
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-4 mb-6">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
              style={{
                backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                color: active ? 'var(--primary-ink)' : 'var(--text)',
                border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          {/* Monthly Reading Goal Ring & Streak Counter */}
          <div className="grid gap-5 md:grid-cols-2">
            {/* Goal Progress Ring Card */}
            <section
              className="rounded-lg border p-6 flex flex-col justify-between gap-5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium" style={{ color: 'var(--primary)' }}>
                    মাসিক পাঠ লক্ষ্য · {monthLabel}
                  </p>
                  <h2 className="font-editorial text-xl font-bold mt-0.5">
                    {monthlyCompleted >= target ? 'লক্ষ্য অর্জিত!' : 'অগ্রগতি ট্র্যাকার'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingGoal((v) => !v)}
                  className="rounded-md border px-2.5 py-1 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}
                >
                  {editingGoal ? 'সম্পন্ন' : 'লক্ষ্য বদলান'}
                </button>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-6">
                {/* SVG Progress Ring */}
                <div className="relative shrink-0" style={{ width: ringSize, height: ringSize }}>
                  <svg
                    width={ringSize}
                    height={ringSize}
                    viewBox={`0 0 ${ringSize} ${ringSize}`}
                    className="-rotate-90"
                    role="progressbar"
                    aria-valuenow={progressPct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label="মাসিক পাঠ লক্ষ্যের অগ্রগতি"
                  >
                    <circle
                      cx={ringSize / 2}
                      cy={ringSize / 2}
                      r={radius}
                      fill="none"
                      stroke="var(--surface-muted)"
                      strokeWidth={strokeWidth}
                    />
                    <circle
                      cx={ringSize / 2}
                      cy={ringSize / 2}
                      r={radius}
                      fill="none"
                      stroke={monthlyCompleted >= target ? 'var(--accent)' : 'var(--primary)'}
                      strokeWidth={strokeWidth}
                      strokeLinecap="round"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="font-editorial text-2xl font-bold tabular-nums leading-none">
                      {toBnNum(monthlyCompleted)}/{toBnNum(target)}
                    </span>
                    <span className="mt-1 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {toBnNum(progressPct)}% পূর্ণ
                    </span>
                  </div>
                </div>

                <div className="flex-1 text-center sm:text-left space-y-2">
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {monthlyCompleted === 0
                      ? 'এই মাসে এখনো কোনো প্রবন্ধ শেষ হয়নি। যেকোনো লেখা পড়ে লক্ষ্য শুরু করুন।'
                      : monthlyCompleted >= target
                      ? `চমৎকার! আপনি এই মাসের ${toBnNum(target)}টি লেখার লক্ষ্য পূরণ করেছেন।`
                      : `লক্ষ্য পূরণে আর মাত্র ${toBnNum(target - monthlyCompleted)}টি লেখা বাকি আছে।`}
                  </p>

                  <div className="pt-1 flex flex-wrap justify-center sm:justify-start gap-x-4 gap-y-1 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    <span>সংরক্ষিত: {toBnNum(bookmarks.length)}</span>
                    <span>·</span>
                    <span>নোট: {toBnNum(notes.length)}</span>
                    <span>·</span>
                    <span>পঠিত ইতিহাস: {toBnNum(history.length)}</span>
                  </div>
                </div>
              </div>

              {editingGoal && (
                <div
                  className="border-t pt-4 space-y-3"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                      মাসিক লেখার সংখ্যা নির্ধারণ করুন
                    </span>
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onUpdateMonthlyTarget(Math.max(1, target - 1))}
                        className="flex h-7 w-7 items-center justify-center rounded border hover:bg-[var(--surface-muted)]"
                        style={{ borderColor: 'var(--border)' }}
                        aria-label="কমান"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums">
                        {toBnNum(target)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateMonthlyTarget(Math.min(100, target + 1))}
                        className="flex h-7 w-7 items-center justify-center rounded border hover:bg-[var(--surface-muted)]"
                        style={{ borderColor: 'var(--border)' }}
                        aria-label="বাড়ান"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {GOAL_PRESETS.map((preset) => {
                      const active = target === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => onUpdateMonthlyTarget(preset)}
                          className="rounded-md border px-3 py-1 text-xs font-medium tabular-nums"
                          style={{
                            borderColor: active ? 'var(--primary)' : 'var(--border)',
                            backgroundColor: active ? 'var(--primary)' : 'var(--bg)',
                            color: active ? 'var(--primary-ink)' : 'var(--text)',
                          }}
                        >
                          {toBnNum(preset)}টি
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Streak Counter Card */}
            <section
              className="rounded-lg border p-6 flex flex-col justify-between gap-5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    পাঠের ধারাবাহিকতা
                  </p>
                  <h2 className="font-editorial text-xl font-bold mt-0.5">দৈনিক স্ট্রিক কাউন্টার</h2>
                </div>
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-full border"
                  style={{
                    borderColor: currentStreak > 0 ? 'var(--accent)' : 'var(--border)',
                    backgroundColor: 'var(--surface-muted)',
                    color: currentStreak > 0 ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <Flame className="h-5 w-5" fill={currentStreak > 0 ? 'currentColor' : 'none'} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 py-1">
                <div className="border-r pr-4" style={{ borderColor: 'var(--border)' }}>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    বর্তমান স্ট্রিক
                  </p>
                  <p className="font-editorial text-3xl sm:text-4xl font-bold tabular-nums mt-1">
                    {toBnNum(currentStreak)}
                    <span className="text-base font-normal ml-1.5" style={{ color: 'var(--text-muted)' }}>
                      দিন
                    </span>
                  </p>
                </div>
                <div className="pl-1">
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    সর্বোচ্চ স্ট্রিক
                  </p>
                  <p className="font-editorial text-3xl sm:text-4xl font-bold tabular-nums mt-1">
                    {toBnNum(bestStreak)}
                    <span className="text-base font-normal ml-1.5" style={{ color: 'var(--text-muted)' }}>
                      দিন
                    </span>
                  </p>
                </div>
              </div>

              {/* Last 7 Days Strip */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                  <span>গত ৭ দিনের সক্রিয়তা</span>
                  <span className="tabular-nums">
                    {toBnNum(last7Days.filter((d) => d.active).length)} / ৭ দিন
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {last7Days.map((day) => (
                    <div key={day.key} className="flex flex-col items-center gap-1.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-full border text-[11px] font-semibold transition-colors"
                        style={{
                          borderColor: day.active
                            ? 'var(--primary)'
                            : day.isToday
                            ? 'var(--accent)'
                            : 'var(--border)',
                          backgroundColor: day.active ? 'var(--primary)' : 'var(--bg)',
                          color: day.active ? 'var(--primary-ink)' : 'var(--text-muted)',
                        }}
                        title={day.key}
                      >
                        {day.active ? <Check className="h-3.5 w-3.5" /> : day.label}
                      </div>
                      <span
                        className="text-[11px]"
                        style={{
                          color: day.isToday ? 'var(--text)' : 'var(--text-muted)',
                          fontWeight: day.isToday ? 600 : 400,
                        }}
                      >
                        {day.isToday ? 'আজ' : day.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between gap-3 border-t" style={{ borderColor: 'var(--border)' }}>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {checkedInToday
                    ? 'আজকের পাঠ সফলভাবে নথিভুক্ত হয়েছে'
                    : 'প্রতিদিন পড়লে আপনার স্ট্রিক বাড়তে থাকবে'}
                </span>
                <button
                  type="button"
                  onClick={onCheckInToday}
                  disabled={checkedInToday}
                  className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold shrink-0 disabled:opacity-60"
                  style={{
                    backgroundColor: checkedInToday ? 'var(--surface-muted)' : 'var(--primary)',
                    color: checkedInToday ? 'var(--primary)' : 'var(--primary-ink)',
                  }}
                >
                  <Check className="h-3.5 w-3.5" />
                  {checkedInToday ? 'আজ নথিভুক্ত' : 'আজ পড়েছি'}
                </button>
              </div>
            </section>
          </div>

          {/* Account Details Card */}
          <div
            className="rounded-lg border p-6 sm:p-8 space-y-6"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            {!user ? (
              <div className="text-center py-6 space-y-4">
                <p className="font-editorial text-xl font-bold">আপনার ব্যক্তিগত অ্যাকাউন্টে সাইন ইন করুন</p>
                <p className="text-sm max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                  সাইন ইন করলে আপনার বুকমার্ক, ব্যক্তিগত নোট, মন্তব্য এবং পড়ার ইতিহাস একাধিক ডিভাইসে নিরাপদে সংরক্ষিত থাকবে।
                </p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  <LogIn className="h-4 w-4" />
                  Google দিয়ে সাইন ইন
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateProfile({
                    displayName: displayName.trim() || user.displayName,
                    emailNotifications: emailNotif,
                    newsletterSubscribed: nlSub,
                  });
                }}
                className="space-y-5 max-w-lg"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1.5">প্রোফাইল নাম</label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full rounded-md border px-3.5 py-2.5 text-sm outline-none"
                    style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5">ইমেইল</label>
                  <input
                    type="email"
                    value={user.email}
                    disabled
                    className="w-full rounded-md border px-3.5 py-2.5 text-sm opacity-70"
                    style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border)', color: 'var(--text)' }}
                  />
                </div>
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emailNotif}
                    onChange={(e) => setEmailNotif(e.target.checked)}
                    className="accent-[#286B4B]"
                  />
                  কেউ আমার মন্তব্যের উত্তর দিলে ইমেইলে জানান
                </label>
                <label className="flex items-center gap-2.5 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={nlSub}
                    onChange={(e) => setNlSub(e.target.checked)}
                    className="accent-[#286B4B]"
                  />
                  নতুন লেখা প্রকাশিত হলে নিউজলেটার পাঠান
                </label>
                <button
                  type="submit"
                  className="rounded-md px-5 py-2 text-sm font-semibold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  পরিবর্তন সংরক্ষণ করুন
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {tab === 'saved' && (
        <div className="space-y-6">
          {/* Collections Filter & Create */}
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border p-4"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCol('all')}
                className="rounded px-2.5 py-1 text-xs font-medium"
                style={{
                  backgroundColor: selectedCol === 'all' ? 'var(--primary)' : 'var(--surface-muted)',
                  color: selectedCol === 'all' ? 'var(--primary-ink)' : 'var(--text)',
                }}
              >
                সব তালিকা
              </button>
              {collections.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCol(c.id)}
                  className="rounded px-2.5 py-1 text-xs font-medium"
                  style={{
                    backgroundColor: selectedCol === c.id ? 'var(--primary)' : 'var(--surface-muted)',
                    color: selectedCol === c.id ? 'var(--primary-ink)' : 'var(--text)',
                  }}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newColName.trim()) return;
                onCreateCollection(newColName.trim());
                setNewColName('');
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                placeholder="নতুন তালিকা..."
                className="rounded-md border px-2.5 py-1 text-xs outline-none w-36"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                <FolderPlus className="h-3.5 w-3.5" /> যোগ করুন
              </button>
            </form>
          </div>

          {filteredBookmarks.length === 0 ? (
            <p className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              এই তালিকায় কোনো সংরক্ষিত কনটেন্ট নেই।
            </p>
          ) : (
            <div className="space-y-3">
              {filteredBookmarks.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between gap-4 rounded-lg border p-4"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (b.itemType === 'article') onNavigate({ view: 'article', articleId: b.itemId });
                      else if (b.itemType === 'poem') onNavigate({ view: 'poems' });
                      else if (b.itemType === 'pearl') onNavigate({ view: 'pearls' });
                      else if (b.itemType === 'wall') onNavigate({ view: 'wall' });
                      else onNavigate({ view: 'series-detail', seriesId: b.itemId });
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <p className="text-[11px]" style={{ color: 'var(--primary)' }}>
                      {b.subtitle || b.itemType}
                    </p>
                    <p className="font-editorial text-lg font-bold truncate">{b.title}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveBookmark(b.itemId)}
                    className="p-2 rounded hover:bg-[var(--surface-muted)]"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="মুছুন"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-3">
          {history.length === 0 ? (
            <p className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              এখনো কোনো পড়ার ইতিহাস নেই।
            </p>
          ) : (
            history.map((h) => (
              <button
                key={h.itemId}
                type="button"
                onClick={() => onNavigate({ view: 'article', articleId: h.itemId })}
                className="block w-full rounded-lg border p-4 text-left hover:bg-[var(--surface-muted)]"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <div className="flex items-center justify-between text-xs mb-1">
                  <span style={{ color: 'var(--primary)' }}>{h.category}</span>
                  <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {toBnNum(h.progress)}% পঠিত · {h.lastReadAt}
                  </span>
                </div>
                <p className="font-editorial text-lg font-bold">{h.title}</p>
                <div
                  className="mt-2.5 h-1.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--surface-muted)' }}
                >
                  <div className="h-full" style={{ width: `${h.progress}%`, backgroundColor: 'var(--primary)' }} />
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'notes' && (
        <div className="space-y-3">
          {notes.length === 0 ? (
            <p className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              কোনো ব্যক্তিগত নোট সংরক্ষিত নেই। যেকোনো প্রবন্ধ পড়ার সময় নোট আইকনে ক্লিক করে নোট লিখতে পারবেন।
            </p>
          ) : (
            notes.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-4 rounded-lg border p-4"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'article', articleId: n.articleId })}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: 'var(--primary)' }}
                  >
                    {n.articleTitle}
                  </button>
                  {n.quote && (
                    <p className="mt-1.5 font-editorial italic text-sm" style={{ color: 'var(--text-muted)' }}>
                      “{n.quote}”
                    </p>
                  )}
                  <p className="mt-1.5 text-sm">{n.note}</p>
                </div>
                <button type="button" onClick={() => onDeleteNote(n.id)} className="p-1.5 opacity-60 hover:opacity-100">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'comments' && (
        <div className="space-y-3">
          {myComments.length === 0 ? (
            <p className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              আপনি এখনো কোনো মন্তব্য করেননি।
            </p>
          ) : (
            myComments.map((c) => (
              <div
                key={c.id}
                className="flex items-start justify-between gap-4 rounded-lg border p-4"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <div>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'article', articleId: c.articleId })}
                    className="text-xs font-semibold hover:underline"
                    style={{ color: 'var(--primary)' }}
                  >
                    {c.articleTitle}
                  </button>
                  <p className="mt-1.5 text-sm">{c.body}</p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>{c.createdAt}</p>
                </div>
                <button type="button" onClick={() => onDeleteComment(c.id)} className="p-1.5 opacity-60 hover:opacity-100">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
