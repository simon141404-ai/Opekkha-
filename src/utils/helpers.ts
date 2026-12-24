import { Article, Series, WallImage } from '../types';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export function toBnNum(value: number | string): string {
  return String(value).replace(/\d/g, (d) => BN_DIGITS[Number(d)] ?? d);
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${toBnNum(String(mins).padStart(2, '0'))}:${toBnNum(String(secs).padStart(2, '0'))}`;
}

export function formatViews(count: number): string {
  if (count >= 1000) {
    return `${toBnNum((count / 1000).toFixed(1).replace(/\.0$/, ''))} হাজার`;
  }
  return toBnNum(count);
}

const BN_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export function formatBengaliYear(date: Date = new Date()): string {
  return toBnNum(date.getFullYear());
}

export function formatBengaliDate(date: Date = new Date()): string {
  const day = toBnNum(date.getDate());
  const month = BN_MONTHS[date.getMonth()] || BN_MONTHS[0];
  const year = toBnNum(date.getFullYear());
  return `${day} ${month}, ${year}`;
}

export function calculateReadingTimeMinutes(text: string, wordsPerMinute = 200): number {
  const stripped = (text || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/!\[.*?\]\(.*?\)/g, ' ')
    .replace(/[#>*_`[\]()]/g, ' ')
    .trim();
  if (!stripped) return 1;
  const wordCount = stripped.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(wordCount / wordsPerMinute));
}

export function normalizeSearchText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFC')
    .replace(/[ড়]/g, 'র')
    .replace(/[ঢ়]/g, 'র')
    .replace(/[য়]/g, 'য়')
    .replace(/[ঁ]/g, '')
    .trim();
}

export function sanitizeId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || `item-${Date.now()}`;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function downloadXmlFeed(filename: string, xml: string): void {
  const blob = new Blob([xml], { type: 'application/rss+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function generateArticlesRSS(articles: Article[], siteName: string, siteUrl: string): string {
  const items = articles
    .filter((a) => a.status === 'published')
    .slice(0, 20)
    .map(
      (a) => `
    <item>
      <title><![CDATA[${a.title}]]></title>
      <link>${siteUrl}/article/${a.id}</link>
      <guid>${a.id}</guid>
      <category><![CDATA[${a.category}]]></category>
      <description><![CDATA[${a.subtitle}]]></description>
      <pubDate>${new Date().toUTCString()}</pubDate>
    </item>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title><![CDATA[${siteName} — প্রবন্ধ ও সাহিত্য]]></title>
    <link>${siteUrl}</link>
    <description><![CDATA[সর্বশেষ প্রকাশিত প্রবন্ধ, ইতিহাস ও সাহিত্য]]></description>
    <language>bn</language>${items}
  </channel>
</rss>`;
}

export function generateAudioRSS(seriesList: Series[], siteName: string, siteUrl: string): string {
  const items = seriesList
    .flatMap((s) =>
      s.episodes.map((ep) => ({
        title: `${s.title} — পর্ব ${ep.number}: ${ep.title}`,
        link: `${siteUrl}/series/${s.id}/${ep.id}`,
        summary: ep.summary,
        duration: ep.durationSec,
      }))
    )
    .map(
      (it) => `
    <item>
      <title><![CDATA[${it.title}]]></title>
      <link>${it.link}</link>
      <description><![CDATA[${it.summary}]]></description>
      <itunes:duration>${it.duration}</itunes:duration>
    </item>`
    )
    .join('');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title><![CDATA[${siteName} — অডিওবুক ও ধারাবাহিক সিরিজ]]></title>
    <link>${siteUrl}</link>
    <description><![CDATA[অপেক্ষার নির্বাচিত অডিওবুক, সীরাহ ও আলোচনা সিরিজ]]></description>
    <language>bn</language>${items}
  </channel>
</rss>`;
}

export function downloadWallPosterSvg(poster: WallImage): void {
  const paletteMap: Record<WallImage['palette'], { bg: string; fg: string; accent: string }> = {
    forest: { bg: '#1D4130', fg: '#F8F5EE', accent: '#D5A65A' },
    terracotta: { bg: '#7A3E2D', fg: '#FAF4ED', accent: '#E5BE8A' },
    indigo: { bg: '#1F2D46', fg: '#F3F6FA', accent: '#D5A65A' },
    parchment: { bg: '#F2E9D8', fg: '#2C241B', accent: '#286B4B' },
  };
  const p = paletteMap[poster.palette];
  const lines = poster.quote.split('\n');
  const tspans = lines
    .map(
      (line, idx) =>
        `<tspan x="400" dy="${idx === 0 ? 0 : 58}">${escapeXml(line)}</tspan>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
    <rect width="800" height="1000" fill="${p.bg}" />
    <rect x="44" y="44" width="712" height="912" fill="none" stroke="${p.accent}" stroke-width="1.5" stroke-opacity="0.55" />
    <path d="M220 300 Q400 120 580 300" fill="none" stroke="${p.accent}" stroke-width="1.5" stroke-opacity="0.45" />
    <circle cx="400" cy="212" r="6" fill="${p.accent}" />
    <text x="400" y="130" fill="${p.accent}" font-family="Hind Siliguri, sans-serif" font-size="22" text-anchor="middle" letter-spacing="2">${escapeXml(poster.category)}</text>
    <text x="400" y="490" fill="${p.fg}" font-family="Noto Serif Bengali, serif" font-size="40" font-weight="600" text-anchor="middle">${tspans}</text>
    <line x1="340" y1="730" x2="460" y2="730" stroke="${p.accent}" stroke-width="1.5" />
    <text x="400" y="782" fill="${p.fg}" fill-opacity="0.88" font-family="Hind Siliguri, sans-serif" font-size="24" text-anchor="middle">${escapeXml(poster.attribution)}</text>
    <text x="400" y="905" fill="${p.accent}" font-family="Noto Serif Bengali, serif" font-size="20" text-anchor="middle">অপেক্ষা</text>
  </svg>`;

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `opekkha-${poster.id}.svg`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  paragraphs.forEach((para) => {
    const words = para.split(/\s+/).filter(Boolean);
    let current = '';
    words.forEach((word) => {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    });
    if (current) lines.push(current);
  });
  return lines;
}

export function downloadQuoteCardPng(opts: {
  filename: string;
  category: string;
  quote: string;
  attribution: string;
  palette?: WallImage['palette'];
}): void {
  const paletteMap: Record<WallImage['palette'], { bg: string; fg: string; accent: string }> = {
    forest: { bg: '#1D4130', fg: '#F8F5EE', accent: '#D5A65A' },
    terracotta: { bg: '#7A3E2D', fg: '#FAF4ED', accent: '#E5BE8A' },
    indigo: { bg: '#1F2D46', fg: '#F3F6FA', accent: '#D5A65A' },
    parchment: { bg: '#F2E9D8', fg: '#2C241B', accent: '#286B4B' },
  };
  const p = paletteMap[opts.palette || 'forest'];

  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle architectural border
  ctx.strokeStyle = p.accent;
  ctx.globalAlpha = 0.45;
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 64, canvas.width - 128, canvas.height - 128);

  // Top decorative arch
  ctx.beginPath();
  ctx.moveTo(310, 290);
  ctx.quadraticCurveTo(540, 120, 770, 290);
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(540, 206, 7, 0, Math.PI * 2);
  ctx.fill();

  // Category label
  ctx.textAlign = 'center';
  ctx.font = '600 28px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillStyle = p.accent;
  ctx.fillText(opts.category, 540, 148);

  // Quote body
  const fontSize = opts.quote.length > 140 ? 40 : opts.quote.length > 80 ? 48 : 56;
  ctx.font = `600 ${fontSize}px "Noto Serif Bengali", Georgia, serif`;
  ctx.fillStyle = p.fg;
  const lines = wrapCanvasText(ctx, opts.quote, 820);
  const lineHeight = fontSize * 1.55;
  const totalHeight = lines.length * lineHeight;
  let y = 650 - totalHeight / 2 + fontSize / 2;
  lines.forEach((line) => {
    ctx.fillText(line, 540, y);
    y += lineHeight;
  });

  // Divider & Attribution
  ctx.strokeStyle = p.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(460, 1020);
  ctx.lineTo(620, 1020);
  ctx.stroke();

  ctx.font = '500 30px "Hind Siliguri", "Noto Sans Bengali", sans-serif';
  ctx.fillStyle = p.fg;
  ctx.globalAlpha = 0.9;
  ctx.fillText(opts.attribution, 540, 1085);

  ctx.globalAlpha = 1;
  ctx.font = '700 30px "Noto Serif Bengali", serif';
  ctx.fillStyle = p.accent;
  ctx.fillText('অপেক্ষা', 540, 1215);

  const link = document.createElement('a');
  link.download = opts.filename;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function downloadWallPosterPng(poster: WallImage): void {
  downloadQuoteCardPng({
    filename: `opekkha-${poster.id}.png`,
    category: poster.category,
    quote: poster.quote,
    attribution: poster.attribution,
    palette: poster.palette,
  });
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function extractHeadings(body: string): { id: string; text: string; level: 2 | 3 }[] {
  return body
    // CMS text can arrive with CRLF line endings; normalise so block splitting works.
    .replace(/\r\n?/g, '\n')
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter((block) => block.startsWith('## ') || block.startsWith('### '))
    .map((block, index) => {
      const level: 2 | 3 = block.startsWith('### ') ? 3 : 2;
      return {
        id: `sec-${index}`,
        text: block.replace(/^#{2,3}\s+/, '').trim(),
        level,
      };
    });
}

export function getLocalDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(date = new Date()): string {
  return getLocalDateKey(date).slice(0, 7);
}

export function computeReadingStreak(activeDates: string[]): { current: number; best: number } {
  const unique = Array.from(new Set(activeDates.filter(Boolean))).sort();
  if (unique.length === 0) return { current: 0, best: 0 };

  // Compute longest streak across all recorded dates
  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    const prev = new Date(`${unique[i - 1]}T12:00:00`);
    const curr = new Date(`${unique[i]}T12:00:00`);
    const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
    if (diffDays === 1) {
      run += 1;
      if (run > best) best = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }

  // Compute current streak ending today or yesterday
  const set = new Set(unique);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayKey = getLocalDateKey(today);
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  let anchor: Date | null = null;
  if (set.has(todayKey)) anchor = today;
  else if (set.has(yesterdayKey)) anchor = yesterday;

  let current = 0;
  if (anchor) {
    const cursor = new Date(anchor);
    while (set.has(getLocalDateKey(cursor))) {
      current += 1;
      cursor.setDate(cursor.getDate() - 1);
    }
  }

  return { current, best: Math.max(best, current) };
}

const BN_DAY_INITIALS = ['র', 'সো', 'ম', 'বু', 'বৃ', 'শু', 'শ'];

export function getLast7DaysActivity(activeDates: string[]): { key: string; label: string; active: boolean; isToday: boolean }[] {
  const set = new Set(activeDates);
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const items: { key: string; label: string; active: boolean; isToday: boolean }[] = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = getLocalDateKey(d);
    items.push({
      key,
      label: BN_DAY_INITIALS[d.getDay()],
      active: set.has(key),
      isToday: offset === 0,
    });
  }
  return items;
}

