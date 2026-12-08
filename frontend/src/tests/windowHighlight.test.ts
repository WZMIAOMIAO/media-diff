import { describe, expect, it } from 'vitest';
import { windowHoverStyle } from '../utils/windowHighlight';

describe('window hover highlight', () => {
  it('fades in an inset accent edge and glow on hover', () => {
    expect(windowHoverStyle(false).boxShadow).toContain('rgba(74,158,255,0)');
    expect(windowHoverStyle(true).boxShadow).toContain(
      'inset 0 0 0 1px rgba(74,158,255,0.55)',
    );
    expect(windowHoverStyle(true).boxShadow).toContain(
      'inset 0 0 26px rgba(74,158,255,0.07)',
    );
    expect(windowHoverStyle(true).transition).toBe('box-shadow 140ms ease');
  });
});
