import { Article } from '../types';

const OFFLINE_META_KEY = 'opekkha_offline_articles_v1';
const OFFLINE_CACHE_NAME = 'opekkha-articles-v1';

export interface OfflineArticleEntry {
  id: string;
  title: string;
  category: string;
  savedAt: string;
  article: Article;
}

function readLocalMap(): Record<string, OfflineArticleEntry> {
  try {
    const raw = localStorage.getItem(OFFLINE_META_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, OfflineArticleEntry>;
  } catch {
    return {};
  }
}

function writeLocalMap(map: Record<string, OfflineArticleEntry>): void {
  try {
    localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(map));
  } catch {
    // storage quota fallback
  }
}

export function getOfflineArticles(): OfflineArticleEntry[] {
  return Object.values(readLocalMap()).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function isArticleSavedOffline(articleId: string): boolean {
  return Boolean(readLocalMap()[articleId]);
}

export function getOfflineArticle(articleId: string): Article | null {
  return readLocalMap()[articleId]?.article || null;
}

export async function saveArticleOffline(article: Article): Promise<boolean> {
  try {
    const map = readLocalMap();
    map[article.id] = {
      id: article.id,
      title: article.title,
      category: article.category,
      savedAt: new Date().toISOString(),
      article,
    };
    writeLocalMap(map);

    if ('caches' in window) {
      const cache = await caches.open(OFFLINE_CACHE_NAME);
      const response = new Response(JSON.stringify(article), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
      await cache.put(`/offline-article/${encodeURIComponent(article.id)}`, response);

      if (article.image && /^https?:\/\//i.test(article.image)) {
        try {
          const imgRes = await fetch(article.image, { mode: 'no-cors' });
          await cache.put(article.image, imgRes);
        } catch {
          // ignore cross-origin image caching failures
        }
      }
    }

    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'CACHE_ARTICLE',
        id: article.id,
        image: article.image || null,
      });
    }

    return true;
  } catch {
    return false;
  }
}

export async function removeArticleOffline(articleId: string): Promise<void> {
  const map = readLocalMap();
  const entry = map[articleId];
  delete map[articleId];
  writeLocalMap(map);

  if ('caches' in window) {
    try {
      const cache = await caches.open(OFFLINE_CACHE_NAME);
      await cache.delete(`/offline-article/${encodeURIComponent(articleId)}`);
      if (entry?.article.image && /^https?:\/\//i.test(entry.article.image)) {
        await cache.delete(entry.article.image);
      }
    } catch {
      // ignore
    }
  }
}
