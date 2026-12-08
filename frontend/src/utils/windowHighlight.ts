import type { CSSProperties } from 'react';

const HIGHLIGHT_SHADOW =
  'inset 0 0 0 1px rgba(74,158,255,0.55), inset 0 0 26px rgba(74,158,255,0.07)';
const IDLE_SHADOW =
  'inset 0 0 0 1px rgba(74,158,255,0), inset 0 0 26px rgba(74,158,255,0)';

export function windowHoverStyle(highlighted: boolean): CSSProperties {
  return {
    boxShadow: highlighted ? HIGHLIGHT_SHADOW : IDLE_SHADOW,
    transition: 'box-shadow 140ms ease',
  };
}
