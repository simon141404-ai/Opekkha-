import { Article, ContentStatus, ContentType, MediaAssetType } from '../types';
import { sanitizeId, toBnNum } from './helpers';

export const STATUS_META: Record<ContentStatus, { label: string; color: string; bg: string }> = {
  published: { label: 'প্রকাশিত', color: '#1E6142', bg: 'rgba(40, 107, 75, 0.14)' },
  draft: { label: 'খসড়া', color: '#6B6258', bg: 'rgba(107, 98, 88, 0.14)' },
  pending_review: { label: 'পর্যালোচনায়', color: '#9A6316', bg: 'rgba(201, 152, 72, 0.18)' },
  approved: { label: 'অনুমোদিত', color: '#1E5F6E', bg: 'rgba(30, 95, 110, 0.14)' },
  scheduled: { label: 'নির্ধারিত সময়', color: '#3949AB', bg: 'rgba(57, 73, 171, 0.14)' },
  archived: { label: 'আর্কাইভ', color: '#5A5A5A', bg: 'rgba(90, 90, 90, 0.14)' },
  trash: { label: 'ট্র্যাশ', color: '#B44332', bg: 'rgba(180, 67, 50, 0.14)' },
};

export const CONTENT_TYPES: { id: ContentType; label: string; desc: string }[] = [
  { id: 'article', label: 'সাধারণ আর্টিকেল', desc: 'প্রবন্ধ, বিশ্লেষণ ও মতামত' },
  { id: 'history', label: 'ইতিহাসের পাতা', desc: 'মুসলিম সভ্যতা ও ঐতিহাসিক অধ্যায়' },
  { id: 'poem', label: 'কবিতা', desc: 'বাংলা কবিতা ও পঙক্তি' },
  { id: 'pearl', label: 'ছড়ানো মুক্তা', desc: 'সংক্ষিপ্ত উদ্ধৃতি ও নোট' },
  { id: 'wall', label: 'দেওয়াল চিত্র', desc: 'বাণী পোস্টার ও গ্রাফিক্স' },
  { id: 'ramadan', label: 'রামাদান লেখা', desc: 'রমজান প্রস্তুতি ও আমল' },
  { id: 'parenting', label: 'প্যারেন্টিং লেখা', desc: 'পরিবার ও সন্তান প্রতিপালন' },
  { id: 'audio', label: 'অডিও কনটেন্ট', desc: 'অডিওবুক ও আলোচনা' },
  { id: 'video', label: 'ভিডিও কনটেন্ট', desc: 'ভিডিও এমবেড ও লেকচার' },
  { id: 'series', label: 'সিরিজ', desc: 'ধারাবাহিক অডিও/লেখা সিরিজ' },
  { id: 'episode', label: 'সিরিজের পর্ব', desc: 'বিদ্যমান সিরিজে নতুন পর্ব' },
  { id: 'special', label: 'বিশেষ কনটেন্ট', desc: 'সম্পাদকীয় বা ফিচার' },
];

export const TIMEZONES = [
  'Asia/Dhaka',
  'Asia/Kolkata',
  'Asia/Riyadh',
  'Europe/London',
  'America/New_York',
  'UTC',
];

export function computeWordStats(text: string): { words: number; chars: number; readMinutes: number } {
  const clean = text.replace(/[#>*_`~[\]()-]/g, ' ').trim();
  const words = clean ? clean.split(/\s+/).filter(Boolean).length : 0;
  const chars = text.length;
  const readMinutes = Math.max(1, Math.ceil(words / 180));
  return { words, chars, readMinutes };
}

export function slugifyCms(raw: string): string {
  const ascii = sanitizeId(raw);
  if (ascii && !ascii.startsWith('item-')) return ascii;
  return `post-${Date.now().toString(36)}`;
}

export function hasSlugConflict(slug: string, articles: Article[], ignoreId?: string): boolean {
  const clean = slug.trim().toLowerCase();
  if (!clean) return false;
  return articles.some((a) => a.id !== ignoreId && a.slug.toLowerCase() === clean && a.status !== 'trash');
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${toBnNum(bytes)} B`;
  if (bytes < 1024 * 1024) return `${toBnNum((bytes / 1024).toFixed(1))} KB`;
  return `${toBnNum((bytes / (1024 * 1024)).toFixed(2))} MB`;
}

export function detectMediaType(mime: string, filename = ''): MediaAssetType {
  const m = mime.toLowerCase();
  const f = filename.toLowerCase();
  if (m.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|svg)$/.test(f)) return 'image';
  if (m.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg)$/.test(f)) return 'audio';
  if (m.startsWith('video/') || /\.(mp4|webm|mov)$/.test(f)) return 'video';
  return 'document';
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Lightweight RFC-4180 CSV parser supporting Bengali UTF-8 and quoted multiline cells.
 */
export function parseCsvText(raw: string): { headers: string[]; rows: Record<string, string>[] } {
  const text = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const records: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      if (row.some((c) => c.trim().length > 0)) records.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim().length > 0)) records.push(row);

  if (records.length === 0) return { headers: [], rows: [] };
  const headers = records[0].map((h) => h.trim());
  const rows = records.slice(1).map((r) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (r[idx] ?? '').trim();
    });
    return obj;
  });
  return { headers, rows };
}

export function parseMarkdownWithFrontmatter(filename: string, raw: string): Record<string, string> {
  const cleaned = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const out: Record<string, string> = {
    title: filename.replace(/\.(md|markdown|txt)$/i, '').replace(/[-_]+/g, ' '),
    body: cleaned.trim(),
  };

  const fmMatch = cleaned.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (fmMatch) {
    fmMatch[1].split('\n').forEach((line) => {
      const idx = line.indexOf(':');
      if (idx > 0) {
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
        out[key] = val;
      }
    });
    out.body = fmMatch[2].trim();
  }
  return out;
}

export function computeLineDiff(oldText: string, newText: string): { type: 'same' | 'added' | 'removed'; line: string }[] {
  const oldLines = oldText.split('\n');
  const newLines = newText.split('\n');
  const oldSet = new Set(oldLines);
  const newSet = new Set(newLines);
  const diff: { type: 'same' | 'added' | 'removed'; line: string }[] = [];

  oldLines.forEach((line) => {
    if (!newSet.has(line)) diff.push({ type: 'removed', line });
  });
  newLines.forEach((line) => {
    if (!oldSet.has(line)) diff.push({ type: 'added', line });
    else diff.push({ type: 'same', line });
  });
  return diff.slice(0, 120);
}

export function formatDateTimeLocal(iso?: string): string {
  if (!iso) {
    const d = new Date();
    d.setHours(d.getHours() + 2, 0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function formatScheduleDisplay(iso?: string, timezone = 'Asia/Dhaka'): string {
  if (!iso) return 'নির্ধারিত নয়';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString('bn-BD', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return d.toLocaleString();
  }
}

export function buildCsvTemplate(): string {
  return [
    'title,subtitle,body,category,authorName,tags,slug,publishDate',
    '"নীরবতার শক্তি","কোলাহলের ভিড়ে নিজেকে খুঁজে পাওয়া","## প্রথম অধ্যায়\n\nনীরবতা মানে কেবল চুপ থাকা নয়, বরং অন্তরকে শোনা।","আত্মশুদ্ধি","অপেক্ষা সম্পাদকীয়","আত্মশুদ্ধি;মনন","power-of-silence","২৩ ডিসেম্বর ২০২৬"',
  ].join('\n');
}

export function buildJsonTemplate(): string {
  return JSON.stringify(
    [
      {
        title: 'জ্ঞানের পথে ধৈর্য',
        subtitle: 'পড়ার অভ্যাস গড়ে তোলার সহজ কিছু উপায়',
        body: '## শুরু হোক ছোট পদক্ষেপে\n\nপ্রতিদিন মাত্র পনেরো মিনিট মনোযোগ দিয়ে পড়াশোনা করলেই বছরে একাধিক বই শেষ করা সম্ভব।',
        category: 'জীবনদর্শন',
        authorName: 'অপেক্ষা সম্পাদকীয়',
        tags: ['পড়াশোনা', 'অভ্যাস'],
        slug: 'patience-in-learning',
        publishDate: '২৩ ডিসেম্বর ২০২৬',
      },
    ],
    null,
    2
  );
}
