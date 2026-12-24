export type QuoteThemeId = 'mint' | 'forest' | 'paper' | 'sepia' | 'midnight';
export type QuoteAspectRatio = 'square' | 'story';

export interface QuoteThemeConfig {
  id: QuoteThemeId;
  label: string;
  swatch: string;
  bgStart: string;
  bgEnd: string;
  frame: string;
  glyph: string;
  text: string;
  title: string;
  muted: string;
  brand: string;
  accentDot: string;
}

export const QUOTE_THEMES: QuoteThemeConfig[] = [
  {
    id: 'mint',
    label: 'Mint',
    swatch: '#e8f1eb',
    bgStart: '#f4f8f5',
    bgEnd: '#e3eee7',
    frame: 'rgba(27, 94, 67, 0.22)',
    glyph: 'rgba(27, 94, 67, 0.26)',
    text: '#14241c',
    title: '#1b5e43',
    muted: '#4b5d54',
    brand: '#1b5e43',
    accentDot: '#c99b4f',
  },
  {
    id: 'forest',
    label: 'Forest',
    swatch: '#1b4736',
    bgStart: '#17382b',
    bgEnd: '#0f261d',
    frame: 'rgba(213, 166, 90, 0.36)',
    glyph: 'rgba(213, 166, 90, 0.34)',
    text: '#f5f2ea',
    title: '#e2bd78',
    muted: '#b9cfc2',
    brand: '#e2bd78',
    accentDot: '#d5a65a',
  },
  {
    id: 'paper',
    label: 'Paper',
    swatch: '#faf8f2',
    bgStart: '#fdfcf8',
    bgEnd: '#f1ede3',
    frame: 'rgba(31, 41, 55, 0.16)',
    glyph: 'rgba(138, 108, 60, 0.26)',
    text: '#1f2937',
    title: '#1f2937',
    muted: '#5d626b',
    brand: '#286b4b',
    accentDot: '#b68941',
  },
  {
    id: 'sepia',
    label: 'Sepia',
    swatch: '#f2e6cf',
    bgStart: '#f6eddb',
    bgEnd: '#ead9bc',
    frame: 'rgba(92, 67, 42, 0.24)',
    glyph: 'rgba(128, 86, 44, 0.28)',
    text: '#38291d',
    title: '#6b4728',
    muted: '#6d5742',
    brand: '#6b4728',
    accentDot: '#9c6c39',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    swatch: '#131b26',
    bgStart: '#182230',
    bgEnd: '#0c121b',
    frame: 'rgba(148, 163, 184, 0.24)',
    glyph: 'rgba(110, 231, 183, 0.28)',
    text: '#f1f5f9',
    title: '#7ad8ae',
    muted: '#94a3b8',
    brand: '#7ad8ae',
    accentDot: '#d9af64',
  },
];

export interface RenderQuoteOptions {
  quote: string;
  articleTitle: string;
  authorName: string;
  siteName?: string;
  theme?: QuoteThemeId;
  ratio?: QuoteAspectRatio;
}

export function renderQuoteToCanvas(canvas: HTMLCanvasElement, options: RenderQuoteOptions): boolean {
  try {
    const theme = QUOTE_THEMES.find((t) => t.id === options.theme) || QUOTE_THEMES[0];
    const ratio: QuoteAspectRatio = options.ratio || 'square';
    const width = 1080;
    const height = ratio === 'story' ? 1920 : 1080;

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    // Gradient background
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, theme.bgStart);
    bg.addColorStop(1, theme.bgEnd);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle radial paper glow
    const glow = ctx.createRadialGradient(width * 0.5, height * 0.35, 60, width * 0.5, height * 0.35, height * 0.7);
    glow.addColorStop(0, 'rgba(255,255,255,0.06)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Inner museum border
    const pad = ratio === 'story' ? 68 : 56;
    ctx.strokeStyle = theme.frame;
    ctx.lineWidth = 3;
    ctx.strokeRect(pad, pad, width - pad * 2, height - pad * 2);

    // Top small brand eyebrow for Story ratio
    const contentX = 112;
    const maxWidth = width - contentX * 2;
    if (ratio === 'story') {
      ctx.fillStyle = theme.muted;
      ctx.font = '600 24px "Hind Siliguri", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('উদ্ধৃতি · অপেক্ষা সংগ্রহ', contentX, 178);
    }

    // Opening decorative quote mark
    ctx.fillStyle = theme.glyph;
    ctx.font = `700 ${ratio === 'story' ? 160 : 120}px "Noto Serif Bengali", Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.fillText('“', contentX, ratio === 'story' ? 420 : 225);

    // Wrap quote text neatly for Bengali & Latin
    const cleaned = options.quote.replace(/\s+/g, ' ').trim();
    const baseSize =
      ratio === 'story'
        ? cleaned.length > 300
          ? 42
          : cleaned.length > 180
          ? 48
          : 56
        : cleaned.length > 260
        ? 34
        : cleaned.length > 160
        ? 40
        : 48;
    const lineHeight = Math.round(baseSize * 1.66);

    ctx.fillStyle = theme.text;
    ctx.font = `600 ${baseSize}px "Noto Serif Bengali", "Hind Siliguri", Georgia, serif`;
    ctx.textAlign = 'left';

    const words = cleaned.split(' ');
    const lines: string[] = [];
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);

    const maxLines = ratio === 'story' ? 13 : 9;
    const shownLines = lines.slice(0, maxLines);
    if (lines.length > maxLines && shownLines.length > 0) {
      shownLines[shownLines.length - 1] = `${shownLines[shownLines.length - 1].slice(0, -1)}…`;
    }
    const totalHeight = shownLines.length * lineHeight;
    let y =
      ratio === 'story'
        ? Math.max(520, Math.round((height - totalHeight) / 2))
        : Math.max(280, Math.round((height - totalHeight) / 2));

    for (const line of shownLines) {
      ctx.fillText(line, contentX, y);
      y += lineHeight;
    }

    // Accent divider line
    const divY =
      ratio === 'story'
        ? Math.min(height - 340, Math.max(y + 68, height - 390))
        : Math.min(height - 200, Math.max(y + 44, height - 240));
    ctx.strokeStyle = theme.frame;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(contentX, divY);
    ctx.lineTo(contentX + 130, divY);
    ctx.stroke();

    // Accent gold dot
    ctx.fillStyle = theme.accentDot;
    ctx.beginPath();
    ctx.arc(contentX + 150, divY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Article title & author
    ctx.fillStyle = theme.title;
    ctx.font = `700 ${ratio === 'story' ? 32 : 26}px "Hind Siliguri", sans-serif`;
    ctx.textAlign = 'left';
    const titleText =
      options.articleTitle.length > 52 ? `${options.articleTitle.slice(0, 51)}…` : options.articleTitle;
    ctx.fillText(titleText, contentX, divY + (ratio === 'story' ? 68 : 52));

    ctx.fillStyle = theme.muted;
    ctx.font = `500 ${ratio === 'story' ? 26 : 22}px "Hind Siliguri", sans-serif`;
    ctx.fillText(`— ${options.authorName}`, contentX, divY + (ratio === 'story' ? 114 : 90));

    // Brand mark bottom-right
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.brand;
    ctx.font = `700 ${ratio === 'story' ? 34 : 28}px "Noto Serif Bengali", Georgia, serif`;
    ctx.fillText(options.siteName || 'অপেক্ষা', width - contentX, height - (ratio === 'story' ? 150 : 102));

    return true;
  } catch {
    return false;
  }
}

export function downloadQuoteAsPng(
  quote: string,
  articleTitle: string,
  authorName: string,
  siteName: string,
  theme: QuoteThemeId = 'mint',
  ratio: QuoteAspectRatio = 'square'
): boolean {
  try {
    const canvas = document.createElement('canvas');
    const ok = renderQuoteToCanvas(canvas, { quote, articleTitle, authorName, siteName, theme, ratio });
    if (!ok) return false;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `opekkha-quote-${ratio}-${theme}-${Date.now()}.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return true;
  } catch {
    return false;
  }
}
