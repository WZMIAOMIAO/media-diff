import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ThumbnailPanel from '../components/ThumbnailPanel';
import VideoThumbnailPanel from '../components/video/VideoThumbnailPanel';
import type { UseImageCompareReturn } from '../hooks/useImageCompare';
import type { UseVideoCompareReturn } from '../hooks/video/useVideoCompare';

function imageCompare(freeWindows: UseImageCompareReturn['freeWindows']) {
  return {
    free: true,
    freeWindows,
    selectedFolders: [],
    searchQuery: '',
    truncated: false,
    recursiveMode: false,
    intersectionMode: false,
    filteredImages: new Map(),
    imagesPerFolder: new Map(),
    currentIndices: new Map(),
    alignNonce: 0,
    alignSourcePath: null,
    alignOffset: 0,
    blind: null,
    setRecursiveMode: vi.fn(),
    setIntersectionMode: vi.fn(),
    setSearchQuery: vi.fn(),
    alignByName: vi.fn(),
    setCurrentIndex: vi.fn(),
    assignFreeWindow: vi.fn(),
  } as unknown as UseImageCompareReturn;
}

function videoCompare(freeWindows: UseVideoCompareReturn['freeWindows']) {
  return {
    ...imageCompare([null, null, null, null]),
    freeWindows,
    filteredVideos: new Map(),
    videosPerFolder: new Map(),
    currentVideoIndices: new Map(),
    setCurrentVideoIndex: vi.fn(),
  } as unknown as UseVideoCompareReturn;
}

const image = { name: 'a.jpg', path: '/a.jpg' };
const video = { name: 'a.mp4', path: '/a.mp4' };

afterEach(cleanup);

describe('free compare clear windows', () => {
  it('clears all image windows from the hint bar', () => {
    const onClear = vi.fn();
    render(
      <ThumbnailPanel
        compare={imageCompare([image, null, null, null])}
        onClearFreeWindows={onClear}
      />,
    );

    fireEvent.click(screen.getByTitle('清空所有自由对比窗口'));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('clears all video windows from the hint bar', () => {
    const onClear = vi.fn();
    render(
      <VideoThumbnailPanel
        compare={videoCompare([video, null, { ...video, name: 'b.mp4', path: '/b.mp4' }, null])}
        onClearFreeWindows={onClear}
      />,
    );

    fireEvent.click(screen.getByTitle('清空所有自由对比窗口'));
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('keeps the clear action visible but disabled when no window has content', () => {
    render(
      <ThumbnailPanel
        compare={imageCompare([null, null, null, null])}
        onClearFreeWindows={vi.fn()}
      />,
    );

    const button = screen.getByTitle('清空所有自由对比窗口') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toContain('清空全部');
  });
});
