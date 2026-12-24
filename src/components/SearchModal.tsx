import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, CornerDownLeft, Search, X } from 'lucide-react';
import {
  Article,
  Author,
  PageRoute,
  Pearl,
  Poem,
  Series,
  WallImage,
} from '../types';
import { normalizeSearchText, toBnNum } from '../utils/helpers';

interface SearchModalProps {
  open: boolean;
  articles: Article[];
  poems: Poem[];
  pearls: Pearl[];
  seriesList: Series[];
  wallImages: WallImage[];
  authors: Author[];
  onClose: () => void;
  onNavigate: (route: PageRoute) => void;
}

const RECENT_KEY = 'opekkha_recent_searches';

type FilterType = 'all' | 'article' | 'poem' | 'pearl' | 'series' | 'author' | 'wall';

interface SearchResultItem {
  id: string;
  type: Exclude<FilterType, 'all'>;
  typeLabel: string;
  category?: string;
  title: string;
  meta: string;
  route: PageRoute;
}

export const SearchModal: React.FC<SearchModalProps> = React.memo(({
  open,
  articles,
  poems,
  pearls,
  seriesList,
  wallImages,
  authors,
  onClose,
  onNavigate,
}) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<FilterType>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    } catch {
      return [];
    }
  });
  const inputRef = useRef<HTMLInputElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    articles.filter((a) => a.status === 'published').forEach((a) => {
      if (a.category) set.add(a.category);
    });
    seriesList.forEach((s) => {
      if (s.category) set.add(s.category);
    });
    return Array.from(set).sort();
  }, [articles, seriesList]);

  const saveRecent = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const next = [clean, ...recent.filter((r) => r !== clean)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const clearRecent = () => {
    setRecent([]);
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch {
      // ignore
    }
  };

  const results = useMemo(() => {
    const q = normalizeSearchText(query);
    const items: SearchResultItem[] = [];

    articles
      .filter((a) => a.status === 'published')
      .forEach((a) => {
        const hay = normalizeSearchText(`${a.title} ${a.subtitle} ${a.category} ${a.authorName} ${a.tags.join(' ')}`);
        if (!q || hay.includes(q)) {
          items.push({
            id: `a-${a.id}`,
            type: 'article',
            typeLabel: 'প্রবন্ধ',
            category: a.category,
            title: a.title,
            meta: `${a.category} · ${a.authorName}`,
            route: { view: 'article', articleId: a.id },
          });
        }
      });

    poems
      .filter((p) => p.status === 'published')
      .forEach((p) => {
        const hay = normalizeSearchText(`${p.title} ${p.stanzas} ${p.authorName} ${p.theme}`);
        if (!q || hay.includes(q)) {
          items.push({
            id: `p-${p.id}`,
            type: 'poem',
            typeLabel: 'কবিতা',
            category: p.theme,
            title: p.title,
            meta: `${p.theme} · ${p.authorName}`,
            route: { view: 'poems' },
          });
        }
      });

    seriesList.forEach((s) => {
      const hay = normalizeSearchText(`${s.title} ${s.description} ${s.category} ${s.authorName}`);
      if (!q || hay.includes(q)) {
        items.push({
          id: `s-${s.id}`,
          type: 'series',
          typeLabel: 'সিরিজ',
          category: s.category,
          title: s.title,
          meta: `${toBnNum(s.episodes.length)} পর্ব · ${s.authorName}`,
          route: { view: 'series-detail', seriesId: s.id },
        });
      }
    });

    pearls
      .filter((p) => p.status === 'published')
      .forEach((p) => {
        const hay = normalizeSearchText(`${p.text} ${p.source} ${p.category}`);
        if (!q || hay.includes(q)) {
          items.push({
            id: `pr-${p.id}`,
            type: 'pearl',
            typeLabel: 'ছড়ানো মুক্তা',
            category: p.category,
            title: p.text.slice(0, 72) + (p.text.length > 72 ? '…' : ''),
            meta: `${p.category} · ${p.source}`,
            route: { view: 'pearls' },
          });
        }
      });

    wallImages.forEach((w) => {
      const hay = normalizeSearchText(`${w.title} ${w.quote} ${w.category}`);
      if (!q || hay.includes(q)) {
        items.push({
          id: `w-${w.id}`,
          type: 'wall',
          typeLabel: 'দেওয়াল চিত্র',
          category: w.category,
          title: w.title,
          meta: w.category,
          route: { view: 'wall' },
        });
      }
    });

    authors.forEach((au) => {
      const hay = normalizeSearchText(`${au.name} ${au.bio} ${au.role}`);
      if (!q || hay.includes(q)) {
        items.push({
          id: `au-${au.id}`,
          type: 'author',
          typeLabel: 'লেখক',
          title: au.name,
          meta: au.role,
          route: { view: 'writer', authorId: au.id },
        });
      }
    });

    const byType = filterType === 'all' ? items : items.filter((it) => it.type === filterType);
    const byCategory =
      selectedCategory === 'all'
        ? byType
        : byType.filter((it) => it.category === selectedCategory);

    return byCategory.slice(0, 20);
  }, [query, filterType, selectedCategory, articles, poems, pearls, seriesList, wallImages, authors]);

  // Keep activeIndex in bounds when filters/query change
  useEffect(() => {
    setActiveIndex(0);
  }, [query, filterType, selectedCategory]);

  // Scroll highlighted result into view on arrow-key navigation
  useEffect(() => {
    if (!open) return;
    itemRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const openResult = (item: SearchResultItem) => {
    saveRecent(query);
    onNavigate(item.route);
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev - 1 + results.length) % results.length);
      }
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      openResult(results[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  if (!open) return null;

  const filters: { id: FilterType; label: string }[] = [
    { id: 'all', label: 'সব' },
    { id: 'article', label: 'প্রবন্ধ' },
    { id: 'series', label: 'সিরিজ' },
    { id: 'poem', label: 'কবিতা' },
    { id: 'pearl', label: 'মুক্তা' },
    { id: 'author', label: 'লেখক' },
    { id: 'wall', label: 'দেওয়াল চিত্র' },
  ];

  const showCategoryChips =
    categories.length > 0 && (filterType === 'all' || filterType === 'article' || filterType === 'series');

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24 no-print"
      onKeyDown={handleKeyDown}
    >
      <div className="absolute inset-0 bg-black/45" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-label="অনুসন্ধান"
        className="relative z-10 w-full max-w-2xl overflow-hidden rounded-2xl border shadow-2xl animate-fade"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        {/* Input Row */}
        <div
          className="flex items-center gap-3 border-b px-4 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <Search className="h-5 w-5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="বাংলা বা ইংরেজিতে লেখা, লেখক, কবিতা বা সিরিজ খুঁজুন..."
            className="w-full bg-transparent text-base outline-none"
            style={{ color: 'var(--text)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="text-xs font-medium px-2 py-0.5 rounded hover:bg-[var(--surface-muted)]"
              style={{ color: 'var(--text-muted)' }}
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="বন্ধ করুন"
            className="flex h-8 w-8 items-center justify-center rounded-md hover:bg-[var(--surface-muted)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content Type Filter Tabs */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2.5"
          style={{ borderColor: 'var(--border)' }}
        >
          {filters.map((f) => {
            const active = filterType === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilterType(f.id);
                  if (f.id !== 'all' && f.id !== 'article' && f.id !== 'series') {
                    setSelectedCategory('all');
                  }
                }}
                className="rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
                style={{
                  backgroundColor: active ? 'var(--primary)' : 'var(--surface-muted)',
                  color: active ? 'var(--primary-ink)' : 'var(--text-muted)',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {/* Category Filter Chips */}
        {showCategoryChips && (
          <div
            className="flex items-center gap-1.5 overflow-x-auto border-b px-4 py-2"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg-primary)' }}
          >
            <span className="text-[11px] font-medium mr-1 shrink-0" style={{ color: 'var(--text-muted)' }}>
              Category:
            </span>
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors"
              style={{
                borderColor: selectedCategory === 'all' ? 'var(--primary)' : 'var(--border)',
                backgroundColor: selectedCategory === 'all' ? 'var(--badge-bg)' : 'transparent',
                color: selectedCategory === 'all' ? 'var(--primary)' : 'var(--text-muted)',
              }}
            >
              All
            </button>
            {categories.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(active ? 'all' : cat)}
                  className="rounded-full border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors"
                  style={{
                    borderColor: active ? 'var(--primary)' : 'var(--border)',
                    backgroundColor: active ? 'var(--badge-bg)' : 'transparent',
                    color: active ? 'var(--primary)' : 'var(--text-muted)',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}

        {/* Recent Searches */}
        {!query && recent.length > 0 && (
          <div className="border-b px-4 py-3" style={{ borderColor: 'var(--border)' }}>
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Clock className="h-3.5 w-3.5" />
                সাম্প্রতিক অনুসন্ধান
              </p>
              <button
                type="button"
                onClick={clearRecent}
                className="text-[11px] hover:underline"
                style={{ color: 'var(--text-muted)' }}
              >
                Clear history
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recent.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setQuery(r)}
                  className="rounded-md border px-2.5 py-1 text-xs hover:bg-[var(--surface-muted)]"
                  style={{ borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Results */}
        <div className="max-h-[50vh] overflow-y-auto p-2.5">
          {results.length === 0 ? (
            <p className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              {query
                ? `“${query}” সম্পর্কিত কোনো ফলাফল পাওয়া যায়নি।`
                : 'নির্বাচিত বিভাগে কোনো ফলাফল পাওয়া যায়নি।'}
            </p>
          ) : (
            <ul className="space-y-1" role="listbox">
              {results.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <li key={item.id} role="option" aria-selected={isActive}>
                    <button
                      ref={(el) => {
                        itemRefs.current[idx] = el;
                      }}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => openResult(item)}
                      className="flex w-full items-center justify-between gap-4 rounded-xl px-3.5 py-2.5 text-left transition-colors"
                      style={{
                        backgroundColor: isActive ? 'var(--badge-bg)' : 'transparent',
                      }}
                    >
                      <div className="min-w-0">
                        <p
                          className="truncate text-sm font-medium"
                          style={{ color: isActive ? 'var(--primary)' : 'var(--text)' }}
                        >
                          {item.title}
                        </p>
                        <p className="truncate text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {item.typeLabel} · {item.meta}
                        </p>
                      </div>
                      {isActive && (
                        <CornerDownLeft
                          className="h-4 w-4 shrink-0 opacity-75"
                          style={{ color: 'var(--primary)' }}
                        />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Keyboard Hint Footer */}
        <div
          className="flex items-center justify-between border-t px-4 py-2 text-[11px]"
          style={{ borderColor: 'var(--border)', color: 'var(--text-muted)', backgroundColor: 'var(--bg-primary)' }}
        >
          <span>{toBnNum(results.length)} results</span>
          <span className="hidden sm:inline">↑↓ Navigate · Enter Open · Esc Close</span>
        </div>
      </div>
    </div>
  );
});
SearchModal.displayName = 'SearchModal';
