import { useCallback, useEffect, useMemo, useState } from 'react';
import type { VideoPlayerApi } from '../../hooks/video/useVideoPlayer';
import { useSharedZoom } from '../../hooks/useSharedZoom';
import { clearFramesForOtherPaths, setPinnedFrames } from '../../api/video';
import { sharedToOwnFrame } from '../../utils/frame';
import type { WatermarkConfig } from '../../types';
import type { VideoEntry, VideoStageApi } from '../../types/video';
import type { SamplePos } from '../ColorReadout';
import VideoWindow from './VideoWindow';
import WipeStack from '../WipeStack';
import PlayerBar from './PlayerBar';
import { useI18n } from '../../i18n';

const PREFETCH_RANGE = 3;

// Only text-editable widgets should swallow the global player shortcuts. Other
// focusable controls (the progress <input type="range">, checkboxes, buttons…)
// must keep letting a/d/arrows/space through, otherwise a/d stop working after
// the user drags the progress bar (it keeps focus and becomes the key target).
const TEXT_ENTRY_INPUT_TYPES = new Set([
  'text',
  'search',
  'password',
  'email',
  'url',
  'tel',
  'number',
  'date',
  'datetime-local',
  'month',
  'time',
  'week',
]);

function isTextEntryTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  if (el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
  return (
    el.tagName === 'INPUT' &&
    TEXT_ENTRY_INPUT_TYPES.has((el as HTMLInputElement).type)
  );
}

interface VideoCompareAreaProps {
  compare: VideoStageApi;
  player: VideoPlayerApi;
  histogramEnabled: boolean;
  colorPickerEnabled: boolean;
  watermarkConfigs: Record<number, WatermarkConfig>;
  treeRoots: string[];
  /** Free mode has no folder playlist to advance. */
  showAutoNext?: boolean;
  /** Free mode has no per-window next/previous video action. */
  allowVideoSwitch?: boolean;
  emptyText?: string;
  /** Free mode: remove the assigned clip from this window. */
  onRemoveWindow?: (index: number) => void;
}

interface WindowInfo {
  index: number;
  folderPath: string;
  video: VideoEntry | null;
}

function VideoCompareArea({
  compare,
  player,
  histogramEnabled,
  colorPickerEnabled,
  watermarkConfigs,
  treeRoots,
  showAutoNext = true,
  allowVideoSwitch = true,
  emptyText,
  onRemoveWindow,
}: VideoCompareAreaProps) {
  const { t } = useI18n();
  const sharedZoom = useSharedZoom();
  const { zoomByAt } = sharedZoom;
  const { selectedFolders, filteredVideos, currentVideos, currentVideoIndices, videoInfos, nextVideo, prevVideo, blind, wipe, allVideosReady, reportTranscodeState } = compare;
  // Playback cannot start while any displayed video is still transcoding.
  const playDisabled = !allVideosReady;
  const [samplePos, setSamplePos] = useState<SamplePos | null>(null);
  const [sampleSide, setSampleSide] = useState<'first' | 'second' | null>(null);

  const handleSample = useCallback(
    (pos: SamplePos | null, side?: 'first' | 'second') => {
      setSamplePos(pos);
      setSampleSide(pos ? side ?? null : null);
    },
    [],
  );

  useEffect(() => {
    if (!colorPickerEnabled) setSamplePos(null);
  }, [colorPickerEnabled]);

  const videosKey = useMemo(
    () =>
      selectedFolders
        .map((f) => `${f.path}:${currentVideos.get(f.path)?.path ?? ''}`)
        .join('|'),
    [selectedFolders, currentVideos],
  );

  // keyboard: ←/→ switch video, a/d step frame, space play/pause, ↑/↓ zoom.
  // Zoom/pan stays active during playback and is shared with the paused frame.
  const { stepFrame, togglePlay, isPlaying } = player;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTextEntryTarget(e.target)) return;
      if (e.key === 'ArrowLeft') {
        if (allowVideoSwitch) {
          e.preventDefault();
          prevVideo();
        }
      } else if (e.key === 'ArrowRight') {
        if (allowVideoSwitch) {
          e.preventDefault();
          nextVideo();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        zoomByAt(1.15, null, null);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        zoomByAt(1 / 1.15, null, null);
      } else if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        stepFrame(-1);
      } else if (e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        stepFrame(1);
      } else if (e.key === ' ') {
        e.preventDefault();
        // Space can pause, but cannot start playback until every video is ready.
        if (isPlaying || allVideosReady) togglePlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    nextVideo,
    prevVideo,
    stepFrame,
    togglePlay,
    zoomByAt,
    isPlaying,
    allVideosReady,
    allowVideoSwitch,
  ]);

  // reset fit on video switch
  const { resetFit } = sharedZoom;
  useEffect(() => {
    resetFit();
  }, [videosKey, resetFit]);

  // free frame caches from videos no longer selected (without touching frames
  // of currently displayed videos)
  useEffect(() => {
    const keep = new Set<string>();
    for (const f of selectedFolders) {
      const v = currentVideos.get(f.path);
      if (v) keep.add(v.path);
    }
    clearFramesForOtherPaths(keep);
  }, [videosKey, selectedFolders, currentVideos]);

  // Pin the frames each visible window may currently display (currentFrame
  // +/- prefetch range) so the LRU cap never revokes a displayed frame. The
  // cache keys use each video's own frame index, so convert first.
  const { currentFrame, refFps } = player;
  useEffect(() => {
    const pinned = new Set<string>();
    for (const f of selectedFolders) {
      const v = currentVideos.get(f.path);
      if (!v) continue;
      const info = videoInfos.get(f.path);
      for (let d = -PREFETCH_RANGE; d <= PREFETCH_RANGE; d++) {
        const shared = currentFrame + d;
        if (shared < 1) continue;
        const own = sharedToOwnFrame(
          shared,
          refFps,
          info?.fps ?? 0,
          info?.frame_count ?? 0,
        );
        if (own >= 1) pinned.add(`${v.path}@@${own}`);
      }
    }
    setPinnedFrames(pinned);
  }, [selectedFolders, currentVideos, currentFrame, videoInfos, refFps]);

  if (selectedFolders.length === 0) {
    return (
      <main className="flex-1 min-w-0 flex flex-col">
        <div className="flex-1 flex items-center justify-center bg-[#1e1e1e]">
          <span className="text-sm text-[#888888]">
            {emptyText ?? t('compare.emptyVideo')}
          </span>
        </div>
      </main>
    );
  }

  const blindName = blind ? blind.order[blind.index] : undefined;
  const blindKeyOf = (v: VideoEntry) =>
    blind?.recursive ? v.rel ?? v.name : v.name;

  const allWindows: WindowInfo[] = selectedFolders.map((f, i) => {
    if (blind) {
      const order = (blindName && blind.displayOrders[blindName]) || selectedFolders.map((_, k) => k);
      const folder = selectedFolders[order[i] ?? i] ?? f;
      const video =
        (filteredVideos.get(folder.path) ?? []).find((v) => blindKeyOf(v) === blindName) ?? null;
      return { index: i, folderPath: folder.path, video };
    }
    return { index: i, folderPath: f.path, video: currentVideos.get(f.path) ?? null };
  });

  const mainFps = refFps;

  const renderWindow = (i: number) => {
    const w = allWindows[i];
    const idx = blind ? blind.index : currentVideoIndices.get(w.folderPath) ?? 0;
    const totalVideos = blind
      ? blind.total
      : filteredVideos.get(w.folderPath)?.length ?? 0;
    return (
      <VideoWindow
        // Key by visual position, not folder path: in blind mode the folder
        // shown in a window changes between groups, and re-keying would remount
        // the window (losing hover state, which breaks the numeric-key overlay).
        key={i}
        index={i}
        folderPath={w.folderPath}
        video={w.video}
        videoInfo={videoInfos.get(w.folderPath)}
        treeRoots={treeRoots}
        videoIndex={idx}
        totalVideos={totalVideos}
        player={player}
        refFps={refFps}
        videoInfos={videoInfos}
        sharedZoom={sharedZoom}
        histogramEnabled={histogramEnabled}
        colorPickerEnabled={colorPickerEnabled}
        samplePos={samplePos}
        onSample={handleSample}
        onTranscodeState={reportTranscodeState}
        watermarkConfig={watermarkConfigs[i]}
        allWindows={allWindows}
        titlePosition={selectedFolders.length === 4 && i >= 2 ? 'bottom' : 'top'}
        wipeMode={wipe}
        wipeSide={i === 0 ? 'first' : 'second'}
        showColorReadout={!wipe || sampleSide === (i === 0 ? 'first' : 'second')}
        onRemove={
          onRemoveWindow && w.video
            ? () => onRemoveWindow(w.index)
            : undefined
        }
        blindVote={
          blind && blindName && w.video
            ? {
                alias: blind.aliases[w.folderPath] ?? '',
                votedAlias: blind.votes.get(blindName) ?? null,
                onVote: () => {
                  const alias = blind.aliases[w.folderPath] ?? '';
                  const current = blind.votes.get(blindName) ?? null;
                  void blind.vote(blindName, current === alias ? null : alias);
                },
              }
            : null
        }
      />
    );
  };

  const windowsArea =
    wipe && selectedFolders.length === 2 ? (
      <WipeStack first={renderWindow(0)} second={renderWindow(1)} />
    ) : selectedFolders.length === 4 ? (
      <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-2 gap-px bg-[#3c3c3c]">
        {renderWindow(0)}
        {renderWindow(1)}
        {renderWindow(2)}
        {renderWindow(3)}
      </div>
    ) : (
      <div className="flex-1 min-h-0 flex gap-px bg-[#3c3c3c]">
        {selectedFolders.map((_, i) => (
          <div key={i} className="flex-1 min-w-0 min-h-0">
            {renderWindow(i)}
          </div>
        ))}
      </div>
    );

  return (
    <main className="flex-1 min-w-0 min-h-0 flex flex-col">
      {windowsArea}
      <PlayerBar
        player={player}
        mainFps={mainFps}
        playDisabled={playDisabled}
        showAutoNext={showAutoNext}
      />
    </main>
  );
}

export default VideoCompareArea;
