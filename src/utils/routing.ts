import { PageRoute } from '../types';

export function routeToHash(route: PageRoute): string {
  switch (route.view) {
    case 'home':
      return '#/';
    case 'media':
    case 'wall':
    case 'history':
    case 'pearls':
    case 'ramadan':
    case 'series':
    case 'parenting':
    case 'poems':
    case 'lists':
    case 'writers':
    case 'contact':
    case 'about':
    case 'terms':
    case 'privacy':
    case 'admin':
      return `#/${route.view}`;
    case 'article':
      return `#/article/${encodeURIComponent(route.articleId)}`;
    case 'writer':
      return `#/writer/${encodeURIComponent(route.authorId)}`;
    case 'category':
      return `#/category/${encodeURIComponent(route.category)}`;
    case 'series-detail':
      return route.episodeId
        ? `#/series/${encodeURIComponent(route.seriesId)}/${encodeURIComponent(route.episodeId)}`
        : `#/series/${encodeURIComponent(route.seriesId)}`;
    case 'profile':
      return route.tab && route.tab !== 'overview' ? `#/profile/${route.tab}` : '#/profile';
    default:
      return '#/';
  }
}

export function parseHashToRoute(hash: string): PageRoute {
  const clean = hash.replace(/^#\/?/, '').trim();
  if (!clean) return { view: 'home' };
  const parts = clean.split('/').map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const [head, arg1, arg2] = parts;

  switch (head) {
    case 'media':
    case 'wall':
    case 'history':
    case 'pearls':
    case 'ramadan':
    case 'series':
      if (head === 'series' && arg1) {
        return { view: 'series-detail', seriesId: arg1, episodeId: arg2 };
      }
      return { view: head };
    case 'parenting':
    case 'poems':
    case 'lists':
    case 'writers':
    case 'contact':
    case 'about':
    case 'terms':
    case 'privacy':
    case 'admin':
      return { view: head };
    case 'article':
      return arg1 ? { view: 'article', articleId: arg1 } : { view: 'home' };
    case 'writer':
      return arg1 ? { view: 'writer', authorId: arg1 } : { view: 'writers' };
    case 'category':
      return arg1 ? { view: 'category', category: arg1 } : { view: 'lists' };
    case 'profile': {
      const validTabs = ['overview', 'saved', 'comments', 'history', 'notes'] as const;
      const tab = validTabs.includes(arg1 as (typeof validTabs)[number])
        ? (arg1 as (typeof validTabs)[number])
        : 'overview';
      return { view: 'profile', tab };
    }
    default:
      return { view: 'home' };
  }
}

export function parseCurrentLocationToRoute(): PageRoute {
  if (typeof window === 'undefined') return { view: 'home' };
  if (window.location.hash && window.location.hash !== '#' && window.location.hash !== '#/') {
    return parseHashToRoute(window.location.hash);
  }
  const pathname = window.location.pathname.replace(/^\/+|\/+$/g, '');
  if (pathname) {
    return parseHashToRoute(`#/${pathname}`);
  }
  return { view: 'home' };
}
