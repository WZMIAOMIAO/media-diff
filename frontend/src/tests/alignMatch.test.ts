import { describe, expect, it } from 'vitest';
import { findAlignMatchIndex } from '../utils/alignMatch';

const keyOf = (item: { name: string }) => item.name;

describe('alignment match', () => {
  it('keeps an exact file name match when one exists', () => {
    const items = [{ name: 'xxxx_lr.jpg' }, { name: 'xxxx.jpg' }];
    expect(findAlignMatchIndex(items, 'xxxx.jpg', keyOf)).toBe(1);
  });

  it('matches by base-name token prefix', () => {
    const items = [
      { name: 'another.jpg' },
      { name: 'xxxx_lr.jpg' },
      { name: 'unrelated.png' },
    ];
    expect(findAlignMatchIndex(items, 'xxxx.jpg', keyOf)).toBe(1);
  });

  it('matches a numbered file to its suffixed variant', () => {
    const items = [{ name: '10_x.jpeg' }, { name: '1_x.jpeg' }, { name: '2.jpeg' }];
    expect(findAlignMatchIndex(items, '1.jpeg', keyOf)).toBe(1);
  });

  it('matches a suffixed file back to its numbered base', () => {
    const items = [{ name: '1.jpeg' }, { name: '2.jpeg' }];
    expect(findAlignMatchIndex(items, '1_x.jpeg', keyOf)).toBe(0);
  });

  it('prefers the shortest suffix match', () => {
    const items = [{ name: '1_x_extra.jpeg' }, { name: '1_x.jpeg' }];
    expect(findAlignMatchIndex(items, '1.jpeg', keyOf)).toBe(1);
  });

  it('matches the same base name with a different extension', () => {
    const items = [{ name: 'xxxx.png' }, { name: 'zzzz_lr.jpg' }];
    expect(findAlignMatchIndex(items, 'xxxx.jpg', keyOf)).toBe(0);
  });

  it('ignores case when falling back', () => {
    const items = [{ name: 'XXXX_LR.JPG' }, { name: 'yyyy.jpg' }];
    expect(findAlignMatchIndex(items, 'xxxx.jpg', keyOf)).toBe(0);
  });

  it('prefers a similar path in recursive mode', () => {
    const items = [{ name: 'set/xxxx_lr.jpg' }, { name: 'other/xxxx.jpg' }];
    expect(findAlignMatchIndex(items, 'set/xxxx.jpg', keyOf)).toBe(0);
  });

  it('returns -1 when neither exact nor prefix matches', () => {
    const items = [{ name: 'cat.jpg' }, { name: '1.jpeg' }, { name: '2.jpeg' }];
    expect(findAlignMatchIndex(items, 'dog.jpg', keyOf)).toBe(-1);
    expect(findAlignMatchIndex(items, '3.jpeg', keyOf)).toBe(-1);
  });

  it('returns -1 for an empty list or empty target', () => {
    expect(findAlignMatchIndex([], 'xxxx.jpg', keyOf)).toBe(-1);
    expect(findAlignMatchIndex([{ name: 'xxxx.jpg' }], '', keyOf)).toBe(-1);
  });
});
