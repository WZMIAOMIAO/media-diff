import { useEffect, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import type { VideoFolderTreeApi } from '../../hooks/video/useVideoFolderTree';
import type { VideoTreeNode } from '../../types/video';
import { getRelativePath, toForwardSlashes } from '../../utils/path';
import { copyText } from '../../utils/clipboard';
import { downloadFile, downloadFolder } from '../../utils/download';
import { useI18n } from '../../i18n';
import ContextMenu from '../ContextMenu';
import VideoTreeNodeItem from './VideoTreeNodeItem';

interface VideoFolderTreeProps {
  tree: VideoFolderTreeApi;
  onAddToCompare?: (path: string) => void;
  onSelectVideo?: (videoPath: string) => void;
  /** Folder currently driving the free-mode candidate list. */
  activePath?: string | null;
  onActivateFolder?: (path: string) => void;
}

interface ContextMenuState {
  x: number;
  y: number;
  node: VideoTreeNode;
}

type MenuItem = 'add' | 'refresh' | 'download' | 'copyAbs' | 'copyRel';

const MENU_ITEMS: MenuItem[] = [
  'add',
  'refresh',
  'download',
  'copyAbs',
  'copyRel',
];

const MENU_LABEL: Record<MenuItem, string> = {
  add: 'tree.menu.add',
  refresh: 'tree.menu.refresh',
  download: 'tree.menu.download',
  copyAbs: 'tree.menu.copyAbs',
  copyRel: 'tree.menu.copyRel',
};

function getParentPath(path: string): string {
  if (!path) return path;
  if (path === '/') return '/';
  if (/^[a-zA-Z]:[\\/]?$/.test(path)) return path;
  const trimmed = path.replace(/[/\\]+$/, '');
  if (!trimmed) return path;
  const idx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (idx < 0) return trimmed;
  if (idx === 0) return '/';
  return trimmed.substring(0, idx);
}

function VideoFolderTree({
  tree,
  onAddToCompare,
  onSelectVideo,
  activePath = null,
  onActivateFolder,
}: VideoFolderTreeProps) {
  const { t } = useI18n();
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);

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

  const handleContextMenu = (e: ReactMouseEvent, node: VideoTreeNode) => {
    setContextMenu({ x: e.clientX, y: e.clientY, node });
  };

  const handleMenuClick = (item: MenuItem) => {
    if (!contextMenu) return;
    const node = contextMenu.node;
    setContextMenu(null);
    // For video file nodes, folder-level actions target the containing folder.
    const folderPath = node.isDir ? node.path : getParentPath(node.path);
    if (item === 'add') {
      if (onAddToCompare) void onAddToCompare(folderPath);
    } else if (item === 'refresh') {
      void tree.refreshNode(folderPath);
    } else if (item === 'download') {
      // Download targets the node itself (a video file downloads directly; a
      // folder is zipped), not the containing folder.
      if (node.isDir) {
        void downloadFolder(node.path);
      } else {
        void downloadFile(node.path);
      }
    } else if (item === 'copyAbs') {
      void copyText(toForwardSlashes(node.path));
    } else if (item === 'copyRel') {
      void copyText(getRelativePath(node.path, tree.roots));
    }
  };

  const menuItems = onAddToCompare
    ? MENU_ITEMS
    : MENU_ITEMS.filter((item) => item !== 'add');

  return (
    <div className="flex-1 min-h-0 overflow-auto py-1">
      {tree.roots.length === 0 ? (
        <div className="px-3 py-2 text-sm text-[#888888]">
          {t('tree.empty')}
        </div>
      ) : (
        tree.roots.map((node) => (
          <VideoTreeNodeItem
            key={node.path}
            node={node}
            depth={0}
            onToggle={tree.toggleExpand}
            onContextMenu={handleContextMenu}
            onRemoveRoot={tree.removeRoot}
            onSelectVideo={onSelectVideo}
            activePath={activePath}
            onActivateFolder={onActivateFolder}
          />
        ))
      )}

      {contextMenu && (
        <ContextMenu x={contextMenu.x} y={contextMenu.y}>
          {menuItems.map((item) => (
            <div
              key={item}
              title={
                item === 'copyAbs'
                  ? toForwardSlashes(contextMenu.node.path)
                  : item === 'copyRel'
                    ? getRelativePath(contextMenu.node.path, tree.roots)
                    : undefined
              }
              className="px-3 py-1.5 text-sm text-[#e0e0e0] hover:bg-[#3c3c3c] cursor-default"
              onClick={() => handleMenuClick(item)}
            >
              {t(MENU_LABEL[item])}
            </div>
          ))}
        </ContextMenu>
      )}
    </div>
  );
}

export default VideoFolderTree;
