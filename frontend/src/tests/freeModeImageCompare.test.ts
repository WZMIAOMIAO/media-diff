import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useImageCompare } from '../hooks/useImageCompare';
import type { FileEntry } from '../api';

const listImagesMock = vi.hoisted(() => vi.fn());

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();
  return {
    ...actual,
    listImages: listImagesMock,
    evictImageCacheForFolders: vi.fn(),
    evictThumbnailCacheForFolders: vi.fn(),
  };
});

function image(name: string): FileEntry {
  return { name, path: `/v/${name}` };
}

describe('image free compare mode', () => {
  beforeEach(() => {
    listImagesMock.mockReset();
    listImagesMock.mockResolvedValue({ images: [] });
  });

  it('shows windows up to the highest assigned window id', () => {
    const { result } = renderHook(() => useImageCompare());
    expect(result.current.freeWindows).toEqual([null, null, null, null]);

    act(() => {
      result.current.setFree(true);
      expect(result.current.assignFreeWindow(3, image('a.jpg'))).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders.map((f) => f.path)).toEqual(
      ['free:0', 'free:1', 'free:2', 'free:3'],
    );
    expect(result.current.freeStage.filteredImages.get('free:3')).toEqual([
      image('a.jpg'),
    ]);
    expect(result.current.freeStage.filteredImages.get('free:0')).toEqual([]);

    act(() => {
      expect(result.current.clearFreeWindow(3)).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders).toEqual([]);
  });

  it('keeps gaps but shrinks to the remaining highest window id', () => {
    const { result } = renderHook(() => useImageCompare());
    act(() => {
      result.current.assignFreeWindow(0, image('a.jpg'));
      result.current.assignFreeWindow(1, image('b.jpg'));
      result.current.assignFreeWindow(2, image('c.jpg'));
    });

    act(() => {
      expect(result.current.clearFreeWindow(1)).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders).toHaveLength(3);
    expect(result.current.freeStage.filteredImages.get('free:1')).toEqual([]);
    expect(result.current.freeStage.filteredImages.get('free:2')).toEqual([
      image('c.jpg'),
    ]);

    act(() => {
      expect(result.current.clearFreeWindow(2)).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders).toHaveLength(1);
    expect(result.current.freeStage.filteredImages.get('free:0')).toEqual([
      image('a.jpg'),
    ]);
  });

  it('clears free assignments when clearing normal folders outside free mode', async () => {
    const { result } = renderHook(() => useImageCompare());
    await act(async () => {
      await result.current.addFolder('/v/A');
    });
    act(() => {
      result.current.setFree(true);
      result.current.assignFreeWindow(0, image('a.jpg'));
      result.current.setFree(false);
    });

    act(() => result.current.clearFolders());

    expect(result.current.free).toBe(false);
    expect(result.current.freeWindows).toEqual([null, null, null, null]);
  });

  it('exits free mode and clears assignments when all folders are cleared', async () => {
    const { result } = renderHook(() => useImageCompare());
    await act(async () => {
      await result.current.addFolder('/v/A');
    });
    act(() => {
      result.current.setFree(true);
      result.current.assignFreeWindow(0, image('a.jpg'));
    });

    act(() => result.current.clearFolders());

    expect(result.current.free).toBe(false);
    expect(result.current.freeWindows).toEqual([null, null, null, null]);
  });
});
