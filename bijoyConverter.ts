// Bijoy (SutonnyMJ / ANSI) to Unicode Bengali converter + HTML/Markdown interoperability helpers
// Supports vowels, consonants, kar signs, conjuncts/folas, reph reordering, and HTML-tag-safe conversion.

const REPH_TOKEN = '\uE000';
const IKAR_TOKEN = '\uE001';
const EKAR_TOKEN = '\uE002';
const OIKAR_TOKEN = '\uE003';

// Ordered longest/most-specific first so multi-byte SutonnyMJ sequences match accurately
const BIJOY_MULTI_MAP: [string, string][] = [
  ['wKš‘', 'কিন্তু'],
  ['A‡cÿv', 'অপেক্ষা'],
  ['evsjv‡`k', 'বাংলাদেশ'],
  ['evsjv', 'বাংলা'],
  ['Av', 'আ'],
  ['kÖ', 'শ্র'],
  ['cÖ', 'প্র'],
  ['MÖ', 'গ্র'],
  ['mÖ', 'স্র'],
  ['RÖ', 'জ্র'],
  ['eÖ', 'ব্র'],
  ['KÖ', 'ক্র'],
  ['ZÖ', 'ত্র'],
  ['dÖ', 'ফ্র'],
  ['`Ö', 'দ্র'],
  ['aª', 'ধ্র'],
  ['cª', 'প্র'],
  ['Mª', 'গ্র'],
  ['kª', 'শ্র'],
  ['mª', 'স্র'],
  ['eª', 'ব্র'],
  ['Kª', 'ক্র'],
  ['š‘', 'ন্তু'],
  ['šÍ', 'ন্ত'],
  ['š—', 'ন্ত'],
  ['š’', 'ন্থ'],
  ['š§', 'ন্ম'],
  ['¯’', 'স্থ'],
  ['¯‹', 'স্ক'],
  ['¯Í', 'স্ত'],
  ['¯—', 'স্ত'],
  ['¯ú', 'স্প'],
  ['¯^', 'স্ব'],
  ['¯§', 'স্ম'],
  ['K¬', 'ক্ল'],
  ['M¬', 'গ্ল'],
  ['c¬', 'প্ল'],
  ['e¬', 'ব্ল'],
  ['g¬', 'ম্ল'],
  ['j¬', 'ল্ল'],
  ['k¬', 'শ্ল'],
  ['m¬', 'স্ল'],
  ['n¬', 'হ্ল'],
  ['i“', 'রু'],
  ['i”', 'রূ'],
  ['K…', 'কৃ'],
  ['M…', 'গৃ'],
  ['Z…', 'তৃ'],
  ['c…', 'পৃ'],
  ['e…', 'বৃ'],
  ['g…', 'মৃ'],
  ['m…', 'সৃ'],
  ['n…', 'হৃ'],
  ['c~', 'পূ'],
  ['k~', 'শূ'],
  ['m~', 'সূ'],
  ['g~', 'মূ'],
  ['b~', 'নূ'],
  ['e~', 'বূ'],
  ['¯\\', 'স্'],
  ['\u0092', '’'],
  ['\u0091', '‘'],
  ['\u0093', '“'],
  ['\u0094', '”'],
];

const BIJOY_CHAR_MAP: [string, string][] = [
  ['©', REPH_TOKEN],
  ['A', 'অ'],
  ['B', 'ই'],
  ['C', 'ঈ'],
  ['D', 'উ'],
  ['E', 'ঊ'],
  ['F', 'ঋ'],
  ['G', 'এ'],
  ['H', 'ঐ'],
  ['I', 'ও'],
  ['J', 'ঔ'],
  ['K', 'ক'],
  ['L', 'খ'],
  ['M', 'গ'],
  ['N', 'ঘ'],
  ['O', 'ঙ'],
  ['P', 'চ'],
  ['Q', 'ছ'],
  ['R', 'জ'],
  ['S', 'ঝ'],
  ['T', 'ঞ'],
  ['U', 'ট'],
  ['V', 'ঠ'],
  ['W', 'ড'],
  ['X', 'ঢ'],
  ['Y', 'ণ'],
  ['Z', 'ত'],
  ['_', 'থ'],
  ['`', 'দ'],
  ['a', 'ধ'],
  ['b', 'ন'],
  ['c', 'প'],
  ['d', 'ফ'],
  ['e', 'ব'],
  ['f', 'ভ'],
  ['g', 'ম'],
  ['h', 'য'],
  ['i', 'র'],
  ['j', 'ল'],
  ['k', 'শ'],
  ['l', 'ষ'],
  ['m', 'স'],
  ['n', 'হ'],
  ['o', 'ড়'],
  ['p', 'ঢ়'],
  ['q', 'য়'],
  ['r', 'ৎ'],
  ['s', 'ং'],
  ['t', 'ঃ'],
  ['u', 'ঁ'],
  ['v', 'া'],
  ['w', IKAR_TOKEN],
  ['x', 'ী'],
  ['y', 'ু'],
  ['z', 'ু'],
  ['~', 'ূ'],
  ['„', 'ৃ'],
  ['…', 'ৃ'],
  ['‡', EKAR_TOKEN],
  ['†', EKAR_TOKEN],
  ['ˆ', OIKAR_TOKEN],
  ['‰', OIKAR_TOKEN],
  ['Š', 'ৌ'],
  ['\u0089', 'ৌ'],
  ['ÿ', 'ক্ষ'],
  ['¶', 'ক্ষ'],
  ['Á', 'জ্ঞ'],
  ['°', 'ক্ক'],
  ['±', 'ক্ট'],
  ['³', 'ক্ত'],
  ['µ', 'ক্র'],
  ['¸', 'গু'],
  ['¼', 'ঙ্ক'],
  ['½', 'ঙ্গ'],
  ['Î', 'ত্র'],
  ['Ï', 'ত্ত'],
  ['š', 'ন্'],
  ['¯', 'স্'],
  ['¨', '্য'],
  ['Ö', '্র'],
  ['ª', '্র'],
  ['«', '্র'],
  ['¡', '্ব'],
  ['¦', '্ব'],
  ['¤', '্ম'],
  ['&', '্'],
  ['|', '।'],
  ['0', '০'],
  ['1', '১'],
  ['2', '২'],
  ['3', '৩'],
  ['4', '৪'],
  ['5', '৫'],
  ['6', '৬'],
  ['7', '৭'],
  ['8', '৮'],
  ['9', '৯'],
];

function convertBijoySegment(segment: string): string {
  if (!segment || !segment.trim()) return segment;
  let out = segment;

  for (const [src, dst] of BIJOY_MULTI_MAP) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }
  for (const [src, dst] of BIJOY_CHAR_MAP) {
    if (out.includes(src)) {
      out = out.split(src).join(dst);
    }
  }

  // Reorder ONLY original Bijoy pre-base kar tokens past consonant clusters and folas
  out = out
    .replace(
      new RegExp(`([${IKAR_TOKEN}${EKAR_TOKEN}${OIKAR_TOKEN}])([ক-হড়-য়](?:্[ক-হড়-য়])*(?:্য|্র|্ব|্ম)?)`, 'g'),
      '$2$1'
    )
    .split(IKAR_TOKEN)
    .join('ি')
    .split(EKAR_TOKEN)
    .join('ে')
    .split(OIKAR_TOKEN)
    .join('ৈ');

  // Combine split o-kar and ou-kar created by reordered e-kar + a-kar/au-mark
  out = out.replace(/ো/g, 'ো').replace(/ৌ/g, 'ৌ').replace(/েৌ/g, 'ৌ');

  // Move reph token before the preceding consonant cluster + any trailing kar sign
  out = out.replace(
    new RegExp(`([ক-হড়-য়](?:্[ক-হড়-য়])*(?:[ািীুূৃেৈোৌ])?)${REPH_TOKEN}`, 'g'),
    'র্$1'
  );
  out = out.split(REPH_TOKEN).join('র্');

  // Clean accidental duplicate hasanta
  out = out.replace(/্{2,}/g, '্');
  return out;
}

export function convertBijoyToUnicode(input: string, force = false): string {
  if (!input) return '';
  if (!force) {
    const bnMatches = input.match(/[\u0980-\u09FF]/g)?.length || 0;
    const nonWs = input.replace(/\s+/g, '').length || 1;
    if (bnMatches > nonWs * 0.45) {
      return input;
    }
  }

  // HTML-tag-safe: split on HTML tags so attributes, classes, and URLs remain untouched
  const parts = input.split(/(<[^>]+>)/g);
  return parts
    .map((part) => {
      if (part.startsWith('<') && part.endsWith('>')) return part;
      // Preserve standalone URLs inside plain text
      return part.replace(/https?:\/\/[^\s]+|[^\s]+/g, (token) => {
        if (/^https?:\/\//i.test(token)) return token;
        return convertBijoySegment(token);
      });
    })
    .join('');
}

export function looksLikeBijoy(input: string): boolean {
  if (!input || input.trim().length < 6) return false;
  const plain = input.replace(/<[^>]+>/g, ' ').replace(/https?:\/\/\S+/g, ' ');
  const bnMatches = plain.match(/[\u0980-\u09FF]/g)?.length || 0;
  if (bnMatches > plain.replace(/\s+/g, '').length * 0.25) return false;

  // Classic SutonnyMJ ANSI markers rarely seen together in normal English
  const markers = [
    /[‡†ˆ‰Šÿ¶©¨Öª«š¯]/,
    /\bAv[a-zA-Z‡†]/,
    /\bevsjv/,
    /\bwKš/,
    /\bA‡cÿv/,
    /\bKvR|\bZvi|\bg‡b|\bK‡i|\bn‡q/,
  ];
  let score = 0;
  for (const rx of markers) {
    if (rx.test(plain)) score += 1;
  }
  return score >= 2;
}

// XSS-safe HTML sanitizer for dual-mode CMS editor, live preview & public article view
export function sanitizeCmsHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script[\s\S]*?<\/script>/gi, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');

  const blockedTags = [
    'script',
    'object',
    'embed',
    'applet',
    'form',
    'input',
    'button',
    'textarea',
    'select',
    'meta',
    'link',
    'base',
  ];
  blockedTags.forEach((tag) => {
    doc.body.querySelectorAll(tag).forEach((el) => el.remove());
  });

  doc.body.querySelectorAll('*').forEach((el) => {
    const tagName = el.tagName.toLowerCase();
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim();

      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }

      if (['href', 'src', 'action', 'xlink:href'].includes(name)) {
        const lowerVal = val.replace(/\s+/g, '').toLowerCase();
        if (
          lowerVal.startsWith('javascript:') ||
          lowerVal.startsWith('vbscript:') ||
          lowerVal.startsWith('data:text/html')
        ) {
          el.removeAttribute(attr.name);
          continue;
        }
        if (tagName === 'iframe' && name === 'src') {
          if (
            !/^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|player\.vimeo\.com|open\.spotify\.com|soundcloud\.com|w\.soundcloud\.com)\//i.test(
              val
            )
          ) {
            el.remove();
            return;
          }
        }
      }
    }

    if (tagName === 'a') {
      el.setAttribute('rel', 'noopener noreferrer');
      if (el.getAttribute('href')?.startsWith('http')) {
        el.setAttribute('target', '_blank');
      }
    }
    if (tagName === 'img') {
      el.setAttribute('loading', 'lazy');
      el.setAttribute('referrerpolicy', 'no-referrer');
    }
    if (tagName === 'iframe') {
      el.setAttribute('loading', 'lazy');
      if (!el.getAttribute('title')) {
        el.setAttribute('title', 'Embedded content');
      }
    }
  });

  return doc.body.innerHTML;
}

export function looksLikeHtml(text: string): boolean {
  return /<\s*(div|p|h[1-6]|table|thead|tbody|tr|td|th|blockquote|ul|ol|li|figure|figcaption|section|article|aside|iframe|span|strong|b|em|i|u|s|a|img|audio|video|pre|code|br|hr|style)\b[^>]*>/i.test(
    text
  );
}

// Convert legacy Markdown (used by older articles) to clean semantic HTML for the Visual Rich Text editor
function formatInlineMarkdown(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<s>$1</s>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, label, url) => {
      if (/\.(mp3|m4a|ogg|wav)(\?.*)?$/i.test(url)) {
        return `<figure class="cms-audio-embed"><figcaption>${label}</figcaption><audio controls preload="none" src="${url}"></audio></figure>`;
      }
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });
}

export function markdownToHtml(input: string): string {
  if (!input || !input.trim()) return '';
  if (looksLikeHtml(input)) return sanitizeCmsHtml(input);

  const blocks = input.split(/\n\n+/);
  const htmlParts: string[] = [];

  for (const raw of blocks) {
    const t = raw.trim();
    if (!t) continue;
    if (t === '---') {
      htmlParts.push('<hr />');
      continue;
    }
    if (t.startsWith('```')) {
      const code = t
        .replace(/^```\w*\n?|```$/g, '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      htmlParts.push(`<pre><code>${code}</code></pre>`);
      continue;
    }
    const imgMatch = t.match(/^!\[(.*?)\]\((.*?)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1].replace(/"/g, '&quot;');
      const url = imgMatch[2];
      htmlParts.push(
        `<figure><img src="${url}" alt="${alt}" />${
          imgMatch[1] ? `<figcaption>${imgMatch[1]}</figcaption>` : ''
        }</figure>`
      );
      continue;
    }
    if (t.startsWith('#### ')) {
      htmlParts.push(`<h4>${formatInlineMarkdown(t.slice(5))}</h4>`);
      continue;
    }
    if (t.startsWith('### ')) {
      htmlParts.push(`<h3>${formatInlineMarkdown(t.slice(4))}</h3>`);
      continue;
    }
    if (t.startsWith('## ')) {
      htmlParts.push(`<h2>${formatInlineMarkdown(t.slice(3))}</h2>`);
      continue;
    }
    if (t.startsWith('# ')) {
      htmlParts.push(`<h1>${formatInlineMarkdown(t.slice(2))}</h1>`);
      continue;
    }
    if (t.startsWith('> ')) {
      const quoteBody = t
        .split('\n')
        .map((line) => line.replace(/^>\s?/, ''))
        .join('<br />');
      htmlParts.push(`<blockquote>${formatInlineMarkdown(quoteBody)}</blockquote>`);
      continue;
    }
    // Markdown table
    const lines = t.split('\n').map((l) => l.trim());
    if (lines.length >= 2 && lines[0].startsWith('|') && /^\|[\s:-]+\|/.test(lines[1])) {
      const headerCells = lines[0]
        .slice(1, -1)
        .split('|')
        .map((c) => `<th>${formatInlineMarkdown(c.trim())}</th>`)
        .join('');
      const rowsHtml = lines
        .slice(2)
        .filter((l) => l.startsWith('|'))
        .map((row) => {
          const cells = row
            .slice(1, -1)
            .split('|')
            .map((c) => `<td>${formatInlineMarkdown(c.trim())}</td>`)
            .join('');
          return `<tr>${cells}</tr>`;
        })
        .join('');
      htmlParts.push(`<table><thead><tr>${headerCells}</tr></thead><tbody>${rowsHtml}</tbody></table>`);
      continue;
    }
    // Bullet list
    if (lines.every((l) => /^[-*]\s+/.test(l))) {
      const items = lines.map((l) => `<li>${formatInlineMarkdown(l.replace(/^[-*]\s+/, ''))}</li>`).join('');
      htmlParts.push(`<ul>${items}</ul>`);
      continue;
    }
    // Ordered list
    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      const items = lines.map((l) => `<li>${formatInlineMarkdown(l.replace(/^\d+\.\s+/, ''))}</li>`).join('');
      htmlParts.push(`<ol>${items}</ol>`);
      continue;
    }

    htmlParts.push(`<p>${lines.map((l) => formatInlineMarkdown(l)).join('<br />')}</p>`);
  }

  return htmlParts.join('\n');
}

// Convert a YouTube/Vimeo/Spotify URL or raw HTML embed snippet into clean, sanitized responsive HTML
export function buildSafeEmbedHtml(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  // YouTube share / watch / shorts URL
  const ytMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i
  );
  if (ytMatch && !trimmed.includes('<')) {
    const id = ytMatch[1];
    return `<div class="cms-embed-frame"><iframe src="https://www.youtube-nocookie.com/embed/${id}" title="YouTube Video" loading="lazy" allowfullscreen></iframe></div>`;
  }

  // Vimeo URL
  const vimeoMatch = trimmed.match(/^(?:https?:\/\/)?(?:www\.)?vimeo\.com\/(\d+)/i);
  if (vimeoMatch && !trimmed.includes('<')) {
    return `<div class="cms-embed-frame"><iframe src="https://player.vimeo.com/video/${vimeoMatch[1]}" title="Vimeo Video" loading="lazy" allowfullscreen></iframe></div>`;
  }

  // Spotify URL
  const spotifyMatch = trimmed.match(/^(?:https?:\/\/)?open\.spotify\.com\/(track|episode|show|playlist|album)\/([a-zA-Z0-9]+)/i);
  if (spotifyMatch && !trimmed.includes('<')) {
    return `<div class="cms-embed-audio"><iframe src="https://open.spotify.com/embed/${spotifyMatch[1]}/${spotifyMatch[2]}" title="Spotify Embed" loading="lazy" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"></iframe></div>`;
  }

  // Direct audio URL
  if (/^https?:\/\/[^\s]+\.(mp3|m4a|ogg|wav)(\?.*)?$/i.test(trimmed)) {
    return `<figure class="cms-audio-embed"><figcaption>সংযুক্ত অডিও</figcaption><audio controls preload="none" src="${trimmed}"></audio></figure>`;
  }

  // Otherwise treat as raw custom HTML snippet and sanitize it
  return sanitizeCmsHtml(trimmed);
}

// Lightweight HTML pretty-printer for Raw HTML Source view
export function formatHtmlSource(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  const blockTags = new Set([
    'div',
    'p',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'blockquote',
    'ul',
    'ol',
    'li',
    'table',
    'thead',
    'tbody',
    'tr',
    'figure',
    'figcaption',
    'aside',
    'section',
    'article',
    'pre',
    'hr',
  ]);
  const tokens = rawHtml
    .replace(/>\s+</g, '><')
    .replace(/(<[^>]+>)/g, '\n$1\n')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  let indent = 0;
  const out: string[] = [];
  for (const tok of tokens) {
    const closeMatch = tok.match(/^<\/([a-z0-9]+)/i);
    const openMatch = tok.match(/^<([a-z0-9]+)\b[^>]*>$/i);
    const isSelfClose = /\/>$/.test(tok) || /^<(br|hr|img|source)\b/i.test(tok);

    if (closeMatch && blockTags.has(closeMatch[1].toLowerCase())) {
      indent = Math.max(0, indent - 1);
      out.push(`${'  '.repeat(indent)}${tok}`);
    } else if (openMatch && blockTags.has(openMatch[1].toLowerCase()) && !isSelfClose) {
      out.push(`${'  '.repeat(indent)}${tok}`);
      indent += 1;
    } else {
      out.push(`${'  '.repeat(indent)}${tok}`);
    }
  }
  return out.join('\n');
}
