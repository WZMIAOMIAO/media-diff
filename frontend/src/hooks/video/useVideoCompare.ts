import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { voteBlindEval } from '../../api';
import {
  evictVideoThumbnailCacheForFolders,
  getVideoInfo,
  listVideos,
} from '../../api/video';
import type {
  TranscodeState,
  VideoEntry,
  VideoInfo,
  VideoStageApi,
} from '../../types/video';
import type {
  AnnotationApi,
  AnnotationEntry,
  BlindEvalApi,
  BlindSetupResult,
  SelectedFolder,
} from '../../types';
import { useAnnotation, buildPathGroups } from '../useAnnotation';
import { t } from '../../i18n/store';
import { showAlert } from '../../dialog/store';

const VIDEO_COMMON_TEXTS_KEY = 'video_viewer_common_texts';

export interface UseVideoCompareReturn {
  selectedFolders: SelectedFolder[];
  addFolder: (path: string) => Promise<void>;
  removeFolder: (path: string) => boolean;
  /** Reorder selected folders; columns/windows follow. Blocked in annotation/blind. */
  moveFolder: (from: number, to: number) => boolean;
  clearFolders: () => boolean;

  videosPerFolder: Map<string, VideoEntry[]>;
  filteredVideos: Map<string, VideoEntry[]>;
  currentVideoIndices: Map<string, number>;
  setCurrentVideoIndex: (folderPath: string, idx: number) => void;
  /** Advance every window to the next video; returns true if it moved. */
  nextVideo: () => boolean;
  prevVideo: () => void;
  alignByName: (folderPath: string, videoName: string, anchorTop?: number) => void;
  alignByIndex: (idx: number) => void;
  /**
   * Increments on every align action (Shift/Ctrl+click). Thumbnail columns watch
   * it to line up their scroll so the aligned video sits at the same position.
   */
  alignNonce: number;
  /** Column the align originated from (keeps its position); others match it. */
  alignSourcePath: string | null;
  alignOffset: number;
  selectVideoByPath: (videoPath: string) => boolean;

  currentVideos: Map<string, VideoEntry | null>;
  videoInfos: Map<string, VideoInfo>;
  /**
   * True when every displayed video is ready to play: playable videos, and
   * videos that need transcoding have finished. Playback is gated on this so a
   * not-yet-ready/transcoding video is never used as the sync reference.
   */
  allVideosReady: boolean;
  /** Report a window's live transcode state so allVideosReady can be derived. */
  reportTranscodeState: (folderPath: string, state: TranscodeState) => void;

  searchQuery: string;
  setSearchQuery: (q: string) => void;
  intersectionMode: boolean;
  setIntersectionMode: (b: boolean) => void;
  recursiveMode: boolean;
  setRecursiveMode: (b: boolean) => void;
  /** True when a recursive listing hit the backend entry cap. */
  truncated: boolean;

  blind: BlindEvalApi | null;
  enterBlind: (result: BlindSetupResult) => void;
  exitBlind: () => void;

  annotation: AnnotationApi | null;
  enterAnnotation: (outputPath: string, entries: AnnotationEntry[]) => void;
  exitAnnotation: () => void;

  // Wipe compare mode
  wipe: boolean;
  setWipe: (active: boolean) => void;

  // Free compare mode: four fixed window slots filled from thumbnail menus.
  free: boolean;
  setFree: (active: boolean) => void;
  freeWindows: (VideoEntry | null)[];
  assignFreeWindow: (index: number, video: VideoEntry) => boolean;
  clearFreeWindow: (index: number) => boolean;
  clearFreeWindows: () => void;
  freeStage: VideoStageApi;
}

interface BlindRuntime {
  aliases: Record<string, string>;
  order: string[];
  displayOrders: Record<string, number[]>;
  outputPath: string;
  winLists: Record<string, string[]>;
  /** Whether the common file keys are folder-relative paths (recursive). */
  recursive: boolean;
}

/** Pairing key: file name in flat mode, folder-relative path in recursive mode. */
function pairKeyOf(video: { name: string; rel?: string }, recursive: boolean): string {
  return recursive ? video.rel ?? video.name : video.name;
}

function missingEntry(key: string): VideoEntry {
  return { name: '', path: '', rel: key, missing: true };
}

function freeSlotKey(index: number): string {
  return `free:${index}`;
}

function winListsFromData(
  data: Record<string, unknown>,
  aliases: Record<string, string>,
): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const alias of new Set(Object.values(aliases))) {
    const value = data[`${alias}_win_list`];
    result[alias] = Array.isArray(value) ? (value as string[]) : [];
  }
  return result;
}

function getPathName(path: string): string {
  if (!path) return '';
  if (path === '/') return '/';
  const trimmed = path.replace(/[/\\]+$/, '');
  if (!trimmed || trimmed === '/') return '/';
  const idx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (idx === -1) return trimmed;
  return trimmed.substring(idx + 1);
}

function getParentPath(path: string): string {
  const trimmed = path.replace(/[/\\]+$/, '');
  if (!trimmed || trimmed === '/') return '/';
  const idx = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'));
  if (idx <= 0) return '/';
  return trimmed.substring(0, idx);
}

function normalizePath(path: string): string {
  // Unify separators (Windows accepts both / and \), strip trailing
  // separators, and lower-case Windows-style paths for case-insensitive
  // comparison. POSIX paths are compared case-sensitively.
  let p = path.replace(/\\/g, '/').replace(/\/+$/, '');
  if (/^[a-zA-Z]:/.test(p)) p = p.toLowerCase();
  return p || '/';
}

export function useVideoCompare(): UseVideoCompareReturn {
  const foldersRef = useRef<SelectedFolder[]>([]);
  const videosRef = useRef<Map<string, VideoEntry[]>>(new Map());
  const indicesRef = useRef<Map<string, number>>(new Map());
  const infosRef = useRef<Map<string, VideoInfo>>(new Map());
  // Live transcode state per folder, reported by each VideoWindow, so the page
  // can gate playback until every displayed video is ready.
  const transcodeStatesRef = useRef<Map<string, TranscodeState>>(new Map());
  const [tick, setTick] = useState(0);
  const forceUpdate = useCallback(() => setTick((t) => t + 1), []);
  // Bumped on every align action so thumbnail columns line up their scroll.
  const [alignNonce, setAlignNonce] = useState(0);
  const alignSourcePathRef = useRef<string | null>(null);
  const alignOffsetRef = useRef(0);

  const reportTranscodeState = useCallback(
    (folderPath: string, state: TranscodeState) => {
      if (transcodeStatesRef.current.get(folderPath) === state) return;
      transcodeStatesRef.current.set(folderPath, state);
      forceUpdate();
    },
    [forceUpdate],
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [intersectionMode, setIntersectionModeState] = useState(false);
  const [recursiveMode, setRecursiveModeState] = useState(false);
  const [wipe, setWipeState] = useState(false);
  const wipeRef = useRef(false);
  const setWipe = useCallback((active: boolean) => {
    wipeRef.current = active;
    setWipeState(active);
  }, []);

  const [free, setFreeState] = useState(false);
  const freeRef = useRef(false);
  const setFree = useCallback((active: boolean) => {
    freeRef.current = active;
    setFreeState(active);
  }, []);
  const [freeWindows, setFreeWindows] = useState<(VideoEntry | null)[]>([
    null,
    null,
    null,
    null,
  ]);
  const freeWindowsRef = useRef(freeWindows);
  freeWindowsRef.current = freeWindows;
  const [freeInfoByPath, setFreeInfoByPath] = useState<Map<string, VideoInfo>>(
    new Map(),
  );
  const freeInfoByPathRef = useRef(freeInfoByPath);
  freeInfoByPathRef.current = freeInfoByPath;
  const freeTranscodeStatesRef = useRef<Map<string, TranscodeState>>(new Map());
  const recursiveRef = useRef(recursiveMode);
  const [truncated, setTruncated] = useState(false);

  const blindRef = useRef<BlindRuntime | null>(null);
  const blindIndexRef = useRef(0);
  const prevModeRef = useRef<{ intersectionMode: boolean; searchQuery: string } | null>(null);

  const selectedFolders = foldersRef.current;
  const videosPerFolder = videosRef.current;
  const currentVideoIndices = indicesRef.current;
  const videoInfos = infosRef.current;

  const filteredVideos = useMemo(() => {
    const map = new Map<string, VideoEntry[]>();
    const q = searchQuery.trim().toLowerCase();
    const blind = blindRef.current;

    if (blind) {
      for (const f of foldersRef.current) {
        const vids = videosRef.current.get(f.path) ?? [];
        const byKey = new Map(
          vids.map((v) => [pairKeyOf(v, blind.recursive), v] as const),
        );
        let list = blind.order
          .map((k) => byKey.get(k))
          .filter((x): x is VideoEntry => x !== undefined);
        if (q) {
          list = list.filter((v) =>
            pairKeyOf(v, blind.recursive).toLowerCase().includes(q),
          );
        }
        map.set(f.path, list);
      }
      return map;
    }

    if (recursiveRef.current) {
      const folders = foldersRef.current;
      const perFolder = folders.map((f) => {
        const byKey = new Map<string, VideoEntry>();
        for (const v of videosRef.current.get(f.path) ?? []) {
          byKey.set(pairKeyOf(v, true), v);
        }
        return byKey;
      });
      let keys: string[];
      if (folders.length === 0) {
        keys = [];
      } else if (intersectionMode && folders.length >= 2) {
        let common: Set<string> | null = null;
        for (const m of perFolder) {
          const s = new Set(m.keys());
          if (common === null) {
            common = s;
          } else {
            for (const k of [...common]) {
              if (!s.has(k)) common.delete(k);
            }
          }
        }
        keys = [...(common ?? new Set<string>())];
      } else {
        const union = new Set<string>();
        for (const m of perFolder) {
          for (const k of m.keys()) union.add(k);
        }
        keys = [...union];
      }
      keys.sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }),
      );
      if (q) keys = keys.filter((k) => k.toLowerCase().includes(q));
      folders.forEach((f, i) => {
        const m = perFolder[i];
        map.set(
          f.path,
          keys.map((k) => m.get(k) ?? missingEntry(k)),
        );
      });
      return map;
    }

    let intersectionNames: Set<string> | null = null;
    if (intersectionMode && foldersRef.current.length >= 2) {
      for (const f of foldersRef.current) {
        const vids = videosRef.current.get(f.path) ?? [];
        const names = new Set(vids.map((v) => v.name));
        if (intersectionNames === null) {
          intersectionNames = names;
        } else {
          for (const n of [...intersectionNames]) {
            if (!names.has(n)) intersectionNames.delete(n);
          }
        }
      }
    }
    for (const f of foldersRef.current) {
      const vids = videosRef.current.get(f.path) ?? [];
      let filtered = vids;
      if (intersectionNames) {
        filtered = filtered.filter((v) => intersectionNames.has(v.name));
      }
      if (q) {
        filtered = filtered.filter((v) => v.name.toLowerCase().includes(q));
      }
      filtered = [...filtered].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, {
          numeric: true,
          sensitivity: 'base',
        }),
      );
      map.set(f.path, filtered);
    }
    return map;
  }, [tick, searchQuery, intersectionMode, recursiveMode]);

  const filteredVideosRef = useRef(filteredVideos);
  filteredVideosRef.current = filteredVideos;

  // 标注：当前图组（按窗口顺序）的视频绝对路径。缺失占位（递归模式）不参与。
  const annPaths: string[] = [];
  for (const f of foldersRef.current) {
    const list = filteredVideosRef.current.get(f.path) ?? [];
    if (list.length === 0) continue;
    const idx = Math.min(Math.max(indicesRef.current.get(f.path) ?? 0, 0), list.length - 1);
    const item = list[idx];
    if (item && !item.missing && item.path) annPaths.push(item.path);
  }
  const {
    annotation,
    enter: enterAnnotation,
    exit: exitAnnotation,
  } = useAnnotation({
    media: 'video',
    currentPaths: annPaths,
    getGroups: () =>
      buildPathGroups(foldersRef.current, filteredVideosRef.current),
    commonTextsKey: VIDEO_COMMON_TEXTS_KEY,
    forceUpdate,
  });

  // 将每个文件夹的索引对齐到当前盲评组编号。
  const applyBlindIndex = useCallback(() => {
    const next = new Map<string, number>();
    for (const f of foldersRef.current) {
      const len = filteredVideosRef.current.get(f.path)?.length ?? 0;
      next.set(f.path, len === 0 ? 0 : Math.min(blindIndexRef.current, len - 1));
    }
    indicesRef.current = next;
  }, []);

  useEffect(() => {
    let changed = false;
    const next = new Map(indicesRef.current);
    for (const f of foldersRef.current) {
      const l = filteredVideos.get(f.path) ?? [];
      const cur = next.get(f.path) ?? 0;
      if (l.length === 0) {
        if (cur !== 0) {
          next.set(f.path, 0);
          changed = true;
        }
      } else if (cur >= l.length) {
        next.set(f.path, l.length - 1);
        changed = true;
      }
    }
    if (changed) {
      indicesRef.current = next;
      forceUpdate();
    }
  }, [filteredVideos, forceUpdate]);

  const currentVideos = useMemo(() => {
    const map = new Map<string, VideoEntry | null>();
    for (const f of foldersRef.current) {
      const list = filteredVideosRef.current.get(f.path) ?? [];
      const idx = indicesRef.current.get(f.path) ?? 0;
      const entry = list[idx];
      map.set(f.path, entry && !entry.missing ? entry : null);
    }
    return map;
  }, [filteredVideos, tick]);

  useEffect(() => {
    let cancelled = false;
    for (const f of foldersRef.current) {
      const v = currentVideos.get(f.path);
      if (!v) continue;
      const existing = infosRef.current.get(f.path);
      if (existing && (infosRef.current.get(f.path)?.path === v.path)) continue;
      getVideoInfo(v.path)
        .then((info) => {
          if (cancelled) return;
          const stored = infosRef.current.get(f.path);
          if (stored && stored.path === v.path) return;
          const nextInfos = new Map(infosRef.current);
          nextInfos.set(f.path, { ...info, path: v.path });
          infosRef.current = nextInfos;
          forceUpdate();
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [currentVideos, forceUpdate]);

  // Probe free-mode assignments by video path (the same file may be placed in
  // more than one window, so info is not keyed by the window slot).
  useEffect(() => {
    let cancelled = false;
    const paths = new Set<string>();
    for (const video of freeWindows) {
      if (video) paths.add(video.path);
    }
    for (const path of paths) {
      if (freeInfoByPathRef.current.get(path)?.path === path) continue;
      getVideoInfo(path)
        .then((info) => {
          if (cancelled) return;
          setFreeInfoByPath((previous) => {
            const next = new Map(previous);
            next.set(path, { ...info, path });
            return next;
          });
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [freeWindows]);

  const assignFreeWindow = useCallback(
    (index: number, video: VideoEntry): boolean => {
      if (index < 0 || index >= 4 || !video || video.missing) return false;
      const next = freeWindowsRef.current.slice();
      next[index] = video;
      freeWindowsRef.current = next;
      setFreeWindows(next);
      return true;
    },
    [],
  );

  const clearFreeWindow = useCallback((index: number): boolean => {
    const current = freeWindowsRef.current;
    if (index < 0 || index >= 4 || current[index] === null) return false;
    const next = current.slice();
    next[index] = null;
    freeWindowsRef.current = next;
    setFreeWindows(next);
    return true;
  }, []);

  const clearFreeWindows = useCallback(() => {
    const next: (VideoEntry | null)[] = [null, null, null, null];
    freeWindowsRef.current = next;
    setFreeWindows(next);
  }, []);

  const reportFreeTranscodeState = useCallback(
    (slotKey: string, state: TranscodeState) => {
      const index = Number(slotKey.slice('free:'.length));
      const video = freeWindowsRef.current[index];
      if (!video) return;
      if (freeTranscodeStatesRef.current.get(video.path) === state) return;
      freeTranscodeStatesRef.current.set(video.path, state);
      forceUpdate();
    },
    [forceUpdate],
  );

  const addFolder = useCallback(
    async (path: string) => {
      if (wipeRef.current) {
        void showAlert(t('wipe.locked.add'));
        return;
      }
      if (blindRef.current) {
        void showAlert(t('blind.locked.add'));
        return;
      }
      const trimmed = path.trim();
      if (!trimmed) return;
      if (foldersRef.current.length >= 4) {
        void showAlert(t('limit.folders'));
        return;
      }
      if (foldersRef.current.some((f) => f.path === trimmed)) return;
      let videos: VideoEntry[] = [];
      try {
        const result = await listVideos(trimmed, recursiveRef.current);
        videos = result.videos;
        if (result.truncated) setTruncated(true);
      } catch {
        videos = [];
      }
      foldersRef.current = [
        ...foldersRef.current,
        { path: trimmed, name: getPathName(trimmed) },
      ];
      const next = new Map(videosRef.current);
      next.set(trimmed, videos);
      videosRef.current = next;
      const nextIdx = new Map(indicesRef.current);
      nextIdx.set(trimmed, 0);
      indicesRef.current = nextIdx;
      forceUpdate();
    },
    [forceUpdate],
  );

  const removeFolder = useCallback(
    (path: string) => {
      if (wipeRef.current) {
        void showAlert(t('wipe.locked.remove'));
        return false;
      }
      if (blindRef.current) {
        void showAlert(t('blind.locked.remove'));
        return false;
      }
      foldersRef.current = foldersRef.current.filter((f) => f.path !== path);
      const next = new Map(videosRef.current);
      next.delete(path);
      videosRef.current = next;
      const nextIdx = new Map(indicesRef.current);
      nextIdx.delete(path);
      indicesRef.current = nextIdx;
      const nextInfos = new Map(infosRef.current);
      nextInfos.delete(path);
      infosRef.current = nextInfos;
      if (foldersRef.current.length < 2) {
        setIntersectionModeState(false);
      }
      evictVideoThumbnailCacheForFolders(
        foldersRef.current.map((f) => f.path),
      );
      forceUpdate();
      return true;
    },
    [forceUpdate],
  );

  const moveFolder = useCallback(
    (from: number, to: number): boolean => {
      if (blindRef.current || annotation) return false;
      const folders = foldersRef.current;
      if (
        from === to ||
        from < 0 ||
        to < 0 ||
        from >= folders.length ||
        to >= folders.length
      ) {
        return false;
      }
      const next = folders.slice();
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      foldersRef.current = next;
      forceUpdate();
      return true;
    },
    [annotation, forceUpdate],
  );

  const clearFolders = useCallback(() => {
    if (wipeRef.current) {
      void showAlert(t('wipe.locked.clear'));
      return false;
    }
    if (blindRef.current) {
      void showAlert(t('blind.locked.clear'));
      return false;
    }
    foldersRef.current = [];
    videosRef.current = new Map();
    indicesRef.current = new Map();
    infosRef.current = new Map();
    setIntersectionModeState(false);
    setSearchQuery('');
    setTruncated(false);
    recursiveRef.current = false;
    setRecursiveModeState(false);
    clearFreeWindows();
    if (freeRef.current) {
      freeRef.current = false;
      setFreeState(false);
    }
    evictVideoThumbnailCacheForFolders([]);
    forceUpdate();
    return true;
  }, [clearFreeWindows, forceUpdate]);

  const setCurrentVideoIndex = useCallback(
    (folderPath: string, idx: number) => {
      if (blindRef.current) {
        blindIndexRef.current = idx;
        applyBlindIndex();
        forceUpdate();
        return;
      }
      const l = filteredVideosRef.current.get(folderPath) ?? [];
      const clamped = l.length === 0 ? 0 : Math.max(0, Math.min(idx, l.length - 1));
      const next = new Map(indicesRef.current);
      next.set(folderPath, clamped);
      indicesRef.current = next;
      forceUpdate();
    },
    [applyBlindIndex, forceUpdate],
  );

  const nextVideo = useCallback((): boolean => {
    if (blindRef.current) {
      const total = blindRef.current.order.length;
      if (blindIndexRef.current >= total - 1) return false;
      blindIndexRef.current += 1;
      applyBlindIndex();
      forceUpdate();
      return true;
    }
    let changed = false;
    const next = new Map(indicesRef.current);
    for (const f of foldersRef.current) {
      const l = filteredVideosRef.current.get(f.path) ?? [];
      if (l.length === 0) continue;
      const cur = next.get(f.path) ?? 0;
      const target = Math.min(cur + 1, l.length - 1);
      if (target !== cur) {
        next.set(f.path, target);
        changed = true;
      }
    }
    if (!changed) return false;
    indicesRef.current = next;
    forceUpdate();
    return true;
  }, [applyBlindIndex, forceUpdate]);

  const prevVideo = useCallback(() => {
    if (blindRef.current) {
      if (blindIndexRef.current <= 0) return;
      blindIndexRef.current -= 1;
      applyBlindIndex();
      forceUpdate();
      return;
    }
    let changed = false;
    const next = new Map(indicesRef.current);
    for (const f of foldersRef.current) {
      const l = filteredVideosRef.current.get(f.path) ?? [];
      if (l.length === 0) continue;
      const cur = next.get(f.path) ?? 0;
      const target = Math.max(cur - 1, 0);
      if (target !== cur) {
        next.set(f.path, target);
        changed = true;
      }
    }
    if (!changed) return;
    indicesRef.current = next;
    forceUpdate();
  }, [applyBlindIndex, forceUpdate]);

  const alignByIndex = useCallback(
    (idx: number) => {
      if (blindRef.current) {
        blindIndexRef.current = Math.max(
          0,
          Math.min(idx, blindRef.current.order.length - 1),
        );
        applyBlindIndex();
        forceUpdate();
        return;
      }
      const next = new Map(indicesRef.current);
      for (const f of foldersRef.current) {
        const l = filteredVideosRef.current.get(f.path) ?? [];
        if (l.length === 0) {
          next.set(f.path, 0);
        } else {
          next.set(f.path, Math.max(0, Math.min(idx, l.length - 1)));
        }
      }
      indicesRef.current = next;
      forceUpdate();
    },
    [applyBlindIndex, forceUpdate],
  );

  // Align every window to the entry whose pairing key matches `key`
  // (file name in flat mode, folder-relative path in recursive mode).
  const alignByName = useCallback(
    (folderPath: string, key: string, anchorTop = 0) => {
      const list = filteredVideosRef.current.get(folderPath);
      if (!list || !key) return;
      const blind = blindRef.current;
      const recursive = blind ? blind.recursive : recursiveRef.current;
      const keyOf = (v: VideoEntry) => pairKeyOf(v, recursive);
      if (blind) {
        const idx = list.findIndex((v) => keyOf(v) === key);
        if (idx >= 0) {
          blindIndexRef.current = idx;
          applyBlindIndex();
          forceUpdate();
        }
        return;
      }
      const srcIdx = list.findIndex((v) => keyOf(v) === key);
      if (srcIdx < 0) return;
      const next = new Map(indicesRef.current);
      for (const f of foldersRef.current) {
        const l = filteredVideosRef.current.get(f.path) ?? [];
        if (l.length === 0) {
          next.set(f.path, 0);
          continue;
        }
        const found = l.findIndex((v) => keyOf(v) === key);
        const targetIdx = found >= 0 ? found : Math.min(srcIdx, l.length - 1);
        next.set(f.path, Math.max(0, Math.min(targetIdx, l.length - 1)));
      }
      indicesRef.current = next;
      alignSourcePathRef.current = folderPath;
      alignOffsetRef.current = anchorTop;
      setAlignNonce((n) => n + 1);
      forceUpdate();
    },
    [applyBlindIndex, forceUpdate],
  );

  const setIntersectionMode = useCallback((b: boolean) => {
    if (blindRef.current) return;
    if (b && foldersRef.current.length < 2) return;
    setIntersectionModeState(b);
  }, []);

  // Toggle subfolder-inclusive listing. Re-lists every selected folder with
  // the new flag so all columns share the same pairing key basis; no-op while
  // a blind session is running.
  const setRecursiveMode = useCallback(
    async (b: boolean) => {
      if (blindRef.current) {
        void showAlert(t('blind.locked.recursive'));
        return;
      }
      if (b === recursiveRef.current) return;
      const folders = foldersRef.current;
      const results = await Promise.all(
        folders.map((f) =>
          listVideos(f.path, b)
            .then((r) => ({ videos: r.videos, truncated: !!r.truncated }))
            .catch(() => ({ videos: [] as VideoEntry[], truncated: false })),
        ),
      );
      const nextVideos = new Map<string, VideoEntry[]>();
      folders.forEach((f, i) => nextVideos.set(f.path, results[i].videos));
      setTruncated(results.some((r) => r.truncated));
      videosRef.current = nextVideos;
      recursiveRef.current = b;
      setRecursiveModeState(b);
      const nextIdx = new Map<string, number>();
      for (const f of folders) nextIdx.set(f.path, 0);
      indicesRef.current = nextIdx;
      forceUpdate();
    },
    [forceUpdate],
  );

  // Jump the video list to the given video file (used when clicking a video
  // in the folder tree). Only acts if the video's parent folder has already
  // been added to the compare list. Returns true if a jump happened.
  const selectVideoByPath = useCallback(
    (videoPath: string): boolean => {
      if (blindRef.current) return false;
      const target = normalizePath(videoPath);
      if (recursiveRef.current) {
        // The clicked video may live in a nested subfolder of a selected
        // folder; locate the folder that contains it and align every window
        // to the same (shared) key position.
        for (const f of foldersRef.current) {
          const prefix = normalizePath(f.path).replace(/\/+$/, '') + '/';
          if (!target.startsWith(prefix)) continue;
          const list = filteredVideosRef.current.get(f.path) ?? [];
          const idx = list.findIndex((v) => v.path === videoPath);
          if (idx < 0) continue;
          const next = new Map(indicesRef.current);
          for (const g of foldersRef.current) {
            const gl = filteredVideosRef.current.get(g.path) ?? [];
            next.set(g.path, gl.length === 0 ? 0 : Math.min(idx, gl.length - 1));
          }
          indicesRef.current = next;
          forceUpdate();
          return true;
        }
        return false;
      }
      const parent = normalizePath(getParentPath(videoPath));
      const folder = foldersRef.current.find(
        (f) => normalizePath(f.path) === parent,
      );
      if (!folder) return false;
      const list = filteredVideosRef.current.get(folder.path) ?? [];
      const idx = list.findIndex((v) => v.path === videoPath);
      if (idx < 0) return false;
      const next = new Map(indicesRef.current);
      next.set(folder.path, idx);
      indicesRef.current = next;
      forceUpdate();
      return true;
    },
    [forceUpdate],
  );

  const enterBlind = useCallback(
    (result: BlindSetupResult) => {
      const aliasByNorm = new Map(
        Object.entries(result.aliases).map(([k, v]) => [normalizePath(k), v]),
      );
      const aliases: Record<string, string> = {};
      for (const f of foldersRef.current) {
        aliases[f.path] =
          aliasByNorm.get(normalizePath(f.path)) ?? result.aliases[f.path] ?? '';
      }
      blindRef.current = {
        aliases,
        order: result.common_files,
        displayOrders: result.display_orders,
        outputPath: result.output_path,
        winLists: result.win_lists,
        recursive: recursiveRef.current,
      };
      prevModeRef.current = { intersectionMode, searchQuery };
      setIntersectionModeState(false);
      setSearchQuery('');
      blindIndexRef.current = 0;
      applyBlindIndex();
      forceUpdate();
    },
    [applyBlindIndex, forceUpdate, intersectionMode, searchQuery],
  );

  const exitBlind = useCallback(() => {
    if (!blindRef.current) return;
    blindRef.current = null;
    const prev = prevModeRef.current;
    if (prev) {
      setIntersectionModeState(prev.intersectionMode);
      setSearchQuery(prev.searchQuery);
    }
    prevModeRef.current = null;
    blindIndexRef.current = 0;
    const next = new Map<string, number>();
    for (const f of foldersRef.current) next.set(f.path, 0);
    indicesRef.current = next;
    forceUpdate();
  }, [forceUpdate]);

  const vote = useCallback(
    async (name: string, alias: string | null) => {
      const blind = blindRef.current;
      if (!blind) return;
      try {
        const data = await voteBlindEval(blind.outputPath, name, alias);
        blind.winLists = winListsFromData(data, blind.aliases);
        forceUpdate();
      } catch (e) {
        void showAlert(e instanceof Error ? e.message : t('blind.voteFailed'));
      }
    },
    [forceUpdate],
  );

  const blindSetIndex = useCallback(
    (index: number) => {
      const total = blindRef.current?.order.length ?? 0;
      if (total === 0) return;
      blindIndexRef.current = Math.max(0, Math.min(index, total - 1));
      applyBlindIndex();
      forceUpdate();
    },
    [applyBlindIndex, forceUpdate],
  );

  const blindRuntime = blindRef.current;
  let blind: BlindEvalApi | null = null;
  if (blindRuntime) {
    const votes = new Map<string, string>();
    for (const [alias, names] of Object.entries(blindRuntime.winLists)) {
      for (const n of names) votes.set(n, alias);
    }
    blind = {
      aliases: blindRuntime.aliases,
      order: blindRuntime.order,
      recursive: blindRuntime.recursive,
      displayOrders: blindRuntime.displayOrders,
      outputPath: blindRuntime.outputPath,
      index: blindIndexRef.current,
      total: blindRuntime.order.length,
      votes,
      votedCount: blindRuntime.order.filter((n) => votes.has(n)).length,
      setIndex: blindSetIndex,
      vote,
    };
  }

  // Ready when every displayed video is playable as-is, or has finished
  // transcoding. Missing metadata counts as not-ready so we never start against
  // a video we have not probed yet.
  const allVideosReady = (() => {
    for (const f of selectedFolders) {
      if (!currentVideos.get(f.path)) continue;
      const info = videoInfos.get(f.path);
      if (!info) return false;
      if (info.browser_playable === false) {
        if (transcodeStatesRef.current.get(f.path) !== 'done') return false;
      }
    }
    return true;
  })();

  const freeWindowCount = (() => {
    for (let i = freeWindows.length - 1; i >= 0; i--) {
      if (freeWindows[i]) return i + 1;
    }
    return 0;
  })();

  const freeSelectedFolders = useMemo(
    () =>
      freeWindows.slice(0, freeWindowCount).map((video, index) => ({
        path: freeSlotKey(index),
        name: video?.name ?? t('free.emptyWindow'),
      })),
    [freeWindows, freeWindowCount],
  );
  const freeFilteredVideos = useMemo(() => {
    const map = new Map<string, VideoEntry[]>();
    for (let index = 0; index < freeWindowCount; index++) {
      const video = freeWindows[index];
      map.set(freeSlotKey(index), video ? [video] : []);
    }
    return map;
  }, [freeWindows, freeWindowCount]);
  const freeCurrentVideos = useMemo(() => {
    const map = new Map<string, VideoEntry | null>();
    for (let index = 0; index < freeWindowCount; index++) {
      map.set(freeSlotKey(index), freeWindows[index]);
    }
    return map;
  }, [freeWindows, freeWindowCount]);
  const freeCurrentIndices = useMemo(() => {
    const map = new Map<string, number>();
    for (let index = 0; index < freeWindowCount; index++) {
      map.set(freeSlotKey(index), 0);
    }
    return map;
  }, [freeWindowCount]);
  const freeStageVideoInfos = useMemo(() => {
    const map = new Map<string, VideoInfo>();
    for (let index = 0; index < freeWindowCount; index++) {
      const video = freeWindows[index];
      if (!video) continue;
      const info = freeInfoByPath.get(video.path);
      if (info) map.set(freeSlotKey(index), info);
    }
    return map;
  }, [freeWindows, freeWindowCount, freeInfoByPath]);

  const freeAllVideosReady = (() => {
    if (freeWindowCount === 0) return false;
    for (let index = 0; index < freeWindowCount; index++) {
      const video = freeWindows[index];
      if (!video) continue;
      const info = freeInfoByPath.get(video.path);
      if (!info) return false;
      if (info.browser_playable === false) {
        const state = freeTranscodeStatesRef.current.get(video.path);
        if (state !== 'done' && state !== 'not_needed') return false;
      }
    }
    return true;
  })();

  const freeNextVideo = useCallback(() => false, []);
  const freePrevVideo = useCallback(() => {}, []);

  const freeStage = useMemo<VideoStageApi>(
    () => ({
      selectedFolders: freeSelectedFolders,
      filteredVideos: freeFilteredVideos,
      currentVideos: freeCurrentVideos,
      currentVideoIndices: freeCurrentIndices,
      videoInfos: freeStageVideoInfos,
      nextVideo: freeNextVideo,
      prevVideo: freePrevVideo,
      blind: null,
      wipe: false,
      allVideosReady: freeAllVideosReady,
      reportTranscodeState: reportFreeTranscodeState,
    }),
    [
      freeSelectedFolders,
      freeFilteredVideos,
      freeCurrentVideos,
      freeCurrentIndices,
      freeStageVideoInfos,
      freeAllVideosReady,
      reportFreeTranscodeState,
      freeNextVideo,
      freePrevVideo,
    ],
  );

  return {
    selectedFolders,
    addFolder,
    removeFolder,
    moveFolder,
    clearFolders,
    videosPerFolder,
    filteredVideos,
    currentVideoIndices,
    setCurrentVideoIndex,
    nextVideo,
    prevVideo,
    alignByName,
    alignByIndex,
    alignNonce,
    alignSourcePath: alignSourcePathRef.current,
    alignOffset: alignOffsetRef.current,
    selectVideoByPath,
    currentVideos,
    videoInfos,
    allVideosReady,
    reportTranscodeState,
    searchQuery,
    setSearchQuery,
    intersectionMode,
    setIntersectionMode,
    recursiveMode,
    setRecursiveMode,
    truncated,
    blind,
    enterBlind,
    exitBlind,
    annotation,
    enterAnnotation,
    exitAnnotation,
    wipe,
    setWipe,
    free,
    setFree,
    freeWindows,
    assignFreeWindow,
    clearFreeWindow,
    clearFreeWindows,
    freeStage,
  };
}
