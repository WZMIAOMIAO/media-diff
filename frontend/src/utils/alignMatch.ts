function matchKey(key: string): string {
  const normalized = key.replace(/\\/g, '/').trim();
  const slash = normalized.lastIndexOf('/');
  const dot = normalized.lastIndexOf('.');
  const end = dot > slash ? dot : normalized.length;
  return normalized.slice(0, end).toLowerCase();
}

function keyTokens(key: string): string[] {
  return key.split(/[/\\_.\-\s]+/).filter(Boolean);
}

function isTokenPrefix(short: string[], long: string[]): boolean {
  return (
    short.length <= long.length &&
    short.every((token, index) => token === long[index])
  );
}

function tokenPrefixDistance(short: string[], long: string[]): number | null {
  if (!isTokenPrefix(short, long)) return null;
  return long.length - short.length;
}

export function findAlignMatchIndex<T>(
  items: T[],
  target: string,
  keyOf: (item: T) => string,
): number {
  if (items.length === 0 || !target) return -1;

  for (let i = 0; i < items.length; i++) {
    if (keyOf(items[i]) === target) return i;
  }

  const targetKey = matchKey(target);
  const targetTokens = keyTokens(targetKey);
  let bestIndex = -1;
  let bestPrefixDistance = Number.POSITIVE_INFINITY;
  let bestLengthDiff = Number.POSITIVE_INFINITY;

  for (let i = 0; i < items.length; i++) {
    const candidateKey = matchKey(keyOf(items[i]));
    const candidateTokens = keyTokens(candidateKey);
    const forward = tokenPrefixDistance(targetTokens, candidateTokens);
    const backward = tokenPrefixDistance(candidateTokens, targetTokens);
    if (forward === null && backward === null) continue;
    const prefixDistance = forward ?? backward ?? 0;
    const lengthDiff = Math.abs(candidateKey.length - targetKey.length);
    if (
      prefixDistance < bestPrefixDistance ||
      (prefixDistance === bestPrefixDistance && lengthDiff < bestLengthDiff)
    ) {
      bestPrefixDistance = prefixDistance;
      bestLengthDiff = lengthDiff;
      bestIndex = i;
    }
  }

  return bestIndex;
}
