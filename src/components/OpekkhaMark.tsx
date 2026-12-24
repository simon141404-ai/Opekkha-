import React from 'react';

export type OpekkhaMarkVariant = 'emblem' | 'full';

interface OpekkhaMarkProps {
  /** Rendered width and height in pixels. */
  size?: number;
  /**
   * `emblem` is the crescent + hourglass badge that stays readable at 24–96px.
   * `full` adds the অপেক্ষা wordmark as live text underneath, for 160px and up.
   */
  variant?: OpekkhaMarkVariant;
  /** Turns the CSS keyframes off, e.g. for print or reduced motion. */
  animated?: boolean;
  /** Light plate behind the artwork so it holds up on dark surfaces. */
  plate?: boolean;
  className?: string;
  title?: string;
}

const INK = '#0F4C4C';
const GOLD = '#D4843E';
const TERRACOTTA = '#C85A28';
const PLATE = '#FAFAFA';

/** Square crop of the 400×400 artwork that contains the emblem only. */
const EMBLEM_VIEWBOX = '118 66 170 170';

function EmblemArt({ animated }: { animated: boolean }) {
  const motion = animated ? '' : undefined;
  return (
    <>
      <g className={motion === undefined ? undefined : 'okm-crescent'}>
        <path
          d="M214 76C166 76 132 114 132 156C132 198 168 228 212 226C244 224 268 202 274 176C262 198 238 212 210 212C174 212 148 186 148 152C148 116 174 86 214 76Z"
          fill={INK}
        />
        <path
          d="M208 84C172 86 148 114 148 148C148 182 174 208 210 208C234 208 254 196 264 178C250 192 232 199 212 199C182 199 160 176 160 148C160 118 180 92 208 84Z"
          fill={GOLD}
        />
        <path d="M134 156C146 162 162 174 166 192C152 184 138 172 134 156Z" fill={INK} />
        <path d="M142 174C154 182 168 192 172 206C158 198 146 186 142 174Z" fill={PLATE} />
      </g>

      <g>
        <rect x="173" y="96" width="54" height="6" rx="3" fill={INK} />
        <rect x="173" y="182" width="54" height="6" rx="3" fill={INK} />

        <path d="M178 102C178 122 194 132 194 142C194 152 178 162 178 182" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />
        <path d="M222 102C222 122 206 132 206 142C206 152 222 162 222 182" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />

        <path d="M170 112C170 126 184 134 184 142C184 150 170 158 170 172" stroke={GOLD} strokeWidth="2.5" strokeLinecap="round" />
        <path d="M230 112C230 126 216 134 216 142C216 150 230 158 230 172" stroke={GOLD} strokeWidth="2.5" strokeLinecap="round" />

        <path
          className={motion === undefined ? undefined : 'okm-sand-top'}
          d="M183 116C192 113 208 119 217 116C215 126 205 133 200 137C195 133 185 126 183 116Z"
          fill={INK}
        />

        <circle className={motion === undefined ? undefined : 'okm-drip'} cx="200" cy="144" r="2.5" fill={GOLD} />

        <path
          className={motion === undefined ? undefined : 'okm-sand-bottom'}
          d="M182 180C185 168 195 162 200 162C205 162 215 168 218 180H182Z"
          fill={INK}
        />
      </g>
    </>
  );
}

export function OpekkhaMark({
  size = 32,
  variant = 'emblem',
  animated = true,
  plate = false,
  className,
  title,
}: OpekkhaMarkProps) {
  if (variant === 'full') {
    // The wordmark is typeset, not drawn: hand-built Bengali paths never read cleanly.
    return (
      <span className={className} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: size * 0.02 }}>
        <OpekkhaMark variant="emblem" size={size * 0.62} animated={animated} />
        <span
          className="font-editorial"
          style={{ fontSize: size * 0.19, fontWeight: 700, lineHeight: 1.35, color: INK, whiteSpace: 'nowrap' }}
        >
          {title || 'অপেক্ষা'}
        </span>
      </span>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox={EMBLEM_VIEWBOX}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {plate ? <rect x="118" y="66" width="170" height="170" rx="38" fill={PLATE} /> : null}
      <EmblemArt animated={animated} />
    </svg>
  );
}

export default OpekkhaMark;
