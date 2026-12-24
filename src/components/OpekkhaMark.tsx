import React, { useId } from 'react';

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
  /** Clean plate behind the artwork so it holds up on dark surfaces. */
  plate?: boolean;
  className?: string;
  title?: string;
}

const INK = '#0E4D45';
const TEAL_DEEP = '#196F63';
const AMBER = '#D9822B';
const AMBER_DEEP = '#B85D19';
const PLATE = '#F8FAFA';

/** Cropped to the artwork's animation envelope; keep in sync with public/opekkha-emblem.svg. */
const EMBLEM_VIEWBOX = '24 20 176 208';

function EmblemArt({ animated, uid }: { animated: boolean; uid: string }) {
  const motion = (name: string) => (animated ? name : undefined);
  const tealId = `${uid}-teal`;
  const amberId = `${uid}-amber`;
  const topClipId = `${uid}-top`;
  const bottomClipId = `${uid}-bottom`;

  return (
    <>
      <defs>
        <linearGradient id={tealId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={INK} />
          <stop offset="100%" stopColor={TEAL_DEEP} />
        </linearGradient>
        <linearGradient id={amberId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={AMBER} />
          <stop offset="100%" stopColor={AMBER_DEEP} />
        </linearGradient>
        <clipPath id={topClipId}>
          <path d="M98,68 L142,68 C142,88 124,104 120,115 C116,104 98,88 98,68 Z" />
        </clipPath>
        <clipPath id={bottomClipId}>
          <path d="M120,125 C124,136 142,152 142,172 L98,172 C98,152 116,136 120,125 Z" />
        </clipPath>
      </defs>

      <g className={motion('okm-crescent')}>
        <path d="M145,42 A78,78 0 1,0 185,152 A66,66 0 1,1 145,42 Z" fill={`url(#${tealId})`} />
        <path d="M138,46 A70,70 0 0,0 72,148 A62,62 0 0,1 138,46 Z" fill={`url(#${amberId})`} opacity="0.9" />
        <path d="M68,132 C85,142 98,162 115,176 C92,175 72,158 68,132 Z" fill={`url(#${tealId})`} />
      </g>

      <g className={motion('okm-hourglass')}>
        <path
          d="M90,74 C90,94 108,108 108,120 C108,132 90,146 90,166"
          fill="none"
          stroke={`url(#${amberId})`}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M150,74 C150,94 132,108 132,120 C132,132 150,146 150,166"
          fill="none"
          stroke={`url(#${amberId})`}
          strokeWidth="3.5"
          strokeLinecap="round"
        />

        <g clipPath={`url(#${topClipId})`}>
          <path className={motion('okm-sand-top')} d="M90,78 Q120,86 150,78 L150,120 L90,120 Z" fill={`url(#${tealId})`} />
        </g>

        <g clipPath={`url(#${bottomClipId})`}>
          <path
            className={motion('okm-sand-bottom')}
            d="M90,175 L90,148 Q120,132 150,148 L150,175 Z"
            fill={`url(#${tealId})`}
          />
        </g>

        <line
          className={motion('okm-sand-stream')}
          x1="120"
          y1="116"
          x2="120"
          y2="168"
          stroke={INK}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="4 4"
        />

        <path
          d="M96,66 L144,66 C144,88 124,105 124,120 C124,135 144,152 144,174 L96,174 C96,152 116,135 116,120 C116,105 96,88 96,66 Z"
          fill="none"
          stroke={INK}
          strokeWidth="4.5"
          strokeLinejoin="round"
        />

        <rect x="88" y="60" width="64" height="7" rx="3.5" fill={INK} />
        <rect x="88" y="173" width="64" height="7" rx="3.5" fill={INK} />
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
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');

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

  const svg = (
    <svg
      width={size}
      height={size}
      viewBox={EMBLEM_VIEWBOX}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <EmblemArt animated={animated} uid={uid} />
    </svg>
  );

  if (!plate) return svg;

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.22),
        background: PLATE,
        overflow: 'hidden',
      }}
    >
      {svg}
    </span>
  );
}

export default OpekkhaMark;
