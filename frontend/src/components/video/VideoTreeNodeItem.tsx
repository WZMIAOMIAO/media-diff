import type { MouseEvent as ReactMouseEvent } from 'react';
import { useI18n } from '../../i18n';
import type { VideoTreeNode } from '../../types/video';

interface VideoTreeNodeItemProps {
  node: VideoTreeNode;
  depth: number;
  onToggle: (path: string) => void;
  onContextMenu: (e: ReactMouseEvent, node: VideoTreeNode) => void;
  onRemoveRoot?: (path: string) => void;
  onSelectVideo?: (videoPath: string) => void;
  activePath?: string | null;
  onActivateFolder?: (path: string) => void;
}

function VideoTreeNodeItem({
  node,
  depth,
  onToggle,
  onContextMenu,
  onRemoveRoot,
  onSelectVideo,
  activePath = null,
  onActivateFolder,
}: VideoTreeNodeItemProps) {
  const { t } = useI18n();
  const isDir = node.isDir;
  const isRoot = depth === 0;
  // Show the expand arrow for directories that have children OR are not yet
  // loaded. The backend's has_children only counts subdirectories, so a
  // folder containing only video files would otherwise be unexpandable.
  const showArrow = isDir && (node.hasChildren === true || !node.loaded);
  const isLeafDir = isDir && node.hasChildren === false && node.loaded;
  const indent = depth * 14;

  const handleContextMenu = (e: ReactMouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onContextMenu(e, node);
  };

  const handleVideoClick = () => {
    if (!isDir && onSelectVideo) onSelectVideo(node.path);
  };

  const active = isDir && node.path === activePath;

  return (
    <div>
      <div
        onContextMenu={handleContextMenu}
        onClick={() => {
          if (isDir) onActivateFolder?.(node.path);
          else handleVideoClick();
        }}
        title={node.path}
        className={`flex items-center gap-1 h-7 pr-1 select-none ${
          isDir ? 'cursor-default' : 'cursor-pointer'
        } ${active ? 'bg-[#2b2b2b]' : 'hover:bg-[#2b2b2b]'}`}
        style={{ paddingLeft: `${indent + 4}px` }}
      >
        {isDir ? (
          <>
            <span
              onClick={() => {
                if (showArrow) onToggle(node.path);
              }}
              className={`w-4 text-xs text-[#888888] ${
                showArrow ? 'cursor-pointer hover:text-[#e0e0e0]' : ''
              }`}
            >
              {showArrow ? (node.expanded ? '▼' : '▶') : ''}
            </span>
            <span className={`text-sm ${isLeafDir ? 'opacity-60' : ''}`}>📁</span>
          </>
        ) : (
          <>
            <span className="w-4" />
            <span className="text-sm opacity-90">🎬</span>
          </>
        )}
        <span
          className={`flex-1 min-w-0 truncate text-sm ${
            isDir
              ? active
                ? 'text-[#4a9eff]'
                : 'text-[#e0e0e0]'
              : 'text-[#c0c0c0] hover:text-[#e0e0e0]'
          }`}
        >
          {node.name}
        </span>
        {isRoot && onRemoveRoot && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemoveRoot(node.path);
            }}
            title={t('common.removeRoot')}
            className="shrink-0 text-[#888888] hover:text-[#ef4444] text-base leading-none px-1"
          >
            ×
          </button>
        )}
      </div>
      {isDir &&
        node.expanded &&
        node.children &&
        node.children.map((child) => (
          <VideoTreeNodeItem
            key={child.path}
            node={child}
            depth={depth + 1}
            onToggle={onToggle}
            onContextMenu={onContextMenu}
             onRemoveRoot={onRemoveRoot}
             onSelectVideo={onSelectVideo}
             activePath={activePath}
             onActivateFolder={onActivateFolder}
           />
         ))}
    </div>
  );
}

export default VideoTreeNodeItem;
