import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useImageCompare } from '../hooks/useImageCompare';
import { useVideoCompare } from '../hooks/video/useVideoCompare';
import { t } from '../i18n/store';

const listImagesMock = vi.hoisted(() => vi.fn());
const listVideosMock = vi.hoisted(() => vi.fn());
const getVideoInfoMock = vi.hoisted(() => vi.fn());
const showAlertMock = vi.hoisted(() => vi.fn());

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

vi.mock('../dialog/store', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../dialog/store')>();
  return { ...actual, showAlert: showAlertMock };
});

describe('duplicate comparison folder', () => {
  beforeEach(() => {
    listImagesMock.mockReset();
    listVideosMock.mockReset();
    getVideoInfoMock.mockReset();
    showAlertMock.mockReset();
    listImagesMock.mockResolvedValue({ images: [] });
    listVideosMock.mockResolvedValue({ videos: [] });
    getVideoInfoMock.mockResolvedValue(null);
  });

  it('alerts when adding an image folder twice', async () => {
    const { result } = renderHook(() => useImageCompare());
    await act(async () => {
      await result.current.addFolder('/v/A');
      await result.current.addFolder('/v/A');
    });

    expect(showAlertMock).toHaveBeenCalledOnce();
    expect(showAlertMock).toHaveBeenCalledWith(t('tree.alreadyAdded'));
  });

  it('alerts when adding a video folder twice', async () => {
    const { result } = renderHook(() => useVideoCompare());
    await act(async () => {
      await result.current.addFolder('/v/A');
      await result.current.addFolder('/v/A');
    });

    expect(showAlertMock).toHaveBeenCalledOnce();
    expect(showAlertMock).toHaveBeenCalledWith(t('tree.alreadyAdded'));
  });
});
