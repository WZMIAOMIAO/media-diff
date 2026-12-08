import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useVideoCompare } from '../hooks/video/useVideoCompare';
import type { VideoEntry, VideoInfo } from '../types/video';

const getVideoInfoMock = vi.hoisted(() => vi.fn());
const listVideosMock = vi.hoisted(() => vi.fn());

vi.mock('../api/video', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../api/video')>();
  return {
    ...actual,
    listVideos: listVideosMock,
    getVideoInfo: getVideoInfoMock,
  };
});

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

describe('video free compare mode', () => {
  beforeEach(() => {
    getVideoInfoMock.mockReset();
    listVideosMock.mockReset();
    getVideoInfoMock.mockImplementation((path: string) =>
      Promise.resolve(info(path)),
    );
    listVideosMock.mockResolvedValue({ videos: [] });
  });

  it('shows windows up to the highest assigned window id', async () => {
    const { result } = renderHook(() => useVideoCompare());
    expect(result.current.freeWindows).toEqual([null, null, null, null]);

    act(() => {
      result.current.setFree(true);
      expect(result.current.assignFreeWindow(3, video('a.mp4'))).toBe(true);
    });

    expect(result.current.freeStage.selectedFolders.map((f) => f.path)).toEqual(
      ['free:0', 'free:1', 'free:2', 'free:3'],
    );
    expect(result.current.freeStage.currentVideos.get('free:3')).toEqual(
      video('a.mp4'),
    );
    expect(result.current.freeStage.currentVideos.get('free:0')).toBeNull();

    act(() => {
      expect(result.current.assignFreeWindow(0, video('b.mp4'))).toBe(true);
      expect(result.current.assignFreeWindow(0, video('c.mp4'))).toBe(true);
    });
    expect(result.current.freeWindows[0]?.name).toBe('c.mp4');
    expect(result.current.freeWindows[3]?.name).toBe('a.mp4');

    await waitFor(() => {
      expect(result.current.freeStage.videoInfos.has('free:0')).toBe(true);
      expect(result.current.freeStage.videoInfos.has('free:3')).toBe(true);
      expect(result.current.freeStage.allVideosReady).toBe(true);
    });

    act(() => {
      expect(result.current.clearFreeWindow(3)).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders.map((f) => f.path)).toEqual([
      'free:0',
    ]);
    expect(result.current.freeStage.currentVideos.get('free:0')).toEqual(
      video('c.mp4'),
    );
  });

  it('keeps gaps but shrinks to the remaining highest window id', () => {
    const { result } = renderHook(() => useVideoCompare());
    act(() => {
      result.current.assignFreeWindow(0, video('a.mp4'));
      result.current.assignFreeWindow(1, video('b.mp4'));
      result.current.assignFreeWindow(2, video('c.mp4'));
    });

    act(() => {
      expect(result.current.clearFreeWindow(1)).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders).toHaveLength(3);
    expect(result.current.freeStage.currentVideos.get('free:1')).toBeNull();
    expect(result.current.freeStage.currentVideos.get('free:2')).toEqual(
      video('c.mp4'),
    );

    act(() => {
      expect(result.current.clearFreeWindow(2)).toBe(true);
    });
    expect(result.current.freeStage.selectedFolders).toHaveLength(1);
    expect(result.current.freeStage.currentVideos.get('free:0')).toEqual(
      video('a.mp4'),
    );

    act(() => {
      expect(result.current.clearFreeWindow(0)).toBe(true);
      expect(result.current.clearFreeWindow(0)).toBe(false);
    });
    expect(result.current.freeStage.selectedFolders).toEqual([]);

    act(() => result.current.clearFreeWindows());
    expect(result.current.freeWindows).toEqual([null, null, null, null]);
  });

  it('clears free assignments when clearing normal folders outside free mode', async () => {
    const { result } = renderHook(() => useVideoCompare());
    await act(async () => {
      await result.current.addFolder('/v/A');
    });
    act(() => {
      result.current.setFree(true);
      result.current.assignFreeWindow(0, video('a.mp4'));
      result.current.setFree(false);
    });

    act(() => result.current.clearFolders());

    expect(result.current.free).toBe(false);
    expect(result.current.freeWindows).toEqual([null, null, null, null]);
  });

  it('exits free mode and clears assignments when all folders are cleared', async () => {
    const { result } = renderHook(() => useVideoCompare());
    await act(async () => {
      await result.current.addFolder('/v/A');
    });
    act(() => {
      result.current.setFree(true);
      result.current.assignFreeWindow(0, video('a.mp4'));
    });
    expect(result.current.free).toBe(true);

    act(() => result.current.clearFolders());

    expect(result.current.free).toBe(false);
    expect(result.current.freeWindows).toEqual([null, null, null, null]);
  });
});
