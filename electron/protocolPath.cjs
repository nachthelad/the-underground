'use strict';

const path = require('node:path');

/**
 * Safely resolves an `app://the-underground/...` URL to a file path strictly
 * inside `distDir`. Returns `null` if the URL escapes `distDir` or is malformed.
 */
function resolveAppAssetPath(distDir, requestUrl) {
  let parsed;
  try {
    parsed = new URL(requestUrl);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'app:') {
    return null;
  }

  const rawAfterScheme = String(requestUrl).replace(/^app:\/\/[^/?#]*/i, '');
  const rawPathOnly = rawAfterScheme.split(/[?#]/)[0];
  let decodedRawPath;
  try {
    decodedRawPath = decodeURIComponent(rawPathOnly);
  } catch {
    return null;
  }

  if (
    decodedRawPath.includes('\0') ||
    decodedRawPath
      .replace(/\\/g, '/')
      .split('/')
      .some((segment) => segment === '..')
  ) {
    return null;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(parsed.pathname || '/');
  } catch {
    return null;
  }

  if (pathname.includes('\0')) {
    return null;
  }

  const normalized = pathname.replace(/\\/g, '/');
  const relative = normalized.replace(/^\/+/, '') || 'index.html';
  const root = path.resolve(distDir);
  const candidate = path.resolve(root, relative);

  if (candidate !== root && !candidate.startsWith(root + path.sep)) {
    return null;
  }

  return candidate;
}

module.exports = {
  resolveAppAssetPath,
};
