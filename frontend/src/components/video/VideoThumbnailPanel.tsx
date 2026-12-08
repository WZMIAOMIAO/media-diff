import { useEffect, useState, type MouseEvent as ReactMouseEvent } from 'react';
import type { UseVideoCompareReturn } from '../../hooks/video/useVideoCompare';
import VideoThumbnailColumn from './VideoThumbnailColumn';
import Toggle from '../Toggle';
import ContextMenu from '../ContextMenu';
import type { VideoEntry } from '../../types/video';
import { useI18n } from '../../i18n';

interface VideoThumbnailPanelProps {
  compare: UseVideoCompareReturn;
  onClearFreeWindows?: () => void;
}

const MIN_W = 220;
const MAX_W = 800;
const DEFAULT_W = 300;

interface ContextMenuState {
  x: number;
  y: number;
  video: VideoEntry;
}

function VideoThumbnailPanel({ compare, onClearFreeWindows }: VideoThumbnailPanelProps) {
  const { t } = useI18n();
  const [width, setWidth] = useState(DEFAULT_W);
  const [collapsed, setCollapsed] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

  useEffect(() => {
    if (!compare.free) setContextMenu(null);
  }, [compare.free]);

  useEffect(() => {
    if (!contextMenu) return;
    const close = () => setContextMenu(null);
    window.addEventListener('click', close);
    window.addEventListener('contextmenu', close);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('contextmenu', close);
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [contextMenu]);

  const applySearch = () => compare.setSearchQuery(searchInput.trim());
  const clearSearch = () => {
    setSearchInput('');
    compare.setSearchQuery('');
  };

  const startResize = (e: ReactMouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = width;
    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const next = Math.min(MAX_W, Math.max(MIN_W, startW + dx));
      setWidth(next);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (collapsed) {
    return (
      <aside className="w-7 shrink-0 flex flex-col items-center bg-[#2b2b2b] border-r border-[#3c3c3c]">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          title={t('sidebar.expandFolder')}
          className="mt-2 text-[#888888] hover:text-[#e0e0e0]"
        >
          →
        </button>
      </aside>
    );
  }

  const showIntersection = compare.selectedFolders.length >= 2;
  const freeWindowCount = compare.freeWindows.filter(Boolean).length;
  const hasFreeWindows = freeWindowCount > 0;

  return (
    <aside
      style={{ width }}
      className="shrink-0 flex flex-col min-h-0 bg-[#2b2b2b] border-r border-[#3c3c3c] relative"
    >
      <div className="h-9 shrink-0 flex items-center gap-2 px-2 border-b border-[#3c3c3c]">
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          title={t('sidebar.collapseFolder')}
          className="text-[#888888] hover:text-[#e0e0e0] px-1"
        >
          ←
        </button>
        <span className="text-sm text-[#e0e0e0] whitespace-nowrap">{t('panel.videoList')}</span>
        <div className="flex-1" />
      </div>
      <div className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-1 px-2 py-1 border-b border-[#3c3c3c]">
        <div title={t('panel.includeSubfoldersTip')}>
          <Toggle
            checked={compare.recursiveMode}
            onChange={(v) => void compare.setRecursiveMode(v)}
            disabled={!!compare.blind || compare.selectedFolders.length === 0}
            color="#4a9eff"
            label={t('panel.includeSubfolders')}
          />
        </div>
        {showIntersection && (
          <Toggle
            checked={compare.intersectionMode}
            onChange={(v) => compare.setIntersectionMode(v)}
            disabled={!!compare.blind}
            color="#4a9eff"
            label={t('panel.intersection')}
          />
        )}
      </div>
      <div className="shrink-0 flex items-center gap-2 px-2 py-1 border-b border-[#3c3c3c]">
        <input
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') applySearch();
          }}
          placeholder={t('common.searchVideos')}
          className="flex-1 min-w-0 px-1.5 py-0.5 text-xs bg-[#333333] border border-[#3c3c3c] rounded text-[#e0e0e0] placeholder:text-[#888888] focus:outline-none focus:border-[#555555]"
        />
        {searchInput && (
          <button
            type="button"
            onClick={clearSearch}
            title={t('panel.clearSearch')}
            className="text-[#888888] hover:text-[#e0e0e0] text-xs shrink-0"
          >
            ×
          </button>
        )}
      </div>

      {compare.searchQuery && (
        <div className="px-2 py-1 text-xs text-[#888888] border-b border-[#3c3c3c]">
          {t('panel.filter', { query: compare.searchQuery })}
        </div>
      )}

      {compare.truncated && (
        <div className="px-2 py-1 text-xs text-[#fbbf24] border-b border-[#3c3c3c]">
          {t('panel.truncated')}
        </div>
      )}

      {compare.free && (
        <div className="shrink-0 flex items-center gap-2 px-2 py-1 text-xs text-[#4a9eff] border-b border-[#3c3c3c]">
          <span className="min-w-0 flex-1 truncate">{t('free.thumbnailHint')}</span>
          <button
            type="button"
            onClick={onClearFreeWindows}
            disabled={!hasFreeWindows || !onClearFreeWindows}
            title={t('free.clearWindowsTip')}
            className={`shrink-0 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium transition-colors ${
              hasFreeWindows && onClearFreeWindows
                ? 'border-[#ef4444]/40 bg-[#ef4444]/10 text-[#fca5a5] hover:border-[#ef4444] hover:bg-[#ef4444]/20 hover:text-white'
                : 'border-[#3c3c3c] text-[#666666] cursor-not-allowed'
            }`}
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
            </svg>
            <span>{t('free.clearWindows')}</span>
            {hasFreeWindows && (
              <span className="rounded bg-[#ef4444]/20 px-1 text-[10px] leading-4 tabular-nums">
                {freeWindowCount}
              </span>
            )}
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 flex">
        {compare.selectedFolders.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-sm text-[#888888]">
            {t('panel.emptyHint')}
          </div>
        ) : (
          compare.selectedFolders.map((f) => {
            const filtered = compare.filteredVideos.get(f.path) ?? [];
            const original = compare.videosPerFolder.get(f.path)?.length ?? 0;
            return (
              <VideoThumbnailColumn
                key={f.path}
                folder={f}
                videos={filtered}
                originalCount={original}
                currentIndex={compare.currentVideoIndices.get(f.path) ?? 0}
                alignNonce={compare.alignNonce}
                alignSourcePath={compare.alignSourcePath}
                alignOffset={compare.alignOffset}
                onContextMenu={(video, x, y) => {
                  if (compare.free) setContextMenu({ x, y, video });
                }}
                onSelect={(idx, e, topInViewport) => {
                  // Ctrl/Cmd or Shift: align every window to the same video
                  // (and line up the preview columns).
                  if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    const entry = filtered[idx];
                    const key = compare.recursiveMode
                      ? entry?.rel ?? entry?.name ?? ''
                      : entry?.name ?? '';
                    compare.alignByName(f.path, key, topInViewport);
                  } else {
                    compare.setCurrentVideoIndex(f.path, idx);
                  }
                }}
              />
            );
          })
        )}
      </div>

      {contextMenu && compare.free && (
        <ContextMenu x={contextMenu.x} y={contextMenu.y}>
          {[0, 1, 2, 3].map((index) => (
            <div
              key={index}
              className="px-3 py-1.5 text-sm text-[#e0e0e0] hover:bg-[#3c3c3c] cursor-default"
              onClick={() => {
                compare.assignFreeWindow(index, contextMenu.video);
                setContextMenu(null);
              }}
            >
              {t('free.addToWindow', { n: index + 1 })}
            </div>
          ))}
        </ContextMenu>
      )}

      <div
        onMouseDown={startResize}
        title={t('common.dragResize')}
        className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-10 cursor-col-resize bg-[#555555] hover:bg-[#777777] rounded-l transition-colors flex items-center justify-center"
      >
        <span className="text-[#888888] text-xs leading-none">⋮</span>
      </div>
    </aside>
  );
}

export default VideoThumbnailPanel;
