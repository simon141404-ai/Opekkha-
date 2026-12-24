import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookDown,
  Bookmark,
  Copy,
  Download,
  FileDown,
  Headphones,
  Loader2,
  Play,
  Send,
  Share2,
} from 'lucide-react';
import {
  Article,
  AudioTrack,
  Author,
  BookmarkItemType,
  CategoryInfo,
  PageRoute,
  Pearl,
  Poem,
  Series,
  WallImage,
} from '../types';
import { formatBengaliYear, formatDuration, toBnNum } from '../utils/helpers';
import { ArticleCard } from './HomeView';
import { WallPosterCard } from './WallPoster';
import { SeriesAudioCard } from './SeriesAudioCard';
import { VirtualizedArticleGrid } from './VirtualizedList';

interface ArchivesViewProps {
  route: PageRoute;
  articles: Article[];
  poems: Poem[];
  pearls: Pearl[];
  wallImages: WallImage[];
  seriesList: Series[];
  authors: Author[];
  categories: CategoryInfo[];
  siteName: string;
  isBookmarked: (itemId: string) => boolean;
  onToggleBookmark: (item: { itemId: string; itemType: BookmarkItemType; title: string; subtitle?: string }) => void;
  onNavigate: (route: PageRoute) => void;
  onPlaySeries: (series: Series, episodeIdx?: number) => void;
  onDownloadPoster: (poster: WallImage) => void;
  onDownloadPearl: (pearl: Pearl) => void;
  onExportPoemPdf: (poem: Poem) => void;
  onShareText: (title: string, text: string) => void;
  onCopyText: (text: string) => void;
  onSubmitContact: (payload: { name: string; email: string; subject: string; message: string }) => void;
  onExportSeriesEpub?: (series: Series) => Promise<void>;
  audioTrack?: AudioTrack | null;
  isPlaying?: boolean;
  audioTime?: number;
  audioDuration?: number;
  playbackRate?: number;
  sleepMinutes?: number | null;
  sleepAtEnd?: boolean;
  onToggleAudioPlay?: () => void;
  onAudioSeek?: (sec: number) => void;
  onAudioSkip?: (deltaSec: number) => void;
  onRateChange?: (rate: number) => void;
  onSleepChange?: (mins: number | null) => void;
  onToggleSleepAtEnd?: () => void;
}

export const ArchivesView: React.FC<ArchivesViewProps> = React.memo(({
  route,
  articles,
  poems,
  pearls,
  wallImages,
  seriesList,
  authors,
  categories,
  siteName,
  isBookmarked,
  onToggleBookmark,
  onNavigate,
  onPlaySeries,
  onDownloadPoster,
  onDownloadPearl,
  onExportPoemPdf,
  onShareText,
  onCopyText,
  onSubmitContact,
  onExportSeriesEpub,
  audioTrack = null,
  isPlaying = false,
  audioTime = 0,
  audioDuration = 0,
  playbackRate = 1,
  sleepMinutes = null,
  sleepAtEnd = false,
  onToggleAudioPlay,
  onAudioSeek,
  onAudioSkip,
  onRateChange,
  onSleepChange,
  onToggleSleepAtEnd,
}) => {
  const [sortBy, setSortBy] = useState<'latest' | 'oldest' | 'views'>('latest');
  const [contactForm, setContactForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactSent, setContactSent] = useState(false);
  const [exportingSeriesEpub, setExportingSeriesEpub] = useState(false);

  const publishedArticles = useMemo(
    () => articles.filter((a) => a.status === 'published'),
    [articles]
  );

  const sortArticles = (list: Article[]) => {
    const copy = [...list];
    if (sortBy === 'views') return copy.sort((a, b) => b.views - a.views);
    if (sortBy === 'oldest') return copy.reverse();
    return copy;
  };

  const handleOpenArticle = useCallback(
    (articleId: string) => onNavigate({ view: 'article', articleId }),
    [onNavigate]
  );
  const handleOpenCategory = useCallback(
    (category: string) => onNavigate({ view: 'category', category }),
    [onNavigate]
  );
  const handleOpenAuthor = useCallback(
    (authorId: string) => onNavigate({ view: 'writer', authorId }),
    [onNavigate]
  );
  const handleNoopAuthor = useCallback(() => {}, []);
  const handleToggleArticleSave = useCallback(
    (a: Article) =>
      onToggleBookmark({ itemId: a.id, itemType: 'article', title: a.title, subtitle: a.category }),
    [onToggleBookmark]
  );

  // Helper page header
  const PageHeader = ({ title, subtitle }: { title: string; subtitle: string }) => (
    <div className="mb-10 border-b pb-6" style={{ borderColor: 'var(--border)' }}>
      <h1 className="font-editorial text-3xl sm:text-4xl font-bold" style={{ color: 'var(--text)' }}>
        {title}
      </h1>
      <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        {subtitle}
      </p>
    </div>
  );

  // Extract the first Bengali grapheme cluster (handles conjuncts like প্র and matras like ফে, বি, ভা)
  const getBengaliMonogram = (name: string): string => {
    const trimmed = (name || '').trim();
    if (!trimmed) return 'অ';
    const intlObj = Intl as unknown as {
      Segmenter?: new (locale: string, opts: { granularity: string }) => {
        segment: (text: string) => Iterable<{ segment: string }>;
      };
    };
    if (intlObj?.Segmenter) {
      const segmenter = new intlObj.Segmenter('bn', { granularity: 'grapheme' });
      for (const part of segmenter.segment(trimmed)) {
        if (part.segment) return part.segment;
      }
    }
    const match = trimmed.match(/^[\u0980-\u09FF](?:\u09CD[\u0980-\u09FF])*[\u0981-\u0983\u09BE-\u09CC\u09D7]?/);
    return match ? match[0] : trimmed.charAt(0);
  };

  // Article Archive helper (History, Parenting, Ramadan, Category)
  const renderArticleGrid = (title: string, subtitle: string, list: Article[], activeCategory?: string) => {
    const sorted = sortArticles(list);
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b pb-5" style={{ borderColor: 'var(--border)' }}>
          <div>
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold">{title}</h1>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-muted)' }}>{subtitle}</p>
          </div>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'latest' | 'oldest' | 'views')}
            className="w-fit rounded-md border px-3 py-2 text-xs font-medium outline-none"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text)' }}
          >
            <option value="latest">সর্বশেষ প্রকাশিত</option>
            <option value="views">সর্বাধিক পঠিত</option>
            <option value="oldest">পুরোনো লেখা আগে</option>
          </select>
        </div>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_280px] items-start">
          <div>
            {sorted.length === 0 ? (
              <p className="py-16 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                এই বিভাগে এখনো কোনো লেখা প্রকাশিত হয়নি।
              </p>
            ) : (
              <VirtualizedArticleGrid
                articles={sorted}
                mdCols={2}
                estimateRowHeight={410}
                rowGap={32}
                overscanRows={3}
                virtualizeRowThreshold={3}
                isBookmarked={isBookmarked}
                onOpenArticle={handleOpenArticle}
                onOpenCategory={handleOpenCategory}
                onOpenAuthor={handleOpenAuthor}
                onToggleSave={handleToggleArticleSave}
              />
            )}
          </div>

          {/* Sticky Right-Sidebar Other Categories Widget */}
          <aside className="lg:sticky lg:top-24">
            <div
              className="rounded-[16px] border p-5"
              style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 className="text-[16px] font-bold" style={{ color: 'var(--text)' }}>
                  অন্যান্য বিভাগ
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'lists' })}
                  className="text-[13px] transition-colors hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  সব {toBnNum(categories.length)}টি
                </button>
              </div>
              <div className="flex flex-col">
                {categories.map((cat) => {
                  const isActive = activeCategory === cat.name;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onNavigate({ view: 'category', category: cat.name })}
                      className="group flex w-full items-center gap-3 rounded-[10px] px-1.5 py-2 text-left transition-colors hover:bg-[var(--surface-muted)]"
                      style={{
                        backgroundColor: isActive ? 'var(--badge-bg)' : undefined,
                        color: isActive ? 'var(--primary)' : 'var(--text)',
                      }}
                    >
                      <span
                        className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[13px] font-bold transition-colors"
                        style={{
                          backgroundColor: isActive ? 'var(--primary)' : 'var(--surface-muted)',
                          color: isActive ? 'var(--primary-ink)' : 'var(--text)',
                        }}
                      >
                        {getBengaliMonogram(cat.name)}
                      </span>
                      <span
                        className={`truncate text-sm transition-colors group-hover:text-[var(--primary)] ${
                          isActive ? 'font-bold' : 'font-medium'
                        }`}
                      >
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      </div>
    );
  };

  if (route.view === 'history') {
    return renderArticleGrid(
      'ইতিহাসের পাতা',
      'ইসলামিক ইতিহাস, মুসলিম সভ্যতা, বাংলার স্থাপত্য ও ঐতিহাসিক ব্যক্তিত্ব নিয়ে নির্বাচিত প্রবন্ধ।',
      publishedArticles.filter((a) => a.section === 'history' || a.category === 'ইতিহাস'),
      'ইতিহাস'
    );
  }

  if (route.view === 'parenting') {
    return renderArticleGrid(
      'প্যারেন্টিং ও পরিবার',
      'সন্তান প্রতিপালন, পারিবারিক বন্ধন এবং শিশুদের নৈতিক ও মানসিক বিকাশ নিয়ে আলোচনা।',
      publishedArticles.filter((a) => a.section === 'parenting' || a.category === 'পরিবার ও প্যারেন্টিং'),
      'পরিবার ও প্যারেন্টিং'
    );
  }

  if (route.view === 'ramadan') {
    return renderArticleGrid(
      'রামাদান',
      'রমজানের প্রস্তুতি, আমল, দোয়া ও আত্মিক জাগরণের নির্বাচিত লেখা।',
      publishedArticles.filter((a) => a.section === 'ramadan' || a.category === 'রামাদান'),
      'রামাদান'
    );
  }

  if (route.view === 'category') {
    const info = categories.find((c) => c.name === route.category);
    return renderArticleGrid(
      route.category,
      info?.description || 'এই বিষয়ের অধীনে প্রকাশিত সব লেখা।',
      publishedArticles.filter((a) => a.category === route.category),
      route.category
    );
  }

  if (route.view === 'media' || route.view === 'series') {
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade">
        <PageHeader
          title={route.view === 'media' ? 'মিডিয়া ও অডিওবুক' : 'ধারাবাহিক সিরিজ'}
          subtitle="পর্বভিত্তিক অডিওবুক, সীরাহ, সাহাবীদের জীবনী এবং আত্ম-উন্নয়ন আলোচনা। যেকোনো পর্বে ক্লিক করে সাথে সাথে শুনতে শুরু করুন।"
        />

        <div className="grid gap-8 md:grid-cols-2">
          {seriesList.map((s) => (
            <div
              key={s.id}
              className="flex flex-col sm:flex-row overflow-hidden rounded-lg border"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div className="relative sm:w-48 shrink-0 aspect-square sm:aspect-auto overflow-hidden">
                {s.coverImage ? (
                  <img
                    src={s.coverImage}
                    alt={s.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${s.id === 'seerah-series' ? 'scale-125' : ''}`}
                  />
                ) : (
                  <div
                    className="flex h-full min-h-[180px] w-full flex-col items-center justify-center p-5 text-white"
                    style={{ backgroundColor: s.accent === 'slate' ? '#2A3B4E' : '#7A3E2D' }}
                  >
                    <Headphones className="h-9 w-9 mb-2 opacity-80" />
                    <span className="font-editorial text-lg font-bold text-center">{s.title}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <p className="text-xs tabular-nums" style={{ color: 'var(--primary)' }}>
                    {s.category} · {toBnNum(s.episodes.length)} পর্ব
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'series-detail', seriesId: s.id })}
                    className="mt-1 font-editorial text-2xl font-bold hover:underline text-left"
                  >
                    {s.title}
                  </button>
                  <p className="mt-2 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {s.description}
                  </p>
                </div>
                <div className="mt-5 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onPlaySeries(s, 0)}
                    className="inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-semibold"
                    style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                  >
                    <Play className="h-3.5 w-3.5" fill="currentColor" />
                    প্রথম পর্ব চালান
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'series-detail', seriesId: s.id })}
                    className="rounded-md border px-3.5 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]"
                    style={{ borderColor: 'var(--border)' }}
                  >
                    সব পর্ব দেখুন
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (route.view === 'series-detail') {
    const series = seriesList.find((s) => s.id === route.seriesId) || seriesList[0];
    const saved = isBookmarked(series.id);
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'series' })}
          className="mb-6 inline-flex items-center gap-1.5 text-xs hover:underline"
          style={{ color: 'var(--text-muted)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> সব সিরিজে ফিরে যান
        </button>

        <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
          {/* Left Column: Series Header + Episode List */}
          <div>
            <div className="flex flex-col md:flex-row gap-7 pb-8 border-b" style={{ borderColor: 'var(--border)' }}>
              <div className="w-full md:w-48 shrink-0 aspect-square overflow-hidden rounded-[14px] border" style={{ borderColor: 'var(--border)' }}>
                {series.coverImage ? (
                  <img
                    src={series.coverImage}
                    alt={series.title}
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover ${series.id === 'seerah-series' ? 'scale-125' : ''}`}
                  />
                ) : (
                  <div
                    className="flex h-full w-full flex-col items-center justify-center text-white p-6"
                    style={{ backgroundColor: '#1b5e43' }}
                  >
                    <Headphones className="h-12 w-12 mb-2" />
                    <span className="font-editorial text-xl font-bold text-center">{series.title}</span>
                  </div>
                )}
              </div>
              <div className="space-y-3.5">
                <p className="text-xs font-semibold tabular-nums" style={{ color: 'var(--primary)' }}>
                  {series.category} · {toBnNum(series.episodes.length)} পর্ব · {series.authorName}
                </p>
                <h1 className="font-editorial text-3xl sm:text-4xl font-bold">{series.title}</h1>
                <p className="text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {series.description}
                </p>
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => onPlaySeries(series, 0)}
                    className="inline-flex items-center gap-2 rounded-md px-5 py-2.5 text-sm font-semibold"
                    style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                  >
                    <Play className="h-4 w-4" fill="currentColor" />
                    শোনা শুরু করুন
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onToggleBookmark({ itemId: series.id, itemType: 'series', title: series.title, subtitle: series.category })
                    }
                    className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2.5 text-sm"
                    style={{ borderColor: saved ? 'var(--primary)' : 'var(--border)', color: saved ? 'var(--primary)' : 'var(--text)' }}
                  >
                    <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
                    {saved ? 'সংরক্ষিত' : 'সংরক্ষণ'}
                  </button>
                  {onExportSeriesEpub && (
                    <button
                      type="button"
                      disabled={exportingSeriesEpub}
                      onClick={async () => {
                        if (exportingSeriesEpub) return;
                        setExportingSeriesEpub(true);
                        try {
                          await onExportSeriesEpub(series);
                        } finally {
                          setExportingSeriesEpub(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--surface-muted)] disabled:opacity-70"
                      style={{
                        borderColor: exportingSeriesEpub ? 'var(--primary)' : 'var(--border)',
                        color: exportingSeriesEpub ? 'var(--primary)' : 'var(--text)',
                      }}
                      title="Download full series as EPUB 3.0"
                    >
                      {exportingSeriesEpub ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Generating EPUB...
                        </>
                      ) : (
                        <>
                          <BookDown className="h-4 w-4" />
                          Download EPUB
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-8 space-y-4">
              <h2 className="font-editorial text-2xl font-bold">পর্বসমূহ</h2>
              {series.episodes.map((ep, idx) => {
                const isEpPlaying =
                  audioTrack?.seriesId === series.id && audioTrack?.episode.id === ep.id && isPlaying;
                return (
                  <div
                    key={ep.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[14px] border p-5 transition-colors"
                    style={{
                      borderColor: isEpPlaying ? 'var(--primary)' : 'var(--border)',
                      backgroundColor: 'var(--surface)',
                    }}
                  >
                    <div className="space-y-1.5">
                      <p className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        পর্ব {toBnNum(ep.number)} · {ep.publishDate} · {formatDuration(ep.durationSec)}
                      </p>
                      <h3 className="font-editorial text-xl font-bold">{ep.title}</h3>
                      <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                        {ep.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlaySeries(series, idx)}
                      className="inline-flex items-center justify-center gap-2 rounded-md border px-4 py-2 text-xs font-semibold shrink-0 hover:bg-[var(--surface-muted)]"
                      style={{
                        borderColor: 'var(--primary)',
                        backgroundColor: isEpPlaying ? 'var(--primary)' : 'transparent',
                        color: isEpPlaying ? 'var(--primary-ink)' : 'var(--primary)',
                      }}
                    >
                      <Play className="h-3.5 w-3.5" fill="currentColor" />
                      {isEpPlaying ? 'চলছে' : 'চালান'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Sticky Audio Player Card */}
          <aside className="lg:sticky lg:top-24">
            <SeriesAudioCard
              series={series}
              activeTrack={audioTrack}
              isPlaying={isPlaying}
              currentTime={audioTime}
              duration={audioDuration}
              playbackRate={playbackRate}
              sleepMinutes={sleepMinutes}
              sleepAtEnd={sleepAtEnd}
              onSelectEpisode={(idx) => onPlaySeries(series, idx)}
              onTogglePlay={() => onToggleAudioPlay?.()}
              onSeek={(sec) => onAudioSeek?.(sec)}
              onSkip={(delta) => onAudioSkip?.(delta)}
              onRateChange={(r) => onRateChange?.(r)}
              onSleepChange={(m) => onSleepChange?.(m)}
              onToggleSleepAtEnd={() => onToggleSleepAtEnd?.()}
            />
          </aside>
        </div>
      </div>
    );
  }

  if (route.view === 'poems') {
    return (
      <div className="mx-auto max-w-[960px] px-5 sm:px-8 pt-10 animate-fade">
        <PageHeader
          title="কবিতা"
          subtitle="জীবনমুখী, আধ্যাত্মিক ও মননশীল বাংলা কবিতার নির্বাচিত সংগ্রহ।"
        />
        <div className="grid gap-6 md:grid-cols-2">
          {poems.filter((p) => p.status === 'published').map((poem) => {
            const saved = isBookmarked(poem.id);
            return (
              <article
                key={poem.id}
                className="rounded-lg border p-7 flex flex-col justify-between"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs" style={{ color: 'var(--primary)' }}>
                        {poem.theme} · {poem.publishDate}
                      </p>
                      <h2 className="font-editorial text-2xl font-bold mt-1">{poem.title}</h2>
                      <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                        — {poem.authorName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleBookmark({ itemId: poem.id, itemType: 'poem', title: poem.title, subtitle: poem.authorName })
                      }
                      className="p-1.5 rounded hover:bg-[var(--surface-muted)]"
                      style={{ color: saved ? 'var(--primary)' : 'var(--text-muted)' }}
                    >
                      <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <p className="mt-5 whitespace-pre-line font-editorial text-lg leading-[1.95]">
                    {poem.stanzas}
                  </p>
                </div>
                <div className="mt-6 flex items-center gap-4 border-t pt-3 text-xs" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <button
                    type="button"
                    onClick={() => onCopyText(`${poem.title}\n\n${poem.stanzas}\n— ${poem.authorName}`)}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <Copy className="h-3.5 w-3.5" /> কপি
                  </button>
                  <button
                    type="button"
                    onClick={() => onExportPoemPdf(poem)}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <FileDown className="h-3.5 w-3.5" /> PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => onShareText(poem.title, poem.stanzas)}
                    className="inline-flex items-center gap-1 hover:underline"
                  >
                    <Share2 className="h-3.5 w-3.5" /> শেয়ার
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  if (route.view === 'pearls') {
    return (
      <div className="mx-auto max-w-[1100px] px-5 sm:px-8 pt-10 animate-fade">
        <PageHeader
          title="ছড়ানো মুক্তা"
          subtitle="বই, আলোচনা ও জীবনবোধ থেকে নির্বাচিত ছোট ছোট শিক্ষণীয় উদ্ধৃতি ও নোট।"
        />
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {pearls.filter((p) => p.status === 'published').map((pearl) => {
            const saved = isBookmarked(pearl.id);
            return (
              <article
                key={pearl.id}
                className="flex flex-col justify-between rounded-lg border p-6"
                style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
              >
                <p className="font-editorial text-lg leading-[1.85]">“{pearl.text}”</p>
                <div className="mt-5 flex items-center justify-between border-t pt-3 text-xs" style={{ borderColor: 'var(--border)', color: 'var(--text-muted)' }}>
                  <span>{pearl.category} · {pearl.source}</span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onCopyText(`${pearl.text} — ${pearl.source}`)}
                      aria-label="কপি করুন"
                      className="p-1.5 rounded hover:bg-[var(--surface-muted)]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDownloadPearl(pearl)}
                      aria-label="PNG ডাউনলোড"
                      title="PNG কার্ড ডাউনলোড"
                      className="p-1.5 rounded hover:bg-[var(--surface-muted)]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onShareText('ছড়ানো মুক্তা', `${pearl.text} — ${pearl.source}`)}
                      aria-label="শেয়ার করুন"
                      className="p-1.5 rounded hover:bg-[var(--surface-muted)]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleBookmark({ itemId: pearl.id, itemType: 'pearl', title: pearl.text.slice(0, 80), subtitle: pearl.source })
                      }
                      aria-label="সংরক্ষণ"
                      className="p-1.5 rounded hover:bg-[var(--surface-muted)]"
                      style={{ color: saved ? 'var(--primary)' : 'inherit' }}
                    >
                      <Bookmark className="h-3.5 w-3.5" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  if (route.view === 'wall') {
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade">
        <PageHeader
          title="দেওয়াল চিত্র"
          subtitle="অনুপ্রেরণামূলক বাণী, কবিতার পোস্টার ও সংরক্ষণযোগ্য বাংলা গ্রাফিক্স। প্রতিটি পোস্টার হাই-রেজল্যুশন PNG হিসেবে ডাউনলোড করা যাবে।"
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {wallImages.map((poster) => (
            <WallPosterCard
              key={poster.id}
              poster={poster}
              saved={isBookmarked(poster.id)}
              onToggleSave={() =>
                onToggleBookmark({ itemId: poster.id, itemType: 'wall', title: poster.title, subtitle: poster.category })
              }
              onDownload={() => onDownloadPoster(poster)}
              onShare={() => onShareText(poster.title, poster.quote.replace(/\n/g, ' '))}
            />
          ))}
        </div>
      </div>
    );
  }

  if (route.view === 'writers') {
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade">
        <PageHeader
          title="লেখক ও প্রকাশনা তালিকা"
          subtitle="অপেক্ষায় প্রকাশিত লেখক, গবেষক ও প্রকাশনা প্রতিষ্ঠানের সম্পূর্ণ তালিকা।"
        />
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {authors.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => onNavigate({ view: 'writer', authorId: a.id })}
              className="flex items-start gap-4 rounded-lg border p-6 text-left transition-colors hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full font-editorial text-xl font-bold text-white"
                style={{ backgroundColor: a.accent }}
              >
                {a.initials}
              </div>
              <div>
                <h2 className="text-lg font-semibold">{a.name}</h2>
                <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--primary)' }}>
                  {a.role} · {toBnNum(a.articleCount)}টি লেখা
                </p>
                <p className="mt-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {a.bio}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (route.view === 'writer') {
    const author = authors.find((a) => a.id === route.authorId) || authors[0];
    const authorArticles = publishedArticles.filter((a) => a.authorId === author.id);
    const authorSeries = seriesList.filter((s) => s.authorId === author.id);
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade">
        <div className="mb-10 flex flex-col sm:flex-row items-start gap-6 border-b pb-8" style={{ borderColor: 'var(--border)' }}>
          <div
            className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full font-editorial text-3xl font-bold text-white"
            style={{ backgroundColor: author.accent }}
          >
            {author.initials}
          </div>
          <div className="space-y-2 max-w-2xl">
            <h1 className="font-editorial text-3xl sm:text-4xl font-bold">{author.name}</h1>
            <p className="text-xs font-medium tabular-nums" style={{ color: 'var(--primary)' }}>
              {author.role} · {toBnNum(author.articleCount)}টি প্রকাশিত লেখা
            </p>
            <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {author.bio}
            </p>
          </div>
        </div>

        <h2 className="font-editorial text-2xl font-bold mb-6">প্রকাশিত লেখাসমূহ</h2>
        <VirtualizedArticleGrid
          articles={authorArticles}
          mdCols={3}
          estimateRowHeight={400}
          rowGap={32}
          overscanRows={3}
          virtualizeRowThreshold={3}
          isBookmarked={isBookmarked}
          onOpenArticle={handleOpenArticle}
          onOpenCategory={handleOpenCategory}
          onOpenAuthor={handleNoopAuthor}
          onToggleSave={handleToggleArticleSave}
        />

        {authorSeries.length > 0 && (
          <div className="mt-14">
            <h2 className="font-editorial text-2xl font-bold mb-6">লেখকের সিরিজ</h2>
            <div className="grid gap-5 md:grid-cols-2">
              {authorSeries.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'series-detail', seriesId: s.id })}
                  className="rounded-lg border p-5 text-left hover:bg-[var(--surface-muted)]"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <p className="text-xs tabular-nums" style={{ color: 'var(--primary)' }}>
                    {toBnNum(s.episodes.length)} পর্ব
                  </p>
                  <h3 className="font-editorial text-xl font-bold mt-1">{s.title}</h3>
                  <p className="text-sm mt-1.5" style={{ color: 'var(--text-muted)' }}>{s.description}</p>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (route.view === 'lists') {
    return (
      <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-10 animate-fade space-y-12">
        <PageHeader
          title="তালিকাসমূহ"
          subtitle="অপেক্ষার সব ক্যাটাগরি, বিভাগ, সর্বাধিক পঠিত লেখা এবং আর্কাইভ এক জায়গায়।"
        />

        <section>
          <h2 className="font-editorial text-2xl font-bold mb-5">বিষয়ভিত্তিক ক্যাটাগরি</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat) => {
              const count = publishedArticles.filter((a) => a.category === cat.name).length;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onNavigate({ view: 'category', category: cat.name })}
                  className="rounded-lg border p-5 text-left hover:bg-[var(--surface-muted)] transition-colors"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-editorial text-lg font-bold">{cat.name}</h3>
                    <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {toBnNum(count)}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {cat.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section>
          <h2 className="font-editorial text-2xl font-bold mb-5">সর্বাধিক পঠিত লেখা</h2>
          <div className="grid gap-8 md:grid-cols-3">
            {[...publishedArticles]
              .sort((a, b) => b.views - a.views)
              .slice(0, 6)
              .map((a) => (
                <ArticleCard
                  key={a.id}
                  article={a}
                  saved={isBookmarked(a.id)}
                  onOpen={() => onNavigate({ view: 'article', articleId: a.id })}
                  onOpenCategory={() => onNavigate({ view: 'category', category: a.category })}
                  onOpenAuthor={() => onNavigate({ view: 'writer', authorId: a.authorId })}
                  onToggleSave={() =>
                    onToggleBookmark({ itemId: a.id, itemType: 'article', title: a.title, subtitle: a.category })
                  }
                />
              ))}
          </div>
        </section>
      </div>
    );
  }

  if (route.view === 'contact') {
    return (
      <div className="mx-auto max-w-2xl px-5 sm:px-8 pt-10 animate-fade">
        <PageHeader
          title="যোগাযোগ"
          subtitle="লেখা পাঠানো, মতামত, পরামর্শ অথবা যেকোনো জিজ্ঞাসার জন্য আমাদের বার্তা পাঠাতে পারেন।"
        />

        <div
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-4 py-3 text-sm"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <span style={{ color: 'var(--text-muted)' }}>অফিসিয়াল ইমেইল</span>
          <a
            href="mailto:contact@opekkha.com"
            className="font-semibold hover:underline"
            style={{ color: '#1E6B47' }}
          >
            contact@opekkha.com
          </a>
        </div>

        {contactSent ? (
          <div
            className="rounded-lg border p-8 text-center space-y-3"
            style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--surface)' }}
          >
            <p className="font-editorial text-2xl font-bold" style={{ color: 'var(--primary)' }}>
              আপনার বার্তা পৌঁছে গেছে
            </p>
            <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
              ধন্যবাদ! আমাদের সম্পাদকীয় দল দ্রুত আপনার সাথে যোগাযোগ করবেন।
            </p>
            <button
              type="button"
              onClick={() => setContactSent(false)}
              className="rounded-md border px-4 py-2 text-xs font-medium mt-2"
              style={{ borderColor: 'var(--border)' }}
            >
              আরেকটি বার্তা পাঠান
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSubmitContact(contactForm);
              setContactForm({ name: '', email: '', subject: '', message: '' });
              setContactSent(true);
            }}
            className="space-y-4 rounded-lg border p-6 sm:p-8"
            style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
          >
            <div>
              <label className="block text-xs font-semibold mb-1.5">আপনার নাম</label>
              <input
                type="text"
                required
                value={contactForm.name}
                onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                className="w-full rounded-md border px-3.5 py-2.5 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">ইমেইল</label>
              <input
                type="email"
                required
                value={contactForm.email}
                onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                className="w-full rounded-md border px-3.5 py-2.5 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">বিষয়</label>
              <input
                type="text"
                required
                value={contactForm.subject}
                onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                className="w-full rounded-md border px-3.5 py-2.5 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">বার্তা</label>
              <textarea
                rows={5}
                required
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                className="w-full rounded-md border px-3.5 py-2.5 text-sm outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            >
              <Send className="h-4 w-4" />
              বার্তা পাঠান
            </button>
          </form>
        )}
      </div>
    );
  }

  // About / Terms / Privacy
  const staticPages: Record<'about' | 'terms' | 'privacy', { title: string; body: string }> = {
    about: {
      title: `${siteName} সম্পর্কে`,
      body: `${siteName} একটি আধুনিক, শান্ত ও পাঠকবান্ধব বাংলা ডিজিটাল প্রকাশনা এবং রিডিং প্ল্যাটফর্ম।\n\nএখানে সাহিত্য, প্রবন্ধ, ইসলামিক ইতিহাস, কবিতা, অডিওবুক, ধারাবাহিক আলোচনা এবং নির্বাচিত উদ্ধৃতিগুলো এমনভাবে সাজানো হয়েছে যাতে পাঠক দীর্ঘসময় আরামের সাথে পড়তে ও শুনতে পারেন।`,
    },
    terms: {
      title: 'শর্তাবলী',
      body: 'এই প্ল্যাটফর্মে প্রকাশিত প্রতিটি লেখা, কবিতা ও অডিও সংশ্লিষ্ট লেখক ও প্রকাশনীর মেধাস্বত্বাধীন। ব্যক্তিগত পাঠ ও শেয়ারিংয়ের জন্য ব্যবহার করা যাবে, তবে অনুমতি ছাড়া বাণিজ্যিক পুনঃপ্রকাশ নিষিদ্ধ।\n\nমন্তব্য করার সময় পারস্পরিক শ্রদ্ধা ও শালীনতা বজায় রাখা আবশ্যক।',
    },
    privacy: {
      title: 'গোপনীয়তা নীতি',
      body: 'আপনার রিডার সেটিংস (থিম, ফন্ট, সাইজ ও লাইন স্পেসিং) আপনার ব্রাউজারে সংরক্ষিত থাকে। Google দিয়ে সাইন ইন করলে আপনার বুকমার্ক, নোট ও পড়ার ইতিহাস নিরাপদে আপনার ব্যক্তিগত প্রোফাইলে সংরক্ষিত হয়।\n\nআপনার ইমেইল ঠিকানা কোনো তৃতীয় পক্ষের কাছে বিক্রি বা শেয়ার করা হয় না।',
    },
  };

  const key = route.view as 'about' | 'terms' | 'privacy';
  const info = staticPages[key] || staticPages.about;
  return (
    <div className="mx-auto max-w-3xl px-5 sm:px-8 pt-10 animate-fade">
      <PageHeader title={info.title} subtitle={`${siteName} · হালনাগাদ ${formatBengaliYear()}`} />
      <div className="reader-prose whitespace-pre-line">{info.body}</div>
    </div>
  );
});
ArchivesView.displayName = 'ArchivesView';
