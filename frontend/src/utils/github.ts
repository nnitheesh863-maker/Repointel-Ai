/**
 * Extracts `owner/repo` from a GitHub URL or slug so the UI can match already-connected repos cleanly.
 */
export function normalizeGitHubRepoSlug(rawValue: string): string {
  let value = rawValue.trim().split('?')[0].split('#')[0].replace(/^\/+|\/+$/g, '');
  for (const prefix of ['https://github.com/', 'http://github.com/', 'github.com/']) {
    if (value.toLowerCase().startsWith(prefix)) {
      value = value.slice(prefix.length);
      break;
    }
  }
  if (value.endsWith('.git')) {
    value = value.slice(0, -4);
  }
  const parts = value.split('/').filter(Boolean);
  return parts.length >= 2 ? `${parts[0]}/${parts[1]}`.toLowerCase() : value.toLowerCase();
}
