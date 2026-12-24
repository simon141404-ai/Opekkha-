import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Article, Author, CategoryInfo, ContentStatus } from '../../types';
import {
  buildCsvTemplate,
  buildJsonTemplate,
  computeWordStats,
  downloadTextFile,
  hasSlugConflict,
  parseCsvText,
  parseMarkdownWithFrontmatter,
  slugifyCms,
} from '../../utils/cmsUtils';
import { toBnNum } from '../../utils/helpers';

interface BulkImportViewProps {
  existingArticles: Article[];
  categories: CategoryInfo[];
  authors: Author[];
  defaultImportStatus: 'draft' | 'pending_review' | 'published';
  onImportArticles: (articles: Article[]) => void;
}

type ImportFormat = 'csv' | 'json' | 'markdown';

interface MappedRow {
  tempId: string;
  raw: Record<string, string>;
  title: string;
  subtitle: string;
  body: string;
  category: string;
  authorName: string;
  tags: string;
  slug: string;
  publishDate: string;
  image: string;
  errors: string[];
  warnings: string[];
}

const DEFAULT_MAPPING: Record<string, string> = {
  title: 'title',
  subtitle: 'subtitle',
  body: 'body',
  category: 'category',
  authorName: 'authorName',
  tags: 'tags',
  slug: 'slug',
  publishDate: 'publishDate',
  image: 'image',
};

export const BulkImportView: React.FC<BulkImportViewProps> = ({
  existingArticles,
  categories,
  authors,
  defaultImportStatus,
  onImportArticles,
}) => {
  const [format, setFormat] = useState<ImportFormat>('csv');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rawRows, setRawRows] = useState<Record<string, string>[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>(DEFAULT_MAPPING);
  const [importStatus, setImportStatus] = useState<ContentStatus>(defaultImportStatus);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [summary, setSummary] = useState<{ success: number; failed: number; failedRows: MappedRow[] } | null>(null);
  const [editedOverrides, setEditedOverrides] = useState<Record<string, Partial<MappedRow>>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  const validCategoryNames = useMemo(() => new Set(categories.map((c) => c.name)), [categories]);
  const existingTitles = useMemo(
    () => new Set(existingArticles.map((a) => a.title.trim().toLowerCase())),
    [existingArticles]
  );

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setSummary(null);
    setEditedOverrides({});
    setProgress(0);

    try {
      if (format === 'markdown') {
        const parsed: Record<string, string>[] = [];
        for (const file of Array.from(files)) {
          const text = await file.text();
          parsed.push(parseMarkdownWithFrontmatter(file.name, text));
        }
        setHeaders(['title', 'subtitle', 'body', 'category', 'authorName', 'tags', 'slug', 'publishDate', 'image']);
        setRawRows(parsed);
        setMapping(DEFAULT_MAPPING);
      } else if (format === 'json') {
        const text = await files[0].text();
        const json = JSON.parse(text);
        const arr = Array.isArray(json) ? json : [json];
        const normalized = arr.map((item) => {
          const row: Record<string, string> = {};
          Object.entries(item as Record<string, unknown>).forEach(([k, v]) => {
            row[k] = Array.isArray(v) ? v.join(';') : String(v ?? '');
          });
          return row;
        });
        const cols = Array.from(new Set(normalized.flatMap((r) => Object.keys(r))));
        setHeaders(cols);
        setRawRows(normalized);
        setMapping({
          title: cols.find((c) => /title|শিরোনাম/i.test(c)) || cols[0] || 'title',
          subtitle: cols.find((c) => /subtitle|excerpt|উপশিরোনাম/i.test(c)) || 'subtitle',
          body: cols.find((c) => /body|content|লেখা/i.test(c)) || 'body',
          category: cols.find((c) => /category|বিভাগ/i.test(c)) || 'category',
          authorName: cols.find((c) => /author|লেখক/i.test(c)) || 'authorName',
          tags: cols.find((c) => /tag|ট্যাগ/i.test(c)) || 'tags',
          slug: cols.find((c) => /slug|url/i.test(c)) || 'slug',
          publishDate: cols.find((c) => /date|তারিখ/i.test(c)) || 'publishDate',
          image: cols.find((c) => /image|cover|ছবি/i.test(c)) || 'image',
        });
      } else {
        const text = await files[0].text();
        const parsed = parseCsvText(text);
        setHeaders(parsed.headers);
        setRawRows(parsed.rows);
        setMapping({
          title: parsed.headers.find((c) => /title|শিরোনাম/i.test(c)) || parsed.headers[0] || 'title',
          subtitle: parsed.headers.find((c) => /subtitle|excerpt|উপশিরোনাম/i.test(c)) || 'subtitle',
          body: parsed.headers.find((c) => /body|content|লেখা/i.test(c)) || 'body',
          category: parsed.headers.find((c) => /category|বিভাগ/i.test(c)) || 'category',
          authorName: parsed.headers.find((c) => /author|লেখক/i.test(c)) || 'authorName',
          tags: parsed.headers.find((c) => /tag|ট্যাগ/i.test(c)) || 'tags',
          slug: parsed.headers.find((c) => /slug|url/i.test(c)) || 'slug',
          publishDate: parsed.headers.find((c) => /date|তারিখ/i.test(c)) || 'publishDate',
          image: parsed.headers.find((c) => /image|cover|ছবি/i.test(c)) || 'image',
        });
      }
    } catch {
      setSummary({ success: 0, failed: 1, failedRows: [] });
    }
  };

  const mappedRows: MappedRow[] = useMemo(() => {
    const seenSlugs = new Set<string>();
    const seenTitles = new Set<string>();

    return rawRows.map((raw, idx) => {
      const tempId = `row-${idx}`;
      const ov = editedOverrides[tempId] || {};
      const title = (ov.title ?? raw[mapping.title] ?? '').trim();
      const subtitle = (ov.subtitle ?? raw[mapping.subtitle] ?? '').trim();
      const body = (ov.body ?? raw[mapping.body] ?? '').trim();
      const category = (ov.category ?? raw[mapping.category] ?? categories[0]?.name ?? 'অন্যান্য').trim();
      const authorName = (ov.authorName ?? raw[mapping.authorName] ?? authors[0]?.name ?? 'অপেক্ষা সম্পাদকীয়').trim();
      const tags = (ov.tags ?? raw[mapping.tags] ?? '').trim();
      const rawSlug = (ov.slug ?? raw[mapping.slug] ?? '').trim();
      const slug = rawSlug || slugifyCms(title || `imported-${idx + 1}`);
      const publishDate = (ov.publishDate ?? raw[mapping.publishDate] ?? new Date().toLocaleDateString('bn-BD')).trim();
      const image = (ov.image ?? raw[mapping.image] ?? '').trim();

      const errors: string[] = [];
      const warnings: string[] = [];

      if (!title) errors.push('শিরোনাম অনুপস্থিত');
      if (!body) errors.push('মূল লেখা অনুপস্থিত');
      if (title && (existingTitles.has(title.toLowerCase()) || seenTitles.has(title.toLowerCase()))) {
        warnings.push('ডুপ্লিকেট শিরোনাম');
      }
      if (hasSlugConflict(slug, existingArticles) || seenSlugs.has(slug)) {
        warnings.push('Slug সংঘর্ষ (অটো রিনেম হবে)');
      }
      if (category && !validCategoryNames.has(category)) {
        warnings.push('নতুন/অপরিচিত ক্যাটাগরি');
      }

      if (title) seenTitles.add(title.toLowerCase());
      seenSlugs.add(slug);

      return { tempId, raw, title, subtitle, body, category, authorName, tags, slug, publishDate, image, errors, warnings };
    });
  }, [rawRows, mapping, editedOverrides, categories, authors, existingTitles, existingArticles, validCategoryNames]);

  const runImport = async (rowsToRun: MappedRow[]) => {
    setImporting(true);
    setProgress(0);
    const valid: Article[] = [];
    const failed: MappedRow[] = [];

    // Process in safe small batches
    const batchSize = 15;
    for (let i = 0; i < rowsToRun.length; i += batchSize) {
      const slice = rowsToRun.slice(i, i + batchSize);
      slice.forEach((row, sIdx) => {
        if (row.errors.length > 0) {
          failed.push(row);
          return;
        }
        const matchedAuthor = authors.find((a) => a.name.toLowerCase() === row.authorName.toLowerCase());
        let uniqueSlug = row.slug;
        if (hasSlugConflict(uniqueSlug, [...existingArticles, ...valid])) {
          uniqueSlug = `${uniqueSlug}-${Date.now().toString(36).slice(-4)}-${i + sIdx}`;
        }
        const stats = computeWordStats(row.body);
        const article: Article = {
          id: uniqueSlug,
          slug: uniqueSlug,
          title: row.title,
          subtitle: row.subtitle || row.body.replace(/[#>*]/g, '').slice(0, 120),
          excerpt: row.subtitle || row.body.slice(0, 140),
          body: row.body,
          category: row.category || 'অন্যান্য',
          section: row.category === 'ইতিহাস' ? 'history' : row.category === 'রামাদান' ? 'ramadan' : row.category === 'পরিবার ও প্যারেন্টিং' ? 'parenting' : 'article',
          contentType: 'article',
          authorId: matchedAuthor?.id || authors[0]?.id || 'opekkha-editorial',
          authorName: matchedAuthor?.name || row.authorName,
          image: row.image || undefined,
          readTimeMinutes: stats.readMinutes,
          views: 0,
          featured: false,
          status: importStatus,
          publishDate: row.publishDate,
          updatedAt: new Date().toISOString(),
          tags: row.tags
            .split(/[;,]/)
            .map((t) => t.trim())
            .filter(Boolean),
        };
        valid.push(article);
      });
      setProgress(Math.round(((i + slice.length) / rowsToRun.length) * 100));
      await new Promise((r) => window.setTimeout(r, 80));
    }

    if (valid.length > 0) onImportArticles(valid);
    setSummary({ success: valid.length, failed: failed.length, failedRows: failed });
    setImporting(false);
  };

  const downloadErrorReport = () => {
    if (!summary || summary.failedRows.length === 0) return;
    const csvLines = [
      'row,title,category,errors',
      ...summary.failedRows.map((r) =>
        [r.tempId, `"${r.title.replace(/"/g, '""')}"`, `"${r.category.replace(/"/g, '""')}"`, `"${r.errors.join('; ')}"`].join(',')
      ),
    ];
    downloadTextFile('opekkha-import-errors.csv', csvLines.join('\n'), 'text/csv;charset=utf-8');
  };

  const validCount = mappedRows.filter((r) => r.errors.length === 0).length;
  const errorCount = mappedRows.length - validCount;

  return (
    <div className="space-y-6">
      {/* Step 1: Select Format & Download Templates */}
      <div
        className="rounded-lg border p-5 space-y-4"
        style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-bold">বাল্ক ইমপোর্ট (একসঙ্গে অনেক লেখা)</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              CSV, JSON বা একাধিক Markdown (.md) ফাইল আপলোড করে যাচাই শেষে ব্যাচ আকারে ইমপোর্ট করুন।
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadTextFile('opekkha-sample.csv', buildCsvTemplate(), 'text/csv;charset=utf-8')}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <Download className="h-3.5 w-3.5" /> CSV নমুনা
            </button>
            <button
              type="button"
              onClick={() => downloadTextFile('opekkha-sample.json', buildJsonTemplate(), 'application/json')}
              className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs hover:bg-[var(--surface-muted)]"
              style={{ borderColor: 'var(--border)' }}
            >
              <Download className="h-3.5 w-3.5" /> JSON নমুনা
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            ['csv', 'CSV ফাইল'],
            ['json', 'JSON ফাইল'],
            ['markdown', 'Markdown (.md) ফাইল'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setFormat(id);
                setRawRows([]);
                setHeaders([]);
                setSummary(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border px-3.5 py-2 text-xs font-medium"
              style={{
                borderColor: format === id ? 'var(--primary)' : 'var(--border)',
                backgroundColor: format === id ? 'var(--primary)' : 'var(--bg)',
                color: format === id ? 'var(--primary-ink)' : 'var(--text)',
              }}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>

        <div
          className="rounded-md border-2 border-dashed p-6 text-center"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--bg)' }}
        >
          <Upload className="h-6 w-6 mx-auto mb-2" style={{ color: 'var(--primary)' }} />
          <p className="text-sm font-medium">
            {format === 'markdown' ? 'এক বা একাধিক .md ফাইল নির্বাচন করুন' : `${format.toUpperCase()} ফাইল আপলোড করুন`}
          </p>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="mt-3 rounded-md px-4 py-2 text-xs font-semibold"
            style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
          >
            ফাইল বাছুন
          </button>
          <input
            ref={fileRef}
            type="file"
            multiple={format === 'markdown'}
            accept={format === 'csv' ? '.csv,.txt' : format === 'json' ? '.json' : '.md,.markdown,.txt'}
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Step 2: Column Mapping */}
      {headers.length > 0 && format !== 'markdown' && (
        <div
          className="rounded-lg border p-5 space-y-4"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <h3 className="text-sm font-bold">কলাম ম্যাপিং</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
            {Object.entries({
              title: 'Title *',
              body: 'Content *',
              subtitle: 'Subtitle',
              category: 'Category',
              authorName: 'Author',
              tags: 'Tags',
              slug: 'Slug',
              publishDate: 'Publish Date',
              image: 'Image URL',
            }).map(([field, label]) => (
              <div key={field}>
                <label className="block mb-1 font-medium" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </label>
                <select
                  value={mapping[field] || ''}
                  onChange={(e) => setMapping({ ...mapping, [field]: e.target.value })}
                  className="w-full rounded border px-2 py-1.5 outline-none"
                  style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
                >
                  <option value="">-- বাদ দিন --</option>
                  {headers.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Step 3: Preview & Validation */}
      {mappedRows.length > 0 && (
        <div
          className="rounded-lg border overflow-hidden"
          style={{ borderColor: 'var(--border)', backgroundColor: 'var(--surface)' }}
        >
          <div className="p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ borderColor: 'var(--border)' }}>
            <div className="text-xs space-x-3 tabular-nums">
              <span className="font-semibold">মোট: {toBnNum(mappedRows.length)}</span>
              <span style={{ color: '#1E6142' }}>সঠিক: {toBnNum(validCount)}</span>
              {errorCount > 0 && <span style={{ color: '#B44332' }}>ত্রুটি: {toBnNum(errorCount)}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={importStatus}
                onChange={(e) => setImportStatus(e.target.value as ContentStatus)}
                className="rounded border px-2.5 py-1.5 text-xs outline-none"
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--text)' }}
              >
                <option value="draft">Draft হিসেবে ইমপোর্ট (নিরাপদ)</option>
                <option value="pending_review">Pending Review হিসেবে</option>
                <option value="published">সরাসরি Publish করুন</option>
              </select>
              <button
                type="button"
                disabled={importing || validCount === 0}
                onClick={() => void runImport(mappedRows)}
                className="inline-flex items-center gap-1.5 rounded-md px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {importing ? `ইমপোর্ট হচ্ছে ${toBnNum(progress)}%` : 'ইমপোর্ট নিশ্চিত করুন'}
              </button>
            </div>
          </div>

          {importing && (
            <div className="h-1.5 w-full" style={{ backgroundColor: 'var(--surface-muted)' }}>
              <div className="h-full transition-all" style={{ width: `${progress}%`, backgroundColor: 'var(--primary)' }} />
            </div>
          )}

          <div className="overflow-x-auto max-h-96">
            <table className="w-full text-xs">
              <thead className="sticky top-0" style={{ backgroundColor: 'var(--surface-muted)' }}>
                <tr>
                  <th className="text-left p-2.5">শিরোনাম (সম্পাদনাযোগ্য)</th>
                  <th className="text-left p-2.5">ক্যাটাগরি</th>
                  <th className="text-left p-2.5">লেখক</th>
                  <th className="text-left p-2.5">যাচাই অবস্থা</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border)' }}>
                {mappedRows.slice(0, 60).map((r) => (
                  <tr key={r.tempId}>
                    <td className="p-2.5 min-w-[200px]">
                      <input
                        type="text"
                        value={r.title}
                        onChange={(e) =>
                          setEditedOverrides((prev) => ({
                            ...prev,
                            [r.tempId]: { ...prev[r.tempId], title: e.target.value },
                          }))
                        }
                        className="w-full rounded border px-2 py-1 text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg)', borderColor: r.title ? 'var(--border)' : '#B44332', color: 'var(--text)' }}
                      />
                    </td>
                    <td className="p-2.5">{r.category}</td>
                    <td className="p-2.5">{r.authorName}</td>
                    <td className="p-2.5 space-y-0.5">
                      {r.errors.length > 0 ? (
                        <span className="inline-flex items-center gap-1" style={{ color: '#B44332' }}>
                          <AlertTriangle className="h-3 w-3" /> {r.errors.join(', ')}
                        </span>
                      ) : r.warnings.length > 0 ? (
                        <span style={{ color: '#9A6316' }}>{r.warnings.join(', ')}</span>
                      ) : (
                        <span style={{ color: '#1E6142' }}>প্রস্তুত</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import Summary */}
      {summary && (
        <div
          className="rounded-lg border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{ borderColor: 'var(--primary)', backgroundColor: 'var(--surface)' }}
        >
          <div className="text-sm">
            সফল ইমপোর্ট: <strong>{toBnNum(summary.success)}</strong> · ব্যর্থ: <strong>{toBnNum(summary.failed)}</strong>
          </div>
          {summary.failedRows.length > 0 && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={downloadErrorReport}
                className="inline-flex items-center gap-1 rounded border px-3 py-1.5 text-xs"
                style={{ borderColor: 'var(--border)' }}
              >
                <Download className="h-3.5 w-3.5" /> Error Report CSV
              </button>
              <button
                type="button"
                onClick={() => void runImport(summary.failedRows)}
                className="inline-flex items-center gap-1 rounded px-3 py-1.5 text-xs font-semibold"
                style={{ backgroundColor: 'var(--primary)', color: 'var(--primary-ink)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> ব্যর্থগুলো আবার চেষ্টা
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
