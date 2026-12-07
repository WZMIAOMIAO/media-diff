export interface PathRoot {
  path: string;
}

/** Convert all backslashes to forward slashes (Windows paths included). */
export function toForwardSlashes(path: string): string {
  return path.replace(/\\/g, '/');
}

/**
 * Whether ``path`` equals ``root`` or is contained in it. Used to drop stale
 * tree roots from a previous (unrestricted) session when the server now runs
 * with a restricted access root. Comparison uses forward slashes; note it is a
 * UI-side convenience only — the server always re-validates every path.
 */
export function isWithinRoot(path: string, root: string): boolean {
  const p = toForwardSlashes(path).replace(/\/+$/, '');
  const r = toForwardSlashes(root).replace(/\/+$/, '');
  if (r === '') return true; // root is the filesystem root
  return p === r || p.startsWith(`${r}/`);
}

/** Whether ``path`` is inside at least one of ``roots``. */
export function isWithinAnyRoot(path: string, roots: string[]): boolean {
  return roots.some((root) => isWithinRoot(path, root));
}

/**
 * Return ``fullPath`` relative to ``rootPath`` without keeping the root name.
 *
 * e.g. root ``/data/dataset`` + path ``/data/dataset/cat/1.png`` ->
 * ``cat/1.png``. Returns ``null`` when the file is not inside the root.
 * Output always uses forward slashes so Windows and Linux paths look
 * consistent.
 */
export function getPathRelativeToRoot(
  fullPath: string,
  rootPath: string,
): string | null {
  const full = toForwardSlashes(fullPath);
  const root = toForwardSlashes(rootPath).replace(/\/+$/, '');
  const fullCmp = /^[a-zA-Z]:/.test(full) ? full.toLowerCase() : full;
  const rootCmp = /^[a-zA-Z]:/.test(root) ? root.toLowerCase() : root;
  if (!root) return full.replace(/^\/+/, '') || null;
  if (fullCmp === rootCmp) return null;
  const prefix = `${rootCmp}/`;
  if (!fullCmp.startsWith(prefix)) return null;
  return full.slice(root.length).replace(/^\/+/, '');
}

/**
 * Return ``fullPath`` relative to the longest matching root in ``roots``.
 * By default the root directory name is dropped; when ``includeRootName`` is
 * true it is kept as the first path segment (volume roots excepted).
 */
export function getPathRelativeToRoots(
  fullPath: string,
  roots: PathRoot[],
  includeRootName = false,
): string | null {
  let best: string | null = null;
  let bestRoot: string | null = null;
  let bestLength = -1;
  for (const root of roots) {
    const rel = getPathRelativeToRoot(fullPath, root.path);
    if (rel !== null && root.path.length > bestLength) {
      best = rel;
      bestRoot = root.path;
      bestLength = root.path.length;
    }
  }
  if (best === null || !includeRootName || bestRoot === null) return best;
  const normalizedRoot = toForwardSlashes(bestRoot).replace(/\/+$/, '');
  if (!normalizedRoot || normalizedRoot === '/' || /^[a-zA-Z]:$/.test(normalizedRoot)) {
    return best;
  }
  const rootName = getPathName(normalizedRoot);
  return best ? `${rootName}/${best}` : rootName;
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

/**
 * Return ``fullPath`` relative to the longest matching tree root, keeping the
 * root directory name as the first path segment.
 *
 * e.g. root ``/data/dataset`` + path ``/data/dataset/cat/1.png`` ->
 * ``dataset/cat/1.png``. Output always uses forward slashes so Windows and
 * Linux paths look consistent. Volume roots (``/`` or a Windows drive root)
 * have no folder name to prepend, so the path below them is returned as-is.
 */
export function getRelativePath(fullPath: string, roots: PathRoot[]): string {
  let best: string | null = null;
  for (const r of roots) {
    const root = r.path.replace(/[/\\]+$/, '') || r.path;
    const prefix = root.endsWith('/') || root.endsWith('\\') ? root : `${root}/`;
    const prefixAlt = `${root}\\`;
    const matches =
      fullPath === root ||
      fullPath.startsWith(prefix) ||
      fullPath.startsWith(prefixAlt);
    if (matches && (best === null || root.length > best.length)) {
      best = root;
    }
  }
  if (best === null) return toForwardSlashes(fullPath);

  if (best === '/' || /^[a-zA-Z]:$/.test(best)) {
    const rel = fullPath.slice(best.length).replace(/^[/\\]+/, '');
    return toForwardSlashes(rel || fullPath);
  }

  const rootName = getPathName(best);
  const suffix =
    fullPath === best ? '' : fullPath.slice(best.length).replace(/^[/\\]+/, '');
  if (!suffix) return rootName;
  return toForwardSlashes(`${rootName}/${suffix}`);
}
