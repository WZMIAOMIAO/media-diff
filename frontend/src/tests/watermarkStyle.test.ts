import { describe, expect, it } from 'vitest';
import { watermarkTextStyle } from '../utils/watermark';

describe('watermark text style', () => {
  it('uses the full available width before ellipsizing', () => {
    const style = watermarkTextStyle('#ff0000', 24, false);
    expect(style.width).toBe('max-content');
    expect(style.maxWidth).toBe('calc(100% - 8px)');
    expect(style.whiteSpace).toBe('nowrap');
    expect(style.overflow).toBe('hidden');
    expect(style.textOverflow).toBe('ellipsis');
  });
});
