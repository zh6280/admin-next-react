const protectedRootDirs = new Set(['src', 'public', 'node_modules', '.git', '.vscode']);

export function toRelativeSubdir(
  value: string | undefined,
  fallback: string,
  envName: string,
): string {
  const normalized = (value ?? '').trim().replaceAll('\\', '/');
  if (normalized === '') return fallback;

  const segments = normalized.split('/').filter((segment) => segment !== '' && segment !== '.');
  const firstSegment = segments.at(0) ?? '';
  const isAbsolute = normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized);
  const hasGlobCharacter = segments.some((segment) => /[*?[\]{}!]/.test(segment));

  if (
    isAbsolute ||
    segments.length === 0 ||
    segments.includes('..') ||
    hasGlobCharacter ||
    protectedRootDirs.has(firstSegment.toLowerCase())
  ) {
    throw new Error(
      `${envName} must be a relative subdirectory inside the app, got ${JSON.stringify(value)}.`,
    );
  }

  return segments.join('/');
}
