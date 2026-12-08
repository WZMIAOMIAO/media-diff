import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useImageCompare } from '../hooks/useImageCompare';
import { useVideoCompare } from '../hooks/video/useVideoCompare';
import type { FileEntry } from '../api';
import type { VideoEntry, VideoInfo } from '../types/video';

const listImagesMock = vi.hoisted(() => vi.fn());
const listVideosMock = vi.hoisted(() => vi.fn());
const getVideoInfoMock = vi.hoisted(() => vi.fn());

vi.mock('../api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api')>();
  return {
    ...actual,
    listImages: listImagesMock,
    evictImageCacheForFolders: vi.fn(),
    evictThumbnailCacheForFolders: vi.fn(),
  };
});

vi.mock('../api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/video')>();
  return {
    ...actual,
    listVideos: listVideosMock,
    getVideoInfo: getVideoInfoMock,
  };
});

function image(name: string): FileEntry {
  return { name, path: `/v/${name}` };
}

function video(name: string): VideoEntry {
  return { name, path: `/v/${name}` };
}

function info(path: string): VideoInfo {
  return {
    width: 1920,
    height: 1080,
    fps: 30,
    frame_count: 300,
    duration: 10,
    codec: 'h264',
    format: 'mp4',
    browser_playable: true,
    path,
  };
}

describe('ctrl-click alignment matching', () => {
  beforeEach(() => {
    listImagesMock.mockReset();
    listVideosMock.mockReset();
    getVideoInfoMock.mockReset();
    getVideoInfoMock.mockImplementation((path: string) =>
      Promise.resolve(info(path)),
    );
  });

  it('keeps exact matches and only moves prefix matches across image folders', async () => {
    listImagesMock.mockImplementation((path: string) =>
      Promise.resolve({
        images:
          path === '/A'
            ? [image('xxxx.jpg'), image('yyyy.jpg')]
            : path === '/B'
              ? [image('aaaa.jpg'), image('xxxx.jpg')]
              : path === '/C'
                ? [image('aaaa.jpg'), image('xxxx_lr.jpg')]
                : [image('cat.jpg'), image('dog.jpg')],
      }),
    );
    const { result } = renderHook(() => useImageCompare());
    await act(async () => {
      await result.current.addFolder('/A');
      await result.current.addFolder('/B');
      await result.current.addFolder('/C');
      await result.current.addFolder('/D');
    });
    act(() => result.current.setCurrentIndex('/D', 1));

    act(() => result.current.alignByName('/A', 'xxxx.jpg', 0));

    expect(result.current.currentIndices.get('/A')).toBe(0);
    expect(result.current.currentIndices.get('/B')).toBe(1);
    expect(result.current.currentIndices.get('/C')).toBe(1);
    expect(result.current.currentIndices.get('/D')).toBe(1);
  });

  it('does not fall back to the same index when video names do not match', async () => {
    listVideosMock.mockImplementation((path: string) =>
      Promise.resolve({
        videos:
          path === '/A'
            ? [video('xxxx.mp4'), video('yyyy.mp4')]
            : path === '/B'
              ? [video('aaaa.mp4'), video('xxxx_lr.mp4')]
              : [video('cat.mp4'), video('dog.mp4')],
      }),
    );
    const { result } = renderHook(() => useVideoCompare());
    await act(async () => {
      await result.current.addFolder('/A');
      await result.current.addFolder('/B');
      await result.current.addFolder('/C');
    });
    act(() => result.current.setCurrentVideoIndex('/C', 1));

    act(() => result.current.alignByName('/A', 'xxxx.mp4', 0));

    expect(result.current.currentVideoIndices.get('/A')).toBe(0);
    expect(result.current.currentVideoIndices.get('/B')).toBe(1);
    expect(result.current.currentVideoIndices.get('/C')).toBe(1);
  });
});
