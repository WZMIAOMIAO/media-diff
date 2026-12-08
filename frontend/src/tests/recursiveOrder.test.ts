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

function image(name: string, rel?: string): FileEntry {
  return { name, path: `/v/${rel ?? name}`, rel };
}

function video(name: string, rel?: string): VideoEntry {
  return { name, path: `/v/${rel ?? name}`, rel };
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

const imageOrder = [
  image('1.jpg', 'daisy/1.jpg'),
  image('2.jpg', 'daisy/2.jpg'),
  image('1.jpg', 'daisy_new/1.jpg'),
  image('2.jpg', 'daisy_new/2.jpg'),
];

const videoOrder = [
  video('1.mp4', 'daisy/1.mp4'),
  video('2.mp4', 'daisy/2.mp4'),
  video('1.mp4', 'daisy_new/1.mp4'),
  video('2.mp4', 'daisy_new/2.mp4'),
];

describe('recursive thumbnail order', () => {
  beforeEach(() => {
    listImagesMock.mockReset();
    listVideosMock.mockReset();
    getVideoInfoMock.mockReset();
    listImagesMock.mockResolvedValue({ images: imageOrder });
    listVideosMock.mockResolvedValue({ videos: videoOrder });
    getVideoInfoMock.mockImplementation((path: string) =>
      Promise.resolve(info(path)),
    );
  });

  it('keeps image subfolder order returned by the backend', async () => {
    const { result } = renderHook(() => useImageCompare());
    await act(async () => {
      await result.current.setRecursiveMode(true);
      await result.current.addFolder('/v/root');
    });

    expect(
      result.current.filteredImages.get('/v/root')?.map((item) => item.rel),
    ).toEqual(imageOrder.map((item) => item.rel));
  });

  it('keeps video subfolder order returned by the backend', async () => {
    const { result } = renderHook(() => useVideoCompare());
    await act(async () => {
      await result.current.setRecursiveMode(true);
      await result.current.addFolder('/v/root');
    });

    expect(
      result.current.filteredVideos.get('/v/root')?.map((item) => item.rel),
    ).toEqual(videoOrder.map((item) => item.rel));
  });
});
