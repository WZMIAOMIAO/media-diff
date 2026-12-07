import { describe, expect, it } from 'vitest';
import {
  getPathRelativeToRoot,
  getPathRelativeToRoots,
  isWithinAnyRoot,
} from '../utils/path';

describe('isWithinAnyRoot', () => {
  const roots = ['/data/a', '/data/b'];

  it('matches a path inside any of several roots', () => {
    expect(isWithinAnyRoot('/data/a', roots)).toBe(true);
    expect(isWithinAnyRoot('/data/a/sub/x.png', roots)).toBe(true);
    expect(isWithinAnyRoot('/data/b/y.png', roots)).toBe(true);
  });

  it('rejects a path outside every root', () => {
    expect(isWithinAnyRoot('/data/c/z.png', roots)).toBe(false);
    expect(isWithinAnyRoot('/etc/passwd', roots)).toBe(false);
  });

  it('does not treat a sibling with the same prefix as inside', () => {
    expect(isWithinAnyRoot('/data/bar', ['/data/b'])).toBe(false);
  });

  it('handles Windows separators', () => {
    expect(isWithinAnyRoot('C:\\data\\b\\x.png', ['C:/data/b'])).toBe(true);
  });

  it('returns false for an empty root list', () => {
    expect(isWithinAnyRoot('/anything', [])).toBe(false);
  });
});

describe('getPathRelativeToRoot', () => {
  it('keeps subdirectories but drops the selected root name', () => {
    expect(getPathRelativeToRoot('/data/dataset/cat/1.png', '/data/dataset')).toBe(
      'cat/1.png',
    );
    expect(getPathRelativeToRoot('/data/dataset/1.png', '/data/dataset/')).toBe(
      '1.png',
    );
  });

  it('handles Windows separators and case-insensitive drives', () => {
    expect(
      getPathRelativeToRoot(
        'C:\\Data\\dataset\\cat\\1.png',
        'c:\\Data\\dataset',
      ),
    ).toBe('cat/1.png');
  });

  it('returns null when the file is outside the root', () => {
    expect(getPathRelativeToRoot('/data/dataset2/1.png', '/data/dataset')).toBe(
      null,
    );
    expect(getPathRelativeToRoot('/data/dataset', '/data/dataset')).toBe(null);
  });
});

describe('getPathRelativeToRoots', () => {
  it('uses the longest matching root', () => {
    expect(
      getPathRelativeToRoots('/data/dataset/cat/1.png', [
        { path: '/data' },
        { path: '/data/dataset' },
      ]),
    ).toBe('cat/1.png');
  });

  it('keeps the selected compare folder inside the tree root', () => {
    expect(
      getPathRelativeToRoots('/data/video/jimeng/a.mp4', [
        { path: '/data/video' },
        { path: '/data/video/jimeng' },
      ]),
    ).toBe('a.mp4');
    expect(
      getPathRelativeToRoots('/data/video/jimeng/a.mp4', [
        { path: '/data/video' },
      ]),
    ).toBe('jimeng/a.mp4');
  });

  it('includes the root directory name when requested', () => {
    expect(
      getPathRelativeToRoots(
        '/data/video/jimeng/a.mp4',
        [{ path: '/data/video' }],
        true,
      ),
    ).toBe('video/jimeng/a.mp4');
    expect(
      getPathRelativeToRoots('/data/video/a.mp4', [{ path: '/data/video' }], true),
    ).toBe('video/a.mp4');
  });

  it('does not prepend a volume root name', () => {
    expect(getPathRelativeToRoots('/data/a.png', [{ path: '/' }], true)).toBe(
      'data/a.png',
    );
  });

  it('returns null when no root contains the file', () => {
    expect(getPathRelativeToRoots('/etc/passwd', [{ path: '/data' }])).toBe(
      null,
    );
  });
});
