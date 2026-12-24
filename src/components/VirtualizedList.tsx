import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Article } from '../types';
import { ArticleCard } from './HomeView';

interface VirtualizedWindowListProps<T> {
  items: readonly T[];
  estimateSize: number;
  gap?: number;
  overscan?: number;
  virtualizeThreshold?: number;
  getItemKey: (item: T, index: number) => string | number;
  renderItem: (item: T, index: number) => React.ReactNode;
  className?: string;
  ariaLabel?: string;
}

/** Binary search: returns first index whose end offset >= target */
function findStartIndex(offsets: Float64Array, count: number, target: number): number {
  let low = 0;
  let high = count - 1;
  while (low <= high) {
    const mid = (low + high) >>> 1;
    if (offsets[mid + 1] <= target) {
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return Math.max(0, Math.min(count - 1, low));
}

/**
 * Zero-dependency window-scroll virtualized list with dynamic ResizeObserver height
 * measurement, O(log n) binary-search range lookup, rAF-throttled scroll tracking,
 * and GPU-composited translate3d positioning.
 */
function VirtualizedWindowListInner<T>({
  items,
  estimateSize,
  gap = 0,
  overscan = 4,
  virtualizeThreshold = 6,
  getItemKey,
  renderItem,
  className = '',
  ariaLabel,
}: VirtualizedWindowListProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const measuredRef = useRef<Map<string | number, number>>(new Map());
  const nodeMapRef = useRef<Map<Element, string | number>>(new Map());
  const observerRef = useRef<ResizeObserver | null>(null);
  const measureRafRef = useRef<number>(0);

  const [measureVersion, setMeasureVersion] = useState(0);
  const [range, setRange] = useState<{ start: number; end: number }>({
    start: 0,
    end: Math.min(items.length - 1, overscan * 2 + 6),
  });

  const shouldVirtualize = items.length > virtualizeThreshold;

  // Build cumulative offset table (length = items.length + 1)
  const { offsets, totalHeight } = useMemo(() => {
    const n = items.length;
    const arr = new Float64Array(n + 1);
    let cursor = 0;
    const heights = measuredRef.current;
    for (let i = 0; i < n; i++) {
      const key = getItemKey(items[i], i);
      const h = heights.get(key) ?? estimateSize;
      arr[i] = cursor;
      cursor += h + (i < n - 1 ? gap : 0);
    }
    arr[n] = cursor;
    return { offsets: arr, totalHeight: cursor };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, estimateSize, gap, getItemKey, measureVersion]);

  const offsetsRef = useRef(offsets);
  offsetsRef.current = offsets;
  const countRef = useRef(items.length);
  countRef.current = items.length;

  // Single shared ResizeObserver batched via rAF so measuring a burst causes 1 render
  useEffect(() => {
    if (!shouldVirtualize || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver((entries) => {
      let changed = false;
      for (const entry of entries) {
        const key = nodeMapRef.current.get(entry.target);
        if (key === undefined) continue;
        const borderBox = entry.borderBoxSize?.[0];
        const nextHeight = borderBox ? Math.ceil(borderBox.blockSize) : Math.ceil(entry.contentRect.height);
        if (nextHeight <= 0) continue;
        const prev = measuredRef.current.get(key);
        if (prev === undefined || Math.abs(prev - nextHeight) >= 1) {
          measuredRef.current.set(key, nextHeight);
          changed = true;
        }
      }
      if (changed && !measureRafRef.current) {
        measureRafRef.current = window.requestAnimationFrame(() => {
          measureRafRef.current = 0;
          setMeasureVersion((v) => v + 1);
        });
      }
    });
    observerRef.current = ro;
    nodeMapRef.current.forEach((_key, el) => ro.observe(el));
    return () => {
      if (measureRafRef.current) {
        window.cancelAnimationFrame(measureRafRef.current);
        measureRafRef.current = 0;
      }
      ro.disconnect();
      observerRef.current = null;
    };
  }, [shouldVirtualize]);

  // Ref factory for measuring individual mounted row nodes
  const refCallbacksRef = useRef<Map<string | number, (el: HTMLDivElement | null) => void>>(new Map());
  const getMeasureRef = useCallback((key: string | number) => {
    const existing = refCallbacksRef.current.get(key);
    if (existing) return existing;
    const cb = (el: HTMLDivElement | null) => {
      const ro = observerRef.current;
      // Clean up any previous node mapped to this key
      for (const [node, k] of nodeMapRef.current.entries()) {
        if (k === key && node !== el) {
          ro?.unobserve(node);
          nodeMapRef.current.delete(node);
        }
      }
      if (el) {
        nodeMapRef.current.set(el, key);
        ro?.observe(el);
      }
    };
    refCallbacksRef.current.set(key, cb);
    return cb;
  }, []);

  // Recompute visible slice on window scroll & resize (rAF-throttled, single container rect read)
  useEffect(() => {
    if (!shouldVirtualize) return;
    let rafId = 0;

    const computeRange = () => {
      rafId = 0;
      const el = containerRef.current;
      const count = countRef.current;
      if (!el || count === 0) return;

      const rect = el.getBoundingClientRect();
      const viewportH = window.innerHeight;
      const viewTop = -rect.top;
      const viewBottom = viewTop + viewportH;

      const arr = offsetsRef.current;
      const firstVisible = findStartIndex(arr, count, viewTop);
      let lastVisible = firstVisible;
      while (lastVisible < count - 1 && arr[lastVisible] < viewBottom) {
        lastVisible++;
      }

      const nextStart = Math.max(0, firstVisible - overscan);
      const nextEnd = Math.min(count - 1, lastVisible + overscan);
      setRange((prev) =>
        prev.start === nextStart && prev.end === nextEnd ? prev : { start: nextStart, end: nextEnd }
      );
    };

    const schedule = () => {
      if (!rafId) rafId = window.requestAnimationFrame(computeRange);
    };

    computeRange();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [shouldVirtualize, overscan, items.length, measureVersion]);

  if (!shouldVirtualize) {
    return (
      <div
        className={className}
        style={gap > 0 ? { display: 'flex', flexDirection: 'column', gap: `${gap}px` } : undefined}
        aria-label={ariaLabel}
      >
        {items.map((item, idx) => (
          <div key={getItemKey(item, idx)}>{renderItem(item, idx)}</div>
        ))}
      </div>
    );
  }

  const safeStart = Math.max(0, Math.min(items.length - 1, range.start));
  const safeEnd = Math.max(safeStart, Math.min(items.length - 1, range.end));

  const visibleNodes: React.ReactNode[] = [];
  for (let i = safeStart; i <= safeEnd; i++) {
    const item = items[i];
    const key = getItemKey(item, i);
    const top = offsets[i] ?? 0;
    visibleNodes.push(
      <div
        key={key}
        ref={getMeasureRef(key)}
        data-virtual-index={i}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          transform: `translate3d(0, ${top}px, 0)`,
          contain: 'layout style',
        }}
      >
        {renderItem(item, i)}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={className}
      aria-label={ariaLabel}
      data-virtualized="true"
      style={{
        position: 'relative',
        width: '100%',
        height: `${totalHeight}px`,
      }}
    >
      {visibleNodes}
    </div>
  );
}

export const VirtualizedWindowList = React.memo(
  VirtualizedWindowListInner
) as typeof VirtualizedWindowListInner;

/**
 * Matches Tailwind responsive column breakpoints without polling resize events.
 */
export function useResponsiveColumns(defaultCols = 1, smCols = 2, mdCols = 2): number {
  const getCols = useCallback(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return defaultCols;
    if (window.matchMedia('(min-width: 768px)').matches) return mdCols;
    if (window.matchMedia('(min-width: 640px)').matches) return smCols;
    return defaultCols;
  }, [defaultCols, smCols, mdCols]);

  const [cols, setCols] = useState<number>(getCols);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mqSm = window.matchMedia('(min-width: 640px)');
    const mqMd = window.matchMedia('(min-width: 768px)');
    const update = () => setCols(getCols());
    update();
    mqSm.addEventListener('change', update);
    mqMd.addEventListener('change', update);
    return () => {
      mqSm.removeEventListener('change', update);
      mqMd.removeEventListener('change', update);
    };
  }, [getCols]);

  return cols;
}

interface VirtualizedArticleGridProps {
  articles: Article[];
  mdCols?: 2 | 3;
  estimateRowHeight?: number;
  rowGap?: number;
  overscanRows?: number;
  virtualizeRowThreshold?: number;
  isBookmarked: (itemId: string) => boolean;
  onOpenArticle: (articleId: string) => void;
  onOpenCategory: (category: string) => void;
  onOpenAuthor: (authorId: string) => void;
  onToggleSave: (article: Article) => void;
}

/**
 * Virtualized responsive multi-column article archive grid.
 * Renders only rows near the viewport while keeping exact scrollbar height & grid alignment.
 */
export const VirtualizedArticleGrid: React.FC<VirtualizedArticleGridProps> = React.memo(({
  articles,
  mdCols = 2,
  estimateRowHeight = 420,
  rowGap = 32,
  overscanRows = 3,
  virtualizeRowThreshold = 3,
  isBookmarked,
  onOpenArticle,
  onOpenCategory,
  onOpenAuthor,
  onToggleSave,
}) => {
  const cols = useResponsiveColumns(1, 2, mdCols);

  const rows = useMemo(() => {
    const out: Article[][] = [];
    for (let i = 0; i < articles.length; i += cols) {
      out.push(articles.slice(i, i + cols));
    }
    return out;
  }, [articles, cols]);

  const getRowKey = useCallback((row: Article[]) => row.map((a) => a.id).join('|'), []);

  const gridColsClass =
    mdCols === 3 ? 'grid gap-8 sm:grid-cols-2 md:grid-cols-3' : 'grid gap-8 sm:grid-cols-2';

  const renderRow = useCallback(
    (row: Article[]) => (
      <div className={gridColsClass}>
        {row.map((a) => (
          <ArticleCard
            key={a.id}
            article={a}
            saved={isBookmarked(a.id)}
            onOpen={() => onOpenArticle(a.id)}
            onOpenCategory={() => onOpenCategory(a.category)}
            onOpenAuthor={() => onOpenAuthor(a.authorId)}
            onToggleSave={() => onToggleSave(a)}
          />
        ))}
      </div>
    ),
    [gridColsClass, isBookmarked, onOpenArticle, onOpenCategory, onOpenAuthor, onToggleSave]
  );

  return (
    <VirtualizedWindowList
      items={rows}
      estimateSize={estimateRowHeight}
      gap={rowGap}
      overscan={overscanRows}
      virtualizeThreshold={virtualizeRowThreshold}
      getItemKey={getRowKey}
      renderItem={renderRow}
      ariaLabel="আর্কাইভ লেখা তালিকা"
    />
  );
});
VirtualizedArticleGrid.displayName = 'VirtualizedArticleGrid';
