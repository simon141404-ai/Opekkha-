import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Download,
  Headphones,
  Play,
  Share2,
  Shuffle,
} from 'lucide-react';
import heroIllustration from '../assets/images/opekkha_hero_illustration_1798028844533.jpg';
import {
  Article,
  Author,
  BookmarkItemType,
  NewsletterState,
  PageRoute,
  Pearl,
  Poem,
  ReadingHistoryItem,
  Series,
  WallImage,
} from '../types';
import { calculateReadingTimeMinutes, formatViews, toBnNum } from '../utils/helpers';
import { routeToHash } from '../utils/routing';
import { WallPosterCard } from './WallPoster';

const articleHref = (articleId: string) => routeToHash({ view: 'article', articleId });

// Keeps SPA navigation for plain left clicks, but lets ctrl/cmd/middle click open a real new tab.
const linkNavHandler =
  (onOpen: () => void) =>
  (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onOpen();
  };

interface HomeViewProps {
  featuredArticle: Article;
  articles: Article[];
  historyArticles: Article[];
  seriesList: Series[];
  poems: Poem[];
  pearls: Pearl[];
  wallImages: WallImage[];
  authors: Author[];
  isBookmarked: (itemId: string) => boolean;
  onToggleBookmark: (item: { itemId: string; itemType: BookmarkItemType; title: string; subtitle?: string }) => void;
  onNavigate: (route: PageRoute) => void;
  onPlaySeries: (series: Series, episodeIdx?: number) => void;
  onDownloadPoster: (poster: WallImage) => void;
  onDownloadPearl: (pearl: Pearl) => void;
  onShareText: (title: string, text: string) => void;
  onCopyText: (text: string) => void;
  newsletter: NewsletterState;
  onSubscribeNewsletter: (email: string, frequency: 'weekly' | 'instant') => void;
  onUnsubscribeNewsletter: () => void;
  onShuffleFeatured?: () => void;
  continueReading?: { history: ReadingHistoryItem; article: Article } | null;
}

const SERIES_BACKDROPS: Record<Series['accent'], string> = {
  forest: 'linear-gradient(145deg, #1E4432 0%, #2D6A4F 100%)',
  amber: 'linear-gradient(145deg, #6E4A24 0%, #A97A42 100%)',
  slate: 'linear-gradient(145deg, #213042 0%, #3E546D 100%)',
  terracotta: 'linear-gradient(145deg, #693326 0%, #9E523F 100%)',
};

export const HomeView: React.FC<HomeViewProps> = React.memo(({
  featuredArticle,
  articles,
  historyArticles,
  seriesList,
  poems,
  pearls,
  wallImages,
  authors,
  isBookmarked,
  onToggleBookmark,
  onNavigate,
  onPlaySeries,
  onDownloadPoster,
  onDownloadPearl,
  onShareText,
  onCopyText,
  newsletter,
  onSubscribeNewsletter,
  onUnsubscribeNewsletter,
  onShuffleFeatured,
  continueReading,
}) => {
  const [nlEmail, setNlEmail] = useState(newsletter.email || '');
  const [nlFreq, setNlFreq] = useState<'weekly' | 'instant'>(newsletter.frequency || 'weekly');
  const [managingNl, setManagingNl] = useState(false);

  const featuredReadMin = useMemo(
    () =>
      calculateReadingTimeMinutes(
        `${featuredArticle.title} ${featuredArticle.subtitle} ${featuredArticle.body}`
      ),
    [featuredArticle.title, featuredArticle.subtitle, featuredArticle.body]
  );

  const latestThree = useMemo(
    () =>
      articles
        .filter((a) => a.status === 'published' && a.id !== featuredArticle.id)
        .slice(0, 3),
    [articles, featuredArticle.id]
  );

  const historyThree = useMemo(() => historyArticles.slice(0, 3), [historyArticles]);
  const poemThree = useMemo(
    () => poems.filter((p) => p.status === 'published').slice(0, 3),
    [poems]
  );
  const pearlThree = useMemo(
    () => pearls.filter((p) => p.status === 'published').slice(0, 3),
    [pearls]
  );

  const handleNlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlEmail.trim() || !nlEmail.includes('@')) return;
    onSubscribeNewsletter(nlEmail.trim(), nlFreq);
    setManagingNl(false);
  };

  return (
    <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-6 space-y-20 sm:space-y-24">
      {/* §3.1 Hero Section / Randomly Featured Article (changes on refresh, logo, or মূলপাতা click) */}
      <section aria-label="নির্বাচিত লেখা">
        <div
          key={featuredArticle.id}
          className="animate-fade grid overflow-hidden rounded-[16px] border lg:grid-cols-12 items-stretch"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          {/* Left: Featured Image */}
          <div className="lg:col-span-7 overflow-hidden bg-[var(--surface-muted)]">
            <a
              href={articleHref(featuredArticle.id)}
              onClick={linkNavHandler(() => onNavigate({ view: 'article', articleId: featuredArticle.id }))}
              className="block h-full w-full overflow-hidden text-left group"
            >
              <img
                src={featuredArticle.image || heroIllustration}
                alt={featuredArticle.title}
                decoding="async"
                fetchPriority="high"
                referrerPolicy="no-referrer"
                className="aspect-[16/10] w-full lg:h-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
            </a>
          </div>

          {/* Right: Editorial Details */}
          <div className="lg:col-span-5 flex flex-col justify-between p-6 sm:p-8 space-y-6">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span aria-hidden="true">—</span>
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'category', category: featuredArticle.category })}
                    className="font-semibold hover:underline"
                    style={{ color: 'var(--primary)' }}
                  >
                    {featuredArticle.category}
                  </button>
                  <span aria-hidden="true">•</span>
                  <span className="tabular-nums">
                    {toBnNum(featuredReadMin)} মিনিট পাঠ
                  </span>
                </div>
                {onShuffleFeatured && (
                  <button
                    type="button"
                    onClick={onShuffleFeatured}
                    title="অন্য একটি নির্বাচিত লেখা দেখুন"
                    className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] hover:bg-[var(--surface-muted)] transition-colors"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Shuffle className="h-3 w-3" /> অন্যটি
                  </button>
                )}
              </div>

              <h1
                className="font-editorial text-2xl sm:text-3xl lg:text-[2.25rem] font-bold leading-[1.3]"
                style={{ color: 'var(--text)', textWrap: 'balance' }}
              >
                <a
                  href={articleHref(featuredArticle.id)}
                  onClick={linkNavHandler(() => onNavigate({ view: 'article', articleId: featuredArticle.id }))}
                  className="text-left hover:opacity-85 transition-opacity"
                >
                  {featuredArticle.title}
                </a>
              </h1>

              <p
                className="font-editorial hero-excerpt line-clamp-3"
                style={{ color: 'var(--text-secondary)' }}
              >
                {featuredArticle.subtitle}
              </p>
            </div>

            <div className="space-y-5 pt-2">
              {/* Author & Meta */}
              <div
                className="flex items-center gap-3 border-t pt-4"
                style={{ borderColor: 'var(--border)' }}
              >
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'writer', authorId: featuredArticle.authorId })}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-editorial text-sm font-bold"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  {featuredArticle.authorName.slice(0, 1)}
                </button>
                <div className="min-w-0 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate({ view: 'writer', authorId: featuredArticle.authorId })}
                    className="font-semibold text-sm hover:underline block truncate"
                    style={{ color: 'var(--text)' }}
                  >
                    {featuredArticle.authorName}
                  </button>
                  <p className="mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {featuredArticle.publishDate} • {formatViews(featuredArticle.views)} পাঠক
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'article', articleId: featuredArticle.id })}
                  className="inline-flex items-center gap-2 rounded-md px-6 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  পড়ুন
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onToggleBookmark({
                      itemId: featuredArticle.id,
                      itemType: 'article',
                      title: featuredArticle.title,
                      subtitle: featuredArticle.category,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium transition-colors hover:bg-[var(--surface-muted)] whitespace-nowrap"
                  style={{
                    borderColor: isBookmarked(featuredArticle.id) ? 'var(--primary)' : 'var(--border)',
                    color: isBookmarked(featuredArticle.id) ? 'var(--primary)' : 'var(--text)',
                  }}
                >
                  <Bookmark
                    className="h-4 w-4"
                    fill={isBookmarked(featuredArticle.id) ? 'currentColor' : 'none'}
                  />
                  {isBookmarked(featuredArticle.id) ? 'সংরক্ষিত' : 'সংরক্ষণ'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Continue Reading Card (shown when reader has an in-progress article) */}
      {continueReading && (
        <section aria-label="Continue reading">
          <div
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-[14px] border p-4 sm:px-6 sm:py-4"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-color)',
            }}
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2 text-[11.5px] font-semibold" style={{ color: 'var(--primary)' }}>
                <BookOpen className="h-3.5 w-3.5" />
                <span>Continue reading</span>
                <span aria-hidden="true" style={{ color: 'var(--text-secondary)' }}>•</span>
                <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {toBnNum(continueReading.history.progress)}% সম্পন্ন
                </span>
              </div>
              <h3 className="truncate font-editorial text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                {continueReading.article.title}
              </h3>
              <div className="h-1.5 max-w-sm w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--surface-muted)' }}>
                <div
                  className="reading-progress-fill"
                  style={{ transform: `scaleX(${Math.min(100, Math.max(4, continueReading.history.progress)) / 100})` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'article', articleId: continueReading.article.id })}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md px-5 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
              style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
            >
              পড়া চালিয়ে যান
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* §3.2 Latest Writing — সাম্প্রতিক লেখা */}
      <section>
        <div
          className="mb-8 flex items-end justify-between border-b pb-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              সাম্প্রতিক লেখা
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              সদ্য প্রকাশিত প্রবন্ধ, বিশ্লেষণ ও জীবনমুখী গদ্য
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'lists' })}
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline whitespace-nowrap shrink-0"
            style={{ color: 'var(--primary)' }}
          >
            সব দেখুন
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {latestThree.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              saved={isBookmarked(article.id)}
              onOpen={() => onNavigate({ view: 'article', articleId: article.id })}
              onOpenCategory={() => onNavigate({ view: 'category', category: article.category })}
              onOpenAuthor={() => onNavigate({ view: 'writer', authorId: article.authorId })}
              onToggleSave={() =>
                onToggleBookmark({
                  itemId: article.id,
                  itemType: 'article',
                  title: article.title,
                  subtitle: article.category,
                })
              }
            />
          ))}
        </div>
      </section>

      {/* §3.3 Collections / Audio Series */}
      <section className="cv-auto">
        <div
          className="mb-8 flex items-end justify-between border-b pb-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              অডিওবুক ও ধারাবাহিক সিরিজ
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              কুরআনের দু&apos;আ, সীরাহ, সাহাবীদের জীবনী ও আত্ম-উন্নয়ন সিরিজ
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'series' })}
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline whitespace-nowrap shrink-0"
            style={{ color: 'var(--primary)' }}
          >
            সব সিরিজ
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {seriesList.slice(0, 4).map((series) => (
            <article
              key={series.id}
              className="group flex flex-col overflow-hidden rounded-lg border transition-transform duration-200 hover:-translate-y-0.5"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div className="relative aspect-square w-full overflow-hidden">
                {series.coverImage ? (
                  <img
                    src={series.coverImage}
                    alt={series.title}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                      series.id === 'seerah-series' ? 'scale-125' : ''
                    }`}
                  />
                ) : (
                  <div
                    className="flex h-full w-full flex-col items-center justify-center p-6 text-center"
                    style={{ background: SERIES_BACKDROPS[series.accent], color: '#FAF8F4' }}
                  >
                    <Headphones className="h-10 w-10 mb-3 opacity-80" />
                    <p className="font-editorial text-xl font-bold leading-snug">{series.title}</p>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onPlaySeries(series, 0)}
                  aria-label={`${series.title} চালান`}
                  className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full shadow-lg transition-transform hover:scale-105"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  <Play className="h-4 w-4 ml-0.5" fill="currentColor" />
                </button>
              </div>
              <div className="flex flex-1 flex-col p-4">
                <p className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {series.category} · {toBnNum(series.episodes.length)} পর্ব
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate({ view: 'series-detail', seriesId: series.id })}
                  className="mt-1.5 text-left font-editorial text-lg font-bold hover:underline"
                  style={{ color: 'var(--text)' }}
                >
                  {series.title}
                </button>
                <p className="mt-1.5 text-xs leading-relaxed line-clamp-2 flex-1" style={{ color: 'var(--text-muted)' }}>
                  {series.description}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* §3.4 ইতিহাসের পাতা */}
      <section className="cv-auto">
        <div
          className="mb-8 flex items-end justify-between border-b pb-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              ইতিহাসের পাতা
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              মুসলিম সভ্যতা, বাংলার স্থাপত্য ও বিস্মৃত ঐতিহাসিক অধ্যায়
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'history' })}
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline whitespace-nowrap shrink-0"
            style={{ color: 'var(--primary)' }}
          >
            আরও পড়ুন
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-8 md:grid-cols-3">
          {historyThree.map((article) => (
            <ArticleCard
              key={article.id}
              article={article}
              saved={isBookmarked(article.id)}
              onOpen={() => onNavigate({ view: 'article', articleId: article.id })}
              onOpenCategory={() => onNavigate({ view: 'category', category: article.category })}
              onOpenAuthor={() => onNavigate({ view: 'writer', authorId: article.authorId })}
              onToggleSave={() =>
                onToggleBookmark({
                  itemId: article.id,
                  itemType: 'article',
                  title: article.title,
                  subtitle: article.category,
                })
              }
            />
          ))}
        </div>
      </section>

      {/* §3.5 কবিতা & §3.6 ছড়ানো মুক্তা */}
      <section className="grid gap-12 lg:grid-cols-12 cv-auto">
        {/* Poetry (7 cols) */}
        <div className="lg:col-span-7">
          <div
            className="mb-6 flex items-end justify-between border-b pb-3"
            style={{ borderColor: 'var(--border)' }}
          >
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              কবিতা
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'poems' })}
              className="text-sm font-medium hover:underline whitespace-nowrap"
              style={{ color: 'var(--primary)' }}
            >
              সব কবিতা →
            </button>
          </div>
          <div className="space-y-5">
            {poemThree.map((poem) => {
              const saved = isBookmarked(poem.id);
              return (
                <article
                  key={poem.id}
                  className="rounded-lg border p-6"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs" style={{ color: 'var(--primary)' }}>
                        {poem.theme} · {poem.authorName}
                      </p>
                      <h3 className="font-editorial text-xl font-bold mt-1" style={{ color: 'var(--text)' }}>
                        {poem.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onToggleBookmark({
                          itemId: poem.id,
                          itemType: 'poem',
                          title: poem.title,
                          subtitle: poem.authorName,
                        })
                      }
                      aria-label="কবিতা সংরক্ষণ"
                      className="p-1.5 rounded-md hover:bg-[var(--surface-muted)]"
                      style={{ color: saved ? 'var(--primary)' : 'var(--text-muted)' }}
                    >
                      <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                  <p
                    className="mt-4 whitespace-pre-line font-editorial text-base sm:text-[17px] leading-[1.9]"
                    style={{ color: 'var(--text)' }}
                  >
                    {poem.stanzas.split('\n').slice(0, 4).join('\n')}
                  </p>
                </article>
              );
            })}
          </div>
        </div>

        {/* Pearls (5 cols) */}
        <div className="lg:col-span-5">
          <div
            className="mb-6 flex items-end justify-between border-b pb-3"
            style={{ borderColor: 'var(--border)' }}
          >
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              ছড়ানো মুক্তা
            </h2>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'pearls' })}
              className="text-sm font-medium hover:underline whitespace-nowrap"
              style={{ color: 'var(--primary)' }}
            >
              সব দেখুন →
            </button>
          </div>
          <div className="space-y-5">
            {pearlThree.map((pearl) => {
              const saved = isBookmarked(pearl.id);
              return (
                <article
                  key={pearl.id}
                  className="rounded-lg border p-5"
                  style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
                >
                  <p className="font-editorial text-[16px] leading-[1.8]" style={{ color: 'var(--text)' }}>
                    “{pearl.text}”
                  </p>
                  <div className="mt-4 flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span>{pearl.category} · {pearl.source}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onCopyText(`${pearl.text} — ${pearl.source}`)}
                        aria-label="কপি করুন"
                        className="p-1.5 rounded hover:bg-[var(--surface)]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadPearl(pearl)}
                        aria-label="PNG ডাউনলোড"
                        className="p-1.5 rounded hover:bg-[var(--surface)]"
                        title="PNG কার্ড ডাউনলোড"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onShareText('ছড়ানো মুক্তা', `${pearl.text} — ${pearl.source}`)}
                        aria-label="শেয়ার করুন"
                        className="p-1.5 rounded hover:bg-[var(--surface)]"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onToggleBookmark({
                            itemId: pearl.id,
                            itemType: 'pearl',
                            title: pearl.text.slice(0, 80),
                            subtitle: pearl.source,
                          })
                        }
                        aria-label="সংরক্ষণ"
                        className="p-1.5 rounded hover:bg-[var(--surface)]"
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
      </section>

      {/* §3.7 দেওয়াল চিত্র */}
      <section className="cv-auto">
        <div
          className="mb-8 flex items-end justify-between border-b pb-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              দেওয়াল চিত্র
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              নির্বাচিত বাণী, কবিতার পোস্টার ও শিক্ষণীয় গ্রাফিক্স
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'wall' })}
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline whitespace-nowrap shrink-0"
            style={{ color: 'var(--primary)' }}
          >
            সব পোস্টার
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {wallImages.slice(0, 4).map((poster) => (
            <WallPosterCard
              key={poster.id}
              poster={poster}
              saved={isBookmarked(poster.id)}
              onToggleSave={() =>
                onToggleBookmark({
                  itemId: poster.id,
                  itemType: 'wall',
                  title: poster.title,
                  subtitle: poster.category,
                })
              }
              onDownload={() => onDownloadPoster(poster)}
              onShare={() => onShareText(poster.title, poster.quote.replace(/\n/g, ' '))}
            />
          ))}
        </div>
      </section>

      {/* §3.8 Writers — লেখক তালিকা (2 rows of 3) */}
      <section className="cv-auto">
        <div
          className="mb-8 flex items-end justify-between border-b pb-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <div>
            <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
              লেখক ও প্রকাশনা
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-muted)' }}>
              যাঁদের কলম ও ভাবনায় সমৃদ্ধ হচ্ছে অপেক্ষার প্রতিটি পাতা
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'writers' })}
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline whitespace-nowrap shrink-0"
            style={{ color: 'var(--primary)' }}
          >
            সব লেখক
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {authors.slice(0, 6).map((author) => (
            <button
              key={author.id}
              type="button"
              onClick={() => onNavigate({ view: 'writer', authorId: author.id })}
              className="flex items-start gap-4 rounded-lg border p-5 text-left transition-colors hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
            >
              <div
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full font-editorial text-lg font-bold text-white"
                style={{ backgroundColor: author.accent }}
              >
                {author.initials}
              </div>
              <div className="min-w-0">
                <h3 className="font-semibold text-[15px] truncate" style={{ color: 'var(--text)' }}>
                  {author.name}
                </h3>
                <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--primary)' }}>
                  {author.role} · {toBnNum(author.articleCount)}টি লেখা
                </p>
                <p className="mt-2 text-xs leading-relaxed line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                  {author.bio}
                </p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* §3.9 Newsletter Subscription */}
      <section
        className="rounded-xl border px-6 py-10 sm:px-12 sm:py-14 cv-auto-sm"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div className="mx-auto max-w-2xl text-center space-y-4">
          <h2 className="font-editorial text-2xl sm:text-3xl font-bold" style={{ color: 'var(--text)' }}>
            নতুন লেখার খবর পান ইমেইলে
          </h2>
          <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            সপ্তাহে একবার কিংবা নতুন প্রবন্ধ প্রকাশিত হলেই সরাসরি আপনার ইনবক্সে পৌঁছে যাবে অপেক্ষার নির্বাচিত লেখা।
          </p>

          {newsletter.active && !managingNl ? (
            <div className="pt-3 space-y-3">
              <div
                className="inline-flex items-center gap-2 rounded-md border px-4 py-2 text-sm font-medium"
                style={{
                  borderColor: 'var(--primary)',
                  backgroundColor: 'var(--badge-bg)',
                  color: 'var(--primary)',
                }}
              >
                <Check className="h-4 w-4" />
                <span>সাবস্ক্রাইব করা আছে ({newsletter.email})</span>
              </div>
              <div className="flex items-center justify-center gap-4 text-xs">
                <button
                  type="button"
                  onClick={() => setManagingNl(true)}
                  className="font-medium hover:underline"
                  style={{ color: 'var(--text)' }}
                >
                  পছন্দ পরিবর্তন করুন
                </button>
                <button
                  type="button"
                  onClick={onUnsubscribeNewsletter}
                  className="hover:underline"
                  style={{ color: '#B44332' }}
                >
                  আনসাবস্ক্রাইব
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleNlSubmit} className="pt-3 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="email"
                  required
                  value={nlEmail}
                  onChange={(e) => setNlEmail(e.target.value)}
                  placeholder="আপনার ইমেইল ঠিকানা লিখুন"
                  className="flex-1 rounded-md border px-4 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                />
                <select
                  value={nlFreq}
                  onChange={(e) => setNlFreq(e.target.value as 'weekly' | 'instant')}
                  className="rounded-md border px-3 py-2.5 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg)',
                    borderColor: 'var(--border)',
                    color: 'var(--text)',
                  }}
                >
                  <option value="weekly">সাপ্তাহিক সংকলন</option>
                  <option value="instant">প্রকাশের সাথে সাথে</option>
                </select>
                <button
                  type="submit"
                  className="rounded-md px-6 py-2.5 text-sm font-semibold transition-opacity hover:opacity-90 whitespace-nowrap"
                  style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
                >
                  সাবস্ক্রাইব
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </div>
  );
});
HomeView.displayName = 'HomeView';

interface ArticleCardProps {
  article: Article;
  saved: boolean;
  onOpen: () => void;
  onOpenCategory: () => void;
  onOpenAuthor: () => void;
  onToggleSave: () => void;
}

export const ArticleCard: React.FC<ArticleCardProps> = React.memo(({
  article,
  saved,
  onOpen,
  onOpenCategory,
  onOpenAuthor,
  onToggleSave,
}) => {
  const readMin = useMemo(
    () => calculateReadingTimeMinutes(`${article.title} ${article.subtitle} ${article.body}`),
    [article.title, article.subtitle, article.body]
  );

  return (
    <article className="flex flex-col h-full cv-auto-sm">
      <a
        href={articleHref(article.id)}
        onClick={linkNavHandler(onOpen)}
        className="group block overflow-hidden rounded-lg border mb-4"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface-muted)' }}
      >
        {article.image ? (
          <img
            src={article.image}
            alt={article.title}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            className="aspect-[4/3] w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex aspect-[4/3] w-full flex-col items-center justify-center p-6 text-center">
            <BookOpen className="h-7 w-7 mb-2 opacity-40" style={{ color: 'var(--primary)' }} />
            <span className="font-editorial text-sm opacity-70" style={{ color: 'var(--text)' }}>
              {article.category}
            </span>
          </div>
        )}
      </a>

      <div className="flex flex-1 flex-col">
        <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
          <button
            type="button"
            onClick={onOpenCategory}
            className="font-semibold hover:underline"
            style={{ color: 'var(--primary)' }}
          >
            {article.category}
          </button>
          <button
            type="button"
            onClick={onToggleSave}
            aria-label={saved ? 'সংরক্ষণ সরান' : 'সংরক্ষণ করুন'}
            className="p-1 rounded hover:bg-[var(--surface-muted)]"
            style={{ color: saved ? 'var(--primary)' : 'var(--text-muted)' }}
          >
            <Bookmark className="h-4 w-4" fill={saved ? 'currentColor' : 'none'} />
          </button>
        </div>

        <h3 className="font-editorial text-xl font-bold leading-snug" style={{ color: 'var(--text)' }}>
          <a href={articleHref(article.id)} onClick={linkNavHandler(onOpen)} className="hover:underline">
            {article.title}
          </a>
        </h3>

        <p className="mt-2 text-sm leading-relaxed line-clamp-2 flex-1" style={{ color: 'var(--text-muted)' }}>
          {article.subtitle}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-1.5 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
          <button type="button" onClick={onOpenAuthor} className="font-medium hover:underline" style={{ color: 'var(--text)' }}>
            {article.authorName}
          </button>
          <span aria-hidden="true">·</span>
          <span>
            {toBnNum(readMin)} মিনিট পাঠ
          </span>
          <span aria-hidden="true">·</span>
          <span>{formatViews(article.views)} পাঠক</span>
        </div>
      </div>
    </article>
  );
});
ArticleCard.displayName = 'ArticleCard';
