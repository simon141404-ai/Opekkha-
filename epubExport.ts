import JSZip from 'jszip';
import { Article, Series } from '../types';

export interface EpubExportResult {
  ok: boolean;
  filename?: string;
  error?: string;
}

function escapeXml(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function makeSafeSlug(article: Article): string {
  const base = (article.slug || article.id || 'article').trim();
  const cleaned = base
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09FF-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return cleaned || `opekkha-${article.id}`;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function detectImageMeta(mime: string, url: string): { ext: string; mediaType: string } {
  const lower = (mime || '').toLowerCase();
  if (lower.includes('png') || /\.png(\?|$)/i.test(url)) {
    return { ext: 'png', mediaType: 'image/png' };
  }
  if (lower.includes('webp') || /\.webp(\?|$)/i.test(url)) {
    return { ext: 'webp', mediaType: 'image/webp' };
  }
  if (lower.includes('gif') || /\.gif(\?|$)/i.test(url)) {
    return { ext: 'gif', mediaType: 'image/gif' };
  }
  return { ext: 'jpg', mediaType: 'image/jpeg' };
}

async function fetchCoverImage(url?: string): Promise<{ data: Uint8Array; ext: string; mediaType: string } | null> {
  if (!url || !url.trim()) return null;
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size || (blob.type && !blob.type.startsWith('image/'))) return null;
    const buf = await blob.arrayBuffer();
    const meta = detectImageMeta(blob.type, url);
    return {
      data: new Uint8Array(buf),
      ext: meta.ext,
      mediaType: meta.mediaType,
    };
  } catch {
    // Gracefully skip cover embedding if blocked by CORS or offline
    return null;
  }
}

interface ParsedChapter {
  html: string;
  headings: { id: string; text: string }[];
}

function extractCleanBodyFromMarkdown(body: string): ParsedChapter {
  const blocks = (body || '').split(/\n\n+/);
  const parts: string[] = [];
  const headings: { id: string; text: string }[] = [];
  let hIdx = 0;

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('## ')) {
      const text = trimmed.replace(/^##\s+/, '').trim();
      const id = `sec-${hIdx++}`;
      headings.push({ id, text });
      parts.push(`<h2 id="${id}">${escapeXml(text)}</h2>`);
      continue;
    }

    if (trimmed.startsWith('### ')) {
      const text = trimmed.replace(/^###\s+/, '').trim();
      const id = `sec-${hIdx++}`;
      headings.push({ id, text });
      parts.push(`<h3 id="${id}">${escapeXml(text)}</h3>`);
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const text = trimmed.replace(/^>\s+/gm, '').trim();
      parts.push(`<blockquote><p>${escapeXml(text).replace(/\n/g, '<br/>')}</p></blockquote>`);
      continue;
    }

    const imgMatch = trimmed.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      const alt = escapeXml(imgMatch[1] || '');
      const src = escapeXml(imgMatch[2] || '');
      if (src.startsWith('https://') || src.startsWith('http://')) {
        parts.push(
          `<figure class="inline-figure"><img src="${src}" alt="${alt}"/>${
            alt ? `<figcaption>${alt}</figcaption>` : ''
          }</figure>`
        );
      }
      continue;
    }

    // Skip embedded audio player links in EPUB text export
    if (/^\[(.*?)\]\((https?:\/\/[^\s)]+\.(?:mp3|m4a|ogg|wav)(?:\?[^\s)]*)?)\)$/i.test(trimmed)) {
      continue;
    }

    // Simple unordered list detection
    if (/^[-*•]\s+/m.test(trimmed) && trimmed.split('\n').every((l) => /^[-*•]\s+/.test(l.trim()) || !l.trim())) {
      const items = trimmed
        .split('\n')
        .map((l) => l.trim().replace(/^[-*•]\s+/, '').trim())
        .filter(Boolean)
        .map((item) => `<li>${escapeXml(item)}</li>`)
        .join('\n');
      parts.push(`<ul>\n${items}\n</ul>`);
      continue;
    }

    parts.push(`<p>${escapeXml(trimmed).replace(/\n/g, '<br/>')}</p>`);
  }

  return { html: parts.join('\n    '), headings };
}

function sanitizeDomBodyToXhtml(container: HTMLElement): ParsedChapter {
  const clone = container.cloneNode(true) as HTMLElement;
  // Strip unnecessary UI chrome, ads, share buttons, navbars, scripts, audio widgets
  const removeSelectors = [
    'script',
    'style',
    'noscript',
    'iframe',
    'nav',
    'header',
    'footer',
    'aside',
    'button',
    'audio',
    'video',
    'form',
    'input',
    'textarea',
    'select',
    '.no-print',
    '.ad',
    '.ads',
    '[data-ad]',
    '[role="navigation"]',
    '[role="complementary"]',
  ];
  removeSelectors.forEach((sel) => {
    clone.querySelectorAll(sel).forEach((el) => el.remove());
  });

  const allowedTags = new Set([
    'p',
    'h2',
    'h3',
    'h4',
    'blockquote',
    'ul',
    'ol',
    'li',
    'strong',
    'b',
    'em',
    'i',
    'br',
    'hr',
    'figure',
    'figcaption',
    'img',
  ]);
  const headings: { id: string; text: string }[] = [];
  let hIdx = 0;

  const serializeNode = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeXml(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (!allowedTags.has(tag)) {
      return Array.from(el.childNodes).map(serializeNode).join('');
    }
    if (tag === 'br') return '<br/>';
    if (tag === 'hr') return '<hr/>';
    if (tag === 'img') {
      const src = el.getAttribute('src') || '';
      const alt = el.getAttribute('alt') || '';
      if (!src) return '';
      return `<img src="${escapeXml(src)}" alt="${escapeXml(alt)}"/>`;
    }

    const inner = Array.from(el.childNodes).map(serializeNode).join('');
    if ((tag === 'h2' || tag === 'h3') && inner.trim()) {
      const id = el.getAttribute('id') || `sec-${hIdx++}`;
      const plain = (el.textContent || '').trim();
      headings.push({ id, text: plain });
      return `<${tag} id="${escapeXml(id)}">${inner}</${tag}>`;
    }
    return `<${tag}>${inner}</${tag}>`;
  };

  const html = Array.from(clone.childNodes).map(serializeNode).join('\n    ').trim();
  return { html, headings };
}

function buildStylesCss(): string {
  return `@charset "UTF-8";

body {
  font-family: "Noto Serif Bengali", "Kalpurush", "SolaimanLipi", "Hind Siliguri", Georgia, serif;
  color: #1f2937;
  line-height: 1.85;
  margin: 0;
  padding: 1.25em 1.4em;
  text-align: left;
  background-color: #ffffff;
}

.article-header {
  margin-bottom: 1.8em;
  padding-bottom: 1.2em;
  border-bottom: 1px solid #d1d5db;
}

.category {
  font-size: 0.85em;
  font-weight: 600;
  color: #1b5e43;
  margin: 0 0 0.5em 0;
}

h1 {
  font-size: 1.75em;
  line-height: 1.32;
  color: #111827;
  margin: 0 0 0.5em 0;
  font-weight: 700;
}

.subtitle {
  font-size: 1.05em;
  line-height: 1.65;
  color: #4b5563;
  margin: 0 0 0.9em 0;
}

.meta {
  font-size: 0.88em;
  color: #6b7280;
  margin: 0;
}

h2 {
  font-size: 1.32em;
  line-height: 1.4;
  color: #111827;
  margin: 1.7em 0 0.6em 0;
  font-weight: 700;
}

h3 {
  font-size: 1.12em;
  line-height: 1.45;
  color: #1f2937;
  margin: 1.4em 0 0.5em 0;
  font-weight: 600;
}

p {
  margin: 0 0 1.2em 0;
  line-height: 1.85;
}

blockquote {
  margin: 1.5em 0;
  padding: 0.85em 1.2em;
  border-left: 3px solid #1b5e43;
  background-color: #f8faf8;
  color: #374151;
  font-style: italic;
}

blockquote p {
  margin: 0;
}

ul, ol {
  margin: 0.8em 0 1.2em 1.4em;
  padding: 0;
}

li {
  margin-bottom: 0.45em;
}

figure {
  margin: 1.4em 0;
  text-align: center;
}

img {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 0 auto;
  border-radius: 4px;
}

figcaption {
  font-size: 0.82em;
  color: #6b7280;
  margin-top: 0.45em;
}

.cover-page {
  margin: 0;
  padding: 0;
  text-align: center;
}

.cover-page img {
  max-width: 100%;
  max-height: 98vh;
  margin: 0 auto;
}

.epub-footer {
  margin-top: 2.5em;
  padding-top: 1em;
  border-top: 1px solid #e5e7eb;
  font-size: 0.82em;
  color: #6b7280;
  text-align: center;
}
`;
}

export async function exportSeriesToEpub(
  series: Series,
  siteName: string
): Promise<EpubExportResult> {
  try {
    const zip = new JSZip();

    // 1. Required uncompressed mimetype first
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

    // 2. META-INF/container.xml
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
    );

    // 3. CSS & optional cover image
    zip.file('OEBPS/styles.css', buildStylesCss());
    const cover = await fetchCoverImage(series.coverImage);
    const coverFileName = cover ? `images/cover.${cover.ext}` : null;

    const titleEsc = escapeXml(series.title);
    const descEsc = escapeXml(series.description || '');
    const authorEsc = escapeXml(series.authorName || siteName);
    const siteEsc = escapeXml(siteName || 'অপেক্ষা');
    const bookUuid = `urn:uuid:${generateUuid()}`;

    if (cover && coverFileName) {
      zip.file(`OEBPS/${coverFileName}`, cover.data);
      zip.file(
        'OEBPS/cover.xhtml',
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="bn" lang="bn">
<head>
  <meta charset="UTF-8"/>
  <title>${titleEsc}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body class="cover-page">
  <figure><img src="${escapeXml(coverFileName)}" alt="${titleEsc}"/></figure>
</body>
</html>`
      );
    }

    // 4. Create one clean XHTML chapter per episode
    const episodes = series.episodes || [];
    const navLines: string[] = [];
    const ncxPoints: string[] = [];
    const manifestChapters: string[] = [];
    const spineChapters: string[] = [];
    let playOrder = 1;

    if (coverFileName) {
      navLines.push(`<li><a href="cover.xhtml">প্রচ্ছদ</a></li>`);
      ncxPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>প্রচ্ছদ</text></navLabel>
      <content src="cover.xhtml"/>
    </navPoint>`);
      playOrder++;
    }

    episodes.forEach((ep, idx) => {
      const chId = `chapter${idx + 1}`;
      const fileName = `${chId}.xhtml`;
      const epTitle = escapeXml(ep.title);
      const epDate = escapeXml(ep.publishDate || '');
      const epSummary = escapeXml(ep.summary || '');
      const parsedTranscript = ep.transcript ? extractCleanBodyFromMarkdown(ep.transcript) : null;

      zip.file(
        `OEBPS/${fileName}`,
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="bn" lang="bn">
<head>
  <meta charset="UTF-8"/>
  <title>${epTitle}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <div class="article-header">
    <p class="category">${escapeXml(series.category || titleEsc)} • পর্ব ${ep.number}</p>
    <h1>${epTitle}</h1>
    ${epSummary ? `<p class="subtitle">${epSummary}</p>` : ''}
    <p class="meta">${titleEsc}${epDate ? ` • ${epDate}` : ''}</p>
  </div>
  <section class="article-body">
    ${
      parsedTranscript && parsedTranscript.html
        ? parsedTranscript.html
        : `<p>${epSummary || epTitle}</p>`
    }
  </section>
  <div class="epub-footer">
    <p>${siteEsc} — সিরিজ সংকলন</p>
  </div>
</body>
</html>`
      );

      navLines.push(`<li><a href="${fileName}">${epTitle}</a></li>`);
      ncxPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>${epTitle}</text></navLabel>
      <content src="${fileName}"/>
    </navPoint>`);
      playOrder++;
      manifestChapters.push(`<item id="${chId}" href="${fileName}" media-type="application/xhtml+xml"/>`);
      spineChapters.push(`<itemref idref="${chId}"/>`);
    });

    // 5. nav.xhtml & toc.ncx
    zip.file(
      'OEBPS/nav.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="bn" lang="bn">
<head>
  <meta charset="UTF-8"/>
  <title>সূচিপত্র</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>সূচিপত্র — ${titleEsc}</h1>
    <ol>
      ${navLines.join('\n      ')}
    </ol>
  </nav>
</body>
</html>`
    );

    zip.file(
      'OEBPS/toc.ncx',
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookUuid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${titleEsc}</text></docTitle>
  <docAuthor><text>${authorEsc}</text></docAuthor>
  <navMap>
${ncxPoints.join('\n')}
  </navMap>
</ncx>`
    );

    // 6. content.opf
    const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const dcDate = new Date().toISOString().slice(0, 10);
    const manifestItems = [
      `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
      `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
      `<item id="styles" href="styles.css" media-type="text/css"/>`,
      ...(cover && coverFileName
        ? [
            `<item id="cover-image" href="${escapeXml(coverFileName)}" media-type="${cover.mediaType}" properties="cover-image"/>`,
            `<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>`,
          ]
        : []),
      ...manifestChapters,
    ].join('\n    ');

    const spineItems = [
      ...(coverFileName ? [`<itemref idref="cover"/>`] : []),
      ...spineChapters,
    ].join('\n    ');

    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId" xml:lang="bn">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${bookUuid}</dc:identifier>
    <dc:title>${titleEsc}</dc:title>
    <dc:language>bn</dc:language>
    <dc:creator>${authorEsc}</dc:creator>
    <dc:publisher>${siteEsc}</dc:publisher>
    <dc:date>${dcDate}</dc:date>
    ${descEsc ? `<dc:description>${descEsc}</dc:description>` : ''}
    <meta property="dcterms:modified">${modifiedIso}</meta>
    ${coverFileName ? `<meta name="cover" content="cover-image"/>` : ''}
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine toc="ncx">
    ${spineItems}
  </spine>
</package>`
    );

    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/epub+zip',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const safeSlug = (series.slug || series.id || 'series')
      .toLowerCase()
      .replace(/[^a-z0-9\u0980-\u09FF-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'opekkha-series';
    const filename = `${safeSlug}.epub`;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    return { ok: true, filename };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Series EPUB generation failed',
    };
  }
}

export async function exportArticleToEpub(
  article: Article,
  siteName: string,
  contentElement?: HTMLElement | null
): Promise<EpubExportResult> {
  try {
    const zip = new JSZip();

    // 1. Required uncompressed mimetype MUST be the first entry in the archive
    zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

    // 2. META-INF/container.xml
    zip.file(
      'META-INF/container.xml',
      `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
    );

    // 3. Extract clean XHTML body content (strict UTF-8)
    const parsedFromDom = contentElement ? sanitizeDomBodyToXhtml(contentElement) : null;
    const chapter =
      parsedFromDom && parsedFromDom.html.length > 0
        ? parsedFromDom
        : extractCleanBodyFromMarkdown(article.body);

    // 4. Optional cover image embedding (CORS-safe graceful fallback)
    const cover = await fetchCoverImage(article.image);
    const coverFileName = cover ? `images/cover.${cover.ext}` : null;

    // 5. OEBPS/styles.css
    zip.file('OEBPS/styles.css', buildStylesCss());

    if (cover && coverFileName) {
      zip.file(`OEBPS/${coverFileName}`, cover.data);
      zip.file(
        'OEBPS/cover.xhtml',
        `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="bn" lang="bn">
<head>
  <meta charset="UTF-8"/>
  <title>${escapeXml(article.title)}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body class="cover-page">
  <figure>
    <img src="${escapeXml(coverFileName)}" alt="${escapeXml(article.title)}"/>
  </figure>
</body>
</html>`
      );
    }

    // 6. OEBPS/chapter1.xhtml
    const titleEsc = escapeXml(article.title);
    const subtitleEsc = escapeXml(article.subtitle || '');
    const authorEsc = escapeXml(article.authorName || siteName);
    const dateEsc = escapeXml(article.publishDate || '');
    const catEsc = escapeXml(article.category || '');
    const siteEsc = escapeXml(siteName || 'অপেক্ষা');

    zip.file(
      'OEBPS/chapter1.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="bn" lang="bn">
<head>
  <meta charset="UTF-8"/>
  <title>${titleEsc}</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <div class="article-header">
    ${catEsc ? `<p class="category">${catEsc}</p>` : ''}
    <h1>${titleEsc}</h1>
    ${subtitleEsc ? `<p class="subtitle">${subtitleEsc}</p>` : ''}
    <p class="meta">লেখক: ${authorEsc}${dateEsc ? ` • প্রকাশ: ${dateEsc}` : ''}</p>
  </div>
  ${
    coverFileName
      ? `<figure class="inline-figure"><img src="${escapeXml(coverFileName)}" alt="${titleEsc}"/></figure>`
      : ''
  }
  <section class="article-body">
    ${chapter.html}
  </section>
  <div class="epub-footer">
    <p>${siteEsc} — ডিজিটাল পাঠ সংস্করণ</p>
  </div>
</body>
</html>`
    );

    // 7. OEBPS/nav.xhtml (EPUB 3.0 Navigation Document)
    const navItems = [
      ...(coverFileName ? [`<li><a href="cover.xhtml">প্রচ্ছদ</a></li>`] : []),
      `<li><a href="chapter1.xhtml">${titleEsc}</a>${
        chapter.headings.length > 0
          ? `<ol>${chapter.headings
              .map((h) => `<li><a href="chapter1.xhtml#${escapeXml(h.id)}">${escapeXml(h.text)}</a></li>`)
              .join('')}</ol>`
          : ''
      }</li>`,
    ].join('\n        ');

    zip.file(
      'OEBPS/nav.xhtml',
      `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="bn" lang="bn">
<head>
  <meta charset="UTF-8"/>
  <title>সূচিপত্র</title>
  <link rel="stylesheet" type="text/css" href="styles.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>সূচিপত্র</h1>
    <ol>
        ${navItems}
    </ol>
  </nav>
</body>
</html>`
    );

    // 8. OEBPS/toc.ncx (EPUB 2 compatibility TOC)
    const bookUuid = `urn:uuid:${generateUuid()}`;
    let playOrder = 1;
    const ncxPoints: string[] = [];
    if (coverFileName) {
      ncxPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>প্রচ্ছদ</text></navLabel>
      <content src="cover.xhtml"/>
    </navPoint>`);
      playOrder++;
    }
    ncxPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>${titleEsc}</text></navLabel>
      <content src="chapter1.xhtml"/>
    </navPoint>`);
    playOrder++;

    for (const h of chapter.headings) {
      ncxPoints.push(`    <navPoint id="navPoint-${playOrder}" playOrder="${playOrder}">
      <navLabel><text>${escapeXml(h.text)}</text></navLabel>
      <content src="chapter1.xhtml#${escapeXml(h.id)}"/>
    </navPoint>`);
      playOrder++;
    }

    zip.file(
      'OEBPS/toc.ncx',
      `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookUuid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle><text>${titleEsc}</text></docTitle>
  <docAuthor><text>${authorEsc}</text></docAuthor>
  <navMap>
${ncxPoints.join('\n')}
  </navMap>
</ncx>`
    );

    // 9. OEBPS/content.opf (EPUB 3.0 Package Document)
    const modifiedIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const dcDate = new Date().toISOString().slice(0, 10);

    const manifestItems = [
      `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
      `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
      `<item id="styles" href="styles.css" media-type="text/css"/>`,
      ...(cover && coverFileName
        ? [
            `<item id="cover-image" href="${escapeXml(coverFileName)}" media-type="${cover.mediaType}" properties="cover-image"/>`,
            `<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>`,
          ]
        : []),
      `<item id="chapter1" href="chapter1.xhtml" media-type="application/xhtml+xml"/>`,
    ].join('\n    ');

    const spineItems = [
      ...(coverFileName ? [`<itemref idref="cover"/>`] : []),
      `<itemref idref="chapter1"/>`,
    ].join('\n    ');

    zip.file(
      'OEBPS/content.opf',
      `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="BookId" xml:lang="bn">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">${bookUuid}</dc:identifier>
    <dc:title>${titleEsc}</dc:title>
    <dc:language>bn</dc:language>
    <dc:creator>${authorEsc}</dc:creator>
    <dc:publisher>${siteEsc}</dc:publisher>
    <dc:date>${dcDate}</dc:date>
    ${subtitleEsc ? `<dc:description>${subtitleEsc}</dc:description>` : ''}
    <meta property="dcterms:modified">${modifiedIso}</meta>
    ${coverFileName ? `<meta name="cover" content="cover-image"/>` : ''}
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine toc="ncx">
    ${spineItems}
  </spine>
</package>`
    );

    // 10. Generate Blob and trigger browser download
    const blob = await zip.generateAsync({
      type: 'blob',
      mimeType: 'application/epub+zip',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const filename = `${makeSafeSlug(article)}.epub`;
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    return { ok: true, filename };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'EPUB generation failed',
    };
  }
}
