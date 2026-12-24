import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bookmark,
  ChevronDown,
  History,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
  User,
  X,
} from 'lucide-react';
import { CategoryInfo, InAppNotification, PageRoute, UserProfile } from '../types';
import { toBnNum } from '../utils/helpers';

interface HeaderProps {
  siteName: string;
  route: PageRoute;
  categories: CategoryInfo[];
  user: UserProfile | null;
  isAdmin: boolean;
  notifications: InAppNotification[];
  onMarkNotificationRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigate: (route: PageRoute) => void;
  onLogoOrHomeClick?: () => void;
  onOpenSearch: () => void;
  onOpenReaderSettings: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
  isDarkMode?: boolean;
  onToggleDarkMode?: () => void;
}

export const Header: React.FC<HeaderProps> = React.memo(({
  siteName,
  route,
  categories,
  user,
  isAdmin,
  notifications,
  onMarkNotificationRead,
  onMarkAllRead,
  onNavigate,
  onLogoOrHomeClick,
  onOpenSearch,
  onOpenReaderSettings,
  onSignIn,
  onSignOut,
  isDarkMode,
  onToggleDarkMode,
}) => {
  const [listsOpen, setListsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const listsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const unreadCount = useMemo(
    () => notifications.reduce((acc, n) => (n.read ? acc : acc + 1), 0),
    [notifications]
  );

  useEffect(() => {
    if (!listsOpen && !profileOpen && !notifOpen) return;
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (listsOpen && listsRef.current && !listsRef.current.contains(target)) {
        setListsOpen(false);
      }
      if (profileOpen && profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
      if (notifOpen && notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [listsOpen, profileOpen, notifOpen]);

  const navItems: { label: string; route: PageRoute; active: boolean }[] = [
    { label: 'মূলপাতা', route: { view: 'home' }, active: route.view === 'home' },
    { label: 'মিডিয়া', route: { view: 'media' }, active: route.view === 'media' },
    { label: 'ইতিহাস', route: { view: 'history' }, active: route.view === 'history' },
    { label: 'সিরিজ', route: { view: 'series' }, active: route.view === 'series' || route.view === 'series-detail' },
    { label: 'কবিতা', route: { view: 'poems' }, active: route.view === 'poems' },
  ];

  const secondaryLinks: { label: string; route: PageRoute }[] = [
    { label: 'সব তালিকা', route: { view: 'lists' } },
    { label: 'দেওয়াল চিত্র', route: { view: 'wall' } },
    { label: 'ছড়ানো মুক্তা', route: { view: 'pearls' } },
    { label: 'রামাদান', route: { view: 'ramadan' } },
    { label: 'প্যারেন্টিং', route: { view: 'parenting' } },
    { label: 'লেখক তালিকা', route: { view: 'writers' } },
  ];

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md gpu-layer no-print"
      style={{
        backgroundColor: 'var(--header-bg)',
        borderColor: 'var(--border)',
      }}
    >
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-8">
        {/* Zone 1: Brand wordmark */}
        <button
          type="button"
          onClick={() => {
            if (onLogoOrHomeClick) {
              onLogoOrHomeClick();
            } else {
              onNavigate({ view: 'home' });
            }
            setMobileOpen(false);
          }}
          className="flex items-center gap-2 whitespace-nowrap shrink-0"
          aria-label={siteName}
        >
          <span
            className="flex h-8 w-8 items-center justify-center rounded-md font-editorial text-lg font-bold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            অ
          </span>
          <span className="font-editorial text-xl font-bold tracking-tight" style={{ color: '#1E6B47' }}>
            {siteName}
          </span>
        </button>

        {/* Zone 2: Primary Desktop Navigation */}
        <nav className="hidden lg:flex items-center gap-6 text-[15px]" aria-label="প্রধান মেনু">
          {navItems.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                if (item.route.view === 'home' && onLogoOrHomeClick) {
                  onLogoOrHomeClick();
                } else {
                  onNavigate(item.route);
                }
              }}
              className="relative py-1 whitespace-nowrap shrink-0 transition-colors hover:opacity-100"
              style={{
                color: item.active ? 'var(--primary)' : 'var(--text)',
                fontWeight: item.active ? 600 : 400,
              }}
            >
              {item.label}
              {item.active && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full"
                  style={{ backgroundColor: 'var(--primary)' }}
                />
              )}
            </button>
          ))}

          {/* Lists Dropdown */}
          <div className="relative" ref={listsRef}>
            <button
              type="button"
              onClick={() => setListsOpen((v) => !v)}
              className="flex items-center gap-1 py-1 whitespace-nowrap shrink-0 transition-colors"
              style={{
                color: ['lists', 'wall', 'pearls', 'ramadan', 'parenting', 'writers', 'writer', 'category'].includes(
                  route.view
                )
                  ? 'var(--primary)'
                  : 'var(--text)',
              }}
              aria-expanded={listsOpen}
            >
              তালিকাসমূহ
              <ChevronDown className={`h-4 w-4 transition-transform ${listsOpen ? 'rotate-180' : ''}`} />
            </button>

            {listsOpen && (
              <div
                className="animate-fade absolute left-1/2 top-full mt-3 w-[440px] -translate-x-1/2 rounded-lg border p-5 shadow-xl"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <p className="mb-2.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      বিভাগ ও সংগ্রহ
                    </p>
                    <ul className="space-y-1.5 text-sm">
                      {secondaryLinks.map((link) => (
                        <li key={link.label}>
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate(link.route);
                              setListsOpen(false);
                            }}
                            className="w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-muted)]"
                            style={{ color: 'var(--text)' }}
                          >
                            {link.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="mb-2.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      জনপ্রিয় ক্যাটাগরি
                    </p>
                    <ul className="max-h-56 space-y-1 overflow-y-auto scroll-contain text-sm">
                      {categories.slice(0, 8).map((cat) => (
                        <li key={cat.id}>
                          <button
                            type="button"
                            onClick={() => {
                              onNavigate({ view: 'category', category: cat.name });
                              setListsOpen(false);
                            }}
                            className="w-full rounded px-2 py-1.5 text-left transition-colors hover:bg-[var(--surface-muted)]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {cat.name}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Contact (যোগাযোগ) directly to the right of Lists dropdown */}
          <button
            type="button"
            onClick={() => onNavigate({ view: 'contact' })}
            className="relative py-1 whitespace-nowrap shrink-0 transition-colors hover:opacity-100"
            style={{
              color: route.view === 'contact' ? 'var(--primary)' : 'var(--text)',
              fontWeight: route.view === 'contact' ? 600 : 400,
            }}
          >
            যোগাযোগ
            {route.view === 'contact' && (
              <span
                className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full"
                style={{ backgroundColor: 'var(--primary)' }}
              />
            )}
          </button>
        </nav>

        {/* Zone 3: Utility Controls (Search, Aa, Profile, Mobile Menu) */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="অনুসন্ধান"
            className="flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-muted)]"
            style={{ color: 'var(--text)' }}
          >
            <Search className="h-[18px] w-[18px]" />
          </button>

          {/* Inline Notification Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => setNotifOpen((v) => !v)}
              aria-label="বিজ্ঞপ্তি"
              className="relative flex h-9 w-9 items-center justify-center rounded-md transition-colors hover:bg-[var(--surface-muted)]"
              style={{ color: 'var(--text)' }}
            >
              <Bell className="h-[18px] w-[18px]" />
              {unreadCount > 0 && (
                <span
                  className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  {toBnNum(unreadCount)}
                </span>
              )}
            </button>
            {notifOpen && (
              <div
                className="animate-fade absolute right-0 top-full mt-2.5 w-72 sm:w-80 rounded-lg border shadow-xl overflow-hidden"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div
                  className="flex items-center justify-between border-b px-4 py-2.5"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <span className="text-xs font-semibold">বিজ্ঞপ্তি</span>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="text-[11px] hover:underline"
                      style={{ color: 'var(--primary)' }}
                    >
                      সব পঠিত চিহ্নিত করুন
                    </button>
                  )}
                </div>
                <div className="max-h-72 overflow-y-auto scroll-contain divide-y" style={{ borderColor: 'var(--border)' }}>
                  {notifications.length === 0 ? (
                    <p className="px-4 py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      কোনো নতুন বিজ্ঞপ্তি নেই।
                    </p>
                  ) : (
                    notifications.slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          onMarkNotificationRead(n.id);
                          if (n.articleId) onNavigate({ view: 'article', articleId: n.articleId });
                          setNotifOpen(false);
                        }}
                        className="w-full px-4 py-3 text-left transition-colors hover:bg-[var(--surface-muted)]"
                        style={{
                          backgroundColor: n.read ? 'transparent' : 'var(--badge-bg)',
                        }}
                      >
                        <p className="text-xs font-semibold" style={{ color: 'var(--text)' }}>
                          {n.title}
                        </p>
                        <p className="mt-0.5 text-xs line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                          {n.message}
                        </p>
                        <p className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {n.createdAt}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenReaderSettings}
            aria-label="রিডার সেটিংস"
            className="flex h-9 items-center justify-center rounded-md px-2.5 text-sm font-semibold transition-colors hover:bg-[var(--surface-muted)] whitespace-nowrap shrink-0"
            style={{
              color: 'var(--text)',
              border: '1px solid var(--border)',
            }}
          >
            Aa
          </button>

          {onToggleDarkMode && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={isDarkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
              title={isDarkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
              className="flex h-9 w-9 items-center justify-center rounded-md border transition-colors hover:bg-[var(--surface-muted)] shrink-0"
              style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
            >
              {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          )}

          {/* Profile Menu */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => setProfileOpen((v) => !v)}
              aria-label="প্রোফাইল মেনু"
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border transition-colors hover:opacity-90"
              style={{
                borderColor: 'var(--border)',
                backgroundColor: user ? 'var(--primary)' : 'var(--surface-muted)',
                color: user ? 'var(--primary-ink)' : 'var(--text)',
              }}
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : user ? (
                <span className="text-xs font-bold">{user.displayName.slice(0, 1)}</span>
              ) : (
                <User className="h-[18px] w-[18px]" />
              )}
            </button>

            {profileOpen && (
              <div
                className="animate-fade absolute right-0 top-full mt-2.5 w-64 rounded-lg border p-2 shadow-xl"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--border)',
                }}
              >
                {user ? (
                  <>
                    <div className="border-b px-3 py-2.5 mb-1.5" style={{ borderColor: 'var(--border)' }}>
                      <p className="truncate text-sm font-semibold" style={{ color: 'var(--text)' }}>
                        {user.displayName}
                      </p>
                      <p className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                        {user.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate({ view: 'profile', tab: 'overview' });
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-muted)]"
                      style={{ color: 'var(--text)' }}
                    >
                      <Settings className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                      প্রোফাইল সেটিংস
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate({ view: 'profile', tab: 'saved' });
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-muted)]"
                      style={{ color: 'var(--text)' }}
                    >
                      <Bookmark className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                      সংরক্ষিত লেখা
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate({ view: 'profile', tab: 'comments' });
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-muted)]"
                      style={{ color: 'var(--text)' }}
                    >
                      <MessageSquare className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                      আমার মন্তব্য
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate({ view: 'profile', tab: 'history' });
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-muted)]"
                      style={{ color: 'var(--text)' }}
                    >
                      <History className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                      পড়ার ইতিহাস
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate({ view: 'admin' });
                          setProfileOpen(false);
                        }}
                        className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-muted)]"
                        style={{ color: 'var(--primary)' }}
                      >
                        <Shield className="h-4 w-4" />
                        অ্যাডমিন ড্যাশবোর্ড
                      </button>
                    )}
                    <div className="my-1 border-t" style={{ borderColor: 'var(--border)' }} />
                    <button
                      type="button"
                      onClick={() => {
                        onSignOut();
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-sm hover:bg-[var(--surface-muted)]"
                      style={{ color: '#B44332' }}
                    >
                      <LogOut className="h-4 w-4" />
                      সাইন আউট
                    </button>
                  </>
                ) : (
                  <div className="p-2 space-y-2">
                    <p className="text-xs px-1" style={{ color: 'var(--text-muted)' }}>
                      বুকমার্ক, মন্তব্য ও পড়ার ইতিহাস সিঙ্ক করতে সাইন ইন করুন।
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        onSignIn();
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center justify-center gap-2 rounded-full px-3 py-2 text-sm font-semibold transition-colors hover:opacity-90"
                      style={{ backgroundColor: '#2e6b54', color: '#ffffff' }}
                    >
                      <LogIn className="h-4 w-4" />
                      Sign in
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate({ view: 'profile', tab: 'saved' });
                        setProfileOpen(false);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-sm hover:bg-[var(--surface-muted)]"
                      style={{ color: 'var(--text)' }}
                    >
                      <Bookmark className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
                      সংরক্ষিত তালিকা দেখুন
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="মেনু"
            className="flex lg:hidden h-9 w-9 items-center justify-center rounded-md hover:bg-[var(--surface-muted)]"
            style={{ color: 'var(--text)' }}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="lg:hidden border-t px-4 py-4 animate-fade"
          style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
        >
          <div className="grid grid-cols-2 gap-1.5 text-sm">
            {[
              ...navItems,
              ...secondaryLinks.map((l) => ({ ...l, active: false })),
              { label: 'যোগাযোগ', route: { view: 'contact' } as PageRoute, active: route.view === 'contact' },
            ].map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => {
                  if (link.route.view === 'home' && onLogoOrHomeClick) {
                    onLogoOrHomeClick();
                  } else {
                    onNavigate(link.route);
                  }
                  setMobileOpen(false);
                }}
                className="rounded-md px-3 py-2.5 text-left transition-colors hover:bg-[var(--surface-muted)]"
                style={{
                  color: link.active ? 'var(--primary)' : 'var(--text)',
                  fontWeight: link.active ? 600 : 400,
                }}
              >
                {link.label}
              </button>
            ))}
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                onNavigate({ view: 'admin' });
                setMobileOpen(false);
              }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border px-3 py-2 text-sm font-medium"
              style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}
            >
              <Shield className="h-4 w-4" />
              অ্যাডমিন ড্যাশবোর্ড
            </button>
          )}
        </div>
      )}
    </header>
  );
});
Header.displayName = 'Header';
