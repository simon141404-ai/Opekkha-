import {
  Article,
  BookmarkItem,
  Poem,
  ReadingGoalState,
  ReadingHistoryItem,
  ReadingNote,
  UserProfile,
} from '../types';
import { toBnNum } from './helpers';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPrintDocument(title: string, bodyHtml: string, siteName: string): string {
  const safeTitle = escapeHtml(title);
  const safeSite = escapeHtml(siteName);
  return `<!doctype html>
<html lang="bn">
  <head>
    <meta charset="UTF-8" />
    <title>${safeTitle} — ${safeSite}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Hind+Siliguri:wght@400;500;600;700&family=Noto+Serif+Bengali:wght@400;500;600;700&display=swap"
      rel="stylesheet"
    />
    <style>
      @page {
        size: A4;
        margin: 18mm 18mm 20mm 18mm;
      }
      * {
        box-sizing: border-box;
      }
      html,
      body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #1f1d1a;
        font-family: 'Noto Serif Bengali', Georgia, serif;
        line-height: 1.85;
        font-size: 11.5pt;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      .pdf-masthead {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        border-bottom: 1.5px solid #286b4b;
        padding-bottom: 8px;
        margin-bottom: 22px;
        font-family: 'Hind Siliguri', sans-serif;
      }
      .pdf-brand {
        font-family: 'Noto Serif Bengali', serif;
        font-size: 15pt;
        font-weight: 700;
        color: #286b4b;
        letter-spacing: 0.01em;
      }
      .pdf-label {
        font-size: 8.5pt;
        color: #66615a;
      }
      h1.pdf-title {
        font-family: 'Noto Serif Bengali', serif;
        font-size: 22pt;
        font-weight: 700;
        line-height: 1.32;
        margin: 0 0 10px 0;
        color: #181614;
      }
      .pdf-subtitle {
        font-size: 12pt;
        color: #4f4a44;
        margin: 0 0 14px 0;
        line-height: 1.65;
      }
      .pdf-meta {
        font-family: 'Hind Siliguri', sans-serif;
        font-size: 9pt;
        color: #66615a;
        padding: 8px 0 14px 0;
        margin-bottom: 20px;
        border-bottom: 1px solid #e5e0d6;
      }
      .pdf-cover {
        width: 100%;
        max-height: 260px;
        object-fit: cover;
        border-radius: 6px;
        margin: 0 0 20px 0;
        border: 1px solid #e5e0d6;
      }
      .pdf-body p {
        margin: 0 0 12px 0;
        text-align: justify;
        orphans: 3;
        widows: 3;
      }
      .pdf-body h2 {
        font-size: 14.5pt;
        font-weight: 700;
        color: #1e4d36;
        margin: 22px 0 8px 0;
        break-after: avoid;
      }
      .pdf-body h3 {
        font-size: 12.5pt;
        font-weight: 600;
        color: #2c2925;
        margin: 18px 0 6px 0;
        break-after: avoid;
      }
      .pdf-body blockquote {
        margin: 16px 0;
        padding: 10px 16px;
        border-left: 3px solid #286b4b;
        background: #f6f3ed;
        color: #2f2a24;
        font-style: italic;
        break-inside: avoid;
      }
      .pdf-figure {
        margin: 18px 0;
        break-inside: avoid;
      }
      .pdf-figure img {
        width: 100%;
        max-height: 260px;
        object-fit: cover;
        border-radius: 4px;
        border: 1px solid #e5e0d6;
      }
      .pdf-figure figcaption {
        font-family: 'Hind Siliguri', sans-serif;
        font-size: 8.5pt;
        color: #66615a;
        text-align: center;
        margin-top: 6px;
      }
      .pdf-poem {
        white-space: pre-line;
        font-size: 13pt;
        line-height: 2;
        margin: 24px 0;
        padding-left: 14px;
        border-left: 2px solid #c99848;
      }
      .pdf-stats-grid {
        display: table;
        width: 100%;
        border-collapse: separate;
        border-spacing: 10px 0;
        margin: 14px -10px 22px -10px;
        break-inside: avoid;
      }
      .pdf-stat-card {
        display: table-cell;
        width: 25%;
        border: 1px solid #dfd9cd;
        background: #faf8f4;
        padding: 12px 14px;
        border-radius: 6px;
        font-family: 'Hind Siliguri', sans-serif;
      }
      .pdf-stat-label {
        font-size: 8.5pt;
        color: #66615a;
      }
      .pdf-stat-value {
        font-family: 'Noto Serif Bengali', serif;
        font-size: 16pt;
        font-weight: 700;
        color: #286b4b;
        margin-top: 4px;
      }
      .pdf-section-title {
        font-family: 'Noto Serif Bengali', serif;
        font-size: 13.5pt;
        font-weight: 700;
        color: #181614;
        border-bottom: 1px solid #e5e0d6;
        padding-bottom: 5px;
        margin: 22px 0 12px 0;
        break-after: avoid;
      }
      table.pdf-table {
        width: 100%;
        border-collapse: collapse;
        font-family: 'Hind Siliguri', sans-serif;
        font-size: 9.5pt;
      }
      table.pdf-table th {
        text-align: left;
        padding: 8px;
        border-bottom: 1.5px solid #286b4b;
        color: #1e4d36;
        font-weight: 600;
      }
      table.pdf-table td {
        padding: 7px 8px;
        border-bottom: 1px solid #ece7dd;
        vertical-align: top;
      }
      .pdf-note-item {
        border-left: 2.5px solid #c99848;
        padding: 6px 12px;
        margin-bottom: 12px;
        background: #faf8f4;
        break-inside: avoid;
      }
      .pdf-footer {
        margin-top: 28px;
        padding-top: 10px;
        border-top: 1px solid #e5e0d6;
        display: flex;
        justify-content: space-between;
        font-family: 'Hind Siliguri', sans-serif;
        font-size: 8.5pt;
        color: #777168;
      }
    </style>
  </head>
  <body>
    <div class="pdf-masthead">
      <span class="pdf-brand">${safeSite}</span>
      <span class="pdf-label">ডিজিটাল প্রকাশনা ও পাঠক সংস্করণ · PDF</span>
    </div>
    ${bodyHtml}
    <div class="pdf-footer">
      <span>প্রকাশিত: ${safeSite}</span>
      <span>প্রস্তুতের তারিখ: ${escapeHtml(toBnNum(new Date().toLocaleDateString('bn-BD')))}</span>
    </div>
  </body>
</html>`;
}

function triggerIframePrint(html: string): boolean {
  try {
    const iframe = document.createElement('iframe');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc || !iframe.contentWindow) {
      iframe.remove();
      return false;
    }

    doc.open();
    doc.write(html);
    doc.close();

    const win = iframe.contentWindow;
    const cleanup = () => {
      window.setTimeout(() => {
        iframe.remove();
      }, 600);
    };

    const runPrint = () => {
      try {
        win.focus();
        win.print();
      } catch {
        // fallback to parent window print
        window.print();
      } finally {
        cleanup();
      }
    };

    const waitForAssets = () => {
      const fontsReady =
        'fonts' in doc && doc.fonts?.ready
          ? doc.fonts.ready.catch(() => undefined)
          : Promise.resolve();
      const timeout = new Promise<void>((resolve) => window.setTimeout(resolve, 900));
      void Promise.race([fontsReady, timeout]).then(() => {
        window.setTimeout(runPrint, 120);
      });
    };

    if (doc.readyState === 'complete') {
      waitForAssets();
    } else {
      iframe.onload = waitForAssets;
      window.setTimeout(waitForAssets, 800);
    }

    return true;
  } catch {
    return false;
  }
}

function renderArticleBlocksToHtml(body: string): string {
  return body
    .split(/\n\n+/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      if (trimmed.startsWith('## ')) {
        return `<h2>${escapeHtml(trimmed.replace(/^##\s+/, ''))}</h2>`;
      }
      if (trimmed.startsWith('### ')) {
        return `<h3>${escapeHtml(trimmed.replace(/^###\s+/, ''))}</h3>`;
      }
      if (trimmed.startsWith('> ')) {
        return `<blockquote>${escapeHtml(trimmed.replace(/^>\s+/, ''))}</blockquote>`;
      }
      const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
      if (imgMatch && /^https?:|^data:image\//i.test(imgMatch[2])) {
        return `<figure class="pdf-figure"><img src="${escapeHtml(imgMatch[2])}" alt="${escapeHtml(imgMatch[1])}" />${
          imgMatch[1] ? `<figcaption>${escapeHtml(imgMatch[1])}</figcaption>` : ''
        }</figure>`;
      }
      const audioMatch = trimmed.match(/^\[(.*?)\]\((https?:\/\/[^\s)]+)\)$/i);
      if (audioMatch) {
        return `<p><strong>${escapeHtml(audioMatch[1] || 'সংযুক্ত অডিও')}:</strong> ${escapeHtml(audioMatch[2])}</p>`;
      }
      return `<p>${escapeHtml(trimmed).replace(/\n/g, '<br />')}</p>`;
    })
    .join('\n');
}

export function exportArticleToPdf(article: Article, siteName = 'অপেক্ষা'): boolean {
  const coverHtml = article.image
    ? `<img class="pdf-cover" src="${escapeHtml(article.image)}" alt="${escapeHtml(article.title)}" />`
    : '';
  const tagsHtml =
    article.tags && article.tags.length > 0
      ? `<p style="font-family: 'Hind Siliguri', sans-serif; font-size: 9pt; color: #66615a; margin-top: 20px;"><strong>ট্যাগসমূহ:</strong> ${article.tags
          .map((t) => `#${escapeHtml(t)}`)
          .join(' · ')}</p>`
      : '';

  const bodyHtml = `
    <h1 class="pdf-title">${escapeHtml(article.title)}</h1>
    ${article.subtitle ? `<p class="pdf-subtitle">${escapeHtml(article.subtitle)}</p>` : ''}
    <div class="pdf-meta">
      লেখক: <strong>${escapeHtml(article.authorName)}</strong> · বিভাগ: ${escapeHtml(article.category)} · প্রকাশ: ${escapeHtml(
        article.publishDate
      )} · পাঠ সময়: ${toBnNum(article.readTimeMinutes)} মিনিট
    </div>
    ${coverHtml}
    <div class="pdf-body">
      ${renderArticleBlocksToHtml(article.body)}
    </div>
    ${tagsHtml}
  `;

  return triggerIframePrint(buildPrintDocument(article.title, bodyHtml, siteName));
}

export function exportPoemToPdf(poem: Poem, siteName = 'অপেক্ষা'): boolean {
  const bodyHtml = `
    <h1 class="pdf-title">${escapeHtml(poem.title)}</h1>
    <div class="pdf-meta">
      কবি: <strong>${escapeHtml(poem.authorName)}</strong> · ভাবনা: ${escapeHtml(poem.theme)} · প্রকাশ: ${escapeHtml(poem.publishDate)}
    </div>
    <div class="pdf-poem">${escapeHtml(poem.stanzas)}</div>
  `;
  return triggerIframePrint(buildPrintDocument(poem.title, bodyHtml, siteName));
}

export function exportReadingReportToPdf(opts: {
  siteName?: string;
  user: UserProfile | null;
  goal: ReadingGoalState;
  monthlyCompleted: number;
  currentStreak: number;
  bestStreak: number;
  history: ReadingHistoryItem[];
  bookmarks: BookmarkItem[];
  notes: ReadingNote[];
}): boolean {
  const siteName = opts.siteName || 'অপেক্ষা';
  const readerName = opts.user?.displayName || 'পাঠক';
  const pct = opts.goal.monthlyTarget > 0 ? Math.min(100, Math.round((opts.monthlyCompleted / opts.goal.monthlyTarget) * 100)) : 0;

  const historyRows =
    opts.history.length > 0
      ? opts.history
          .slice(0, 30)
          .map(
            (h) => `<tr>
              <td>${escapeHtml(h.title)}</td>
              <td>${escapeHtml(h.category)}</td>
              <td style="text-align:right;">${toBnNum(h.progress)}%</td>
              <td>${escapeHtml(h.lastReadAt)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="4" style="color:#66615a;text-align:center;padding:14px;">এখনো কোনো পড়ার ইতিহাস যুক্ত হয়নি।</td></tr>`;

  const notesHtml =
    opts.notes.length > 0
      ? opts.notes
          .slice(0, 25)
          .map(
            (n) => `<div class="pdf-note-item">
              <div style="font-family:'Hind Siliguri',sans-serif;font-size:9pt;font-weight:600;color:#286b4b;">${escapeHtml(
                n.articleTitle
              )}</div>
              ${
                n.quote
                  ? `<div style="font-style:italic;color:#4f4a44;font-size:10.5pt;margin:4px 0;">“${escapeHtml(n.quote)}”</div>`
                  : ''
              }
              <div style="font-size:10.5pt;">${escapeHtml(n.note)}</div>
            </div>`
          )
          .join('')
      : `<p style="font-family:'Hind Siliguri',sans-serif;font-size:9.5pt;color:#66615a;">কোনো ব্যক্তিগত নোট সংরক্ষিত নেই।</p>`;

  const bookmarksRows =
    opts.bookmarks.length > 0
      ? opts.bookmarks
          .slice(0, 25)
          .map(
            (b) => `<tr>
              <td>${escapeHtml(b.title)}</td>
              <td>${escapeHtml(b.subtitle || b.itemType)}</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="2" style="color:#66615a;text-align:center;padding:12px;">কোনো সংরক্ষিত লেখা নেই।</td></tr>`;

  const bodyHtml = `
    <h1 class="pdf-title">পাঠকের মাসিক পড়ার রিপোর্ট</h1>
    <div class="pdf-meta">
      পাঠক: <strong>${escapeHtml(readerName)}</strong>${
        opts.user?.email ? ` · ${escapeHtml(opts.user.email)}` : ''
      } · মাসিক অগ্রগতি: ${toBnNum(pct)}%
    </div>

    <div class="pdf-stats-grid">
      <div class="pdf-stat-card">
        <div class="pdf-stat-label">মাসিক লক্ষ্য</div>
        <div class="pdf-stat-value">${toBnNum(opts.monthlyCompleted)} / ${toBnNum(opts.goal.monthlyTarget)}</div>
      </div>
      <div class="pdf-stat-card">
        <div class="pdf-stat-label">বর্তমান স্ট্রিক</div>
        <div class="pdf-stat-value">${toBnNum(opts.currentStreak)} দিন</div>
      </div>
      <div class="pdf-stat-card">
        <div class="pdf-stat-label">সর্বোচ্চ স্ট্রিক</div>
        <div class="pdf-stat-value">${toBnNum(opts.bestStreak)} দিন</div>
      </div>
      <div class="pdf-stat-card">
        <div class="pdf-stat-label">সংরক্ষিত ও নোট</div>
        <div class="pdf-stat-value">${toBnNum(opts.bookmarks.length)} / ${toBnNum(opts.notes.length)}</div>
      </div>
    </div>

    <h2 class="pdf-section-title">পড়ার ইতিহাস</h2>
    <table class="pdf-table">
      <thead>
        <tr>
          <th>শিরোনাম</th>
          <th>বিভাগ</th>
          <th style="text-align:right;">অগ্রগতি</th>
          <th>শেষ পাঠ</th>
        </tr>
      </thead>
      <tbody>${historyRows}</tbody>
    </table>

    <h2 class="pdf-section-title">ব্যক্তিগত নোট ও উদ্ধৃতি</h2>
    ${notesHtml}

    <h2 class="pdf-section-title">সংরক্ষিত তালিকা</h2>
    <table class="pdf-table">
      <thead>
        <tr>
          <th>শিরোনাম</th>
          <th>ধরন / বিভাগ</th>
        </tr>
      </thead>
      <tbody>${bookmarksRows}</tbody>
    </table>
  `;

  return triggerIframePrint(buildPrintDocument('পাঠকের মাসিক পড়ার রিপোর্ট', bodyHtml, siteName));
}
