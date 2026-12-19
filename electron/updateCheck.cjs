'use strict';

const REPO_RELEASES_URL =
  'https://github.com/nachthelad/the-underground/releases/latest';
const REPO_API_LATEST_URL =
  'https://api.github.com/repos/nachthelad/the-underground/releases/latest';

function parseSemver(raw) {
  if (typeof raw !== 'string') return null;
  const match = raw.trim().match(/^v?(\d+)\.(\d+)\.(\d+)(?:[-+].*)?$/i);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareSemver(a, b) {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] !== pb[i]) {
      return pa[i] > pb[i] ? 1 : -1;
    }
  }
  return 0;
}

function normalizeVersion(raw) {
  const parsed = parseSemver(raw);
  return parsed ? `${parsed[0]}.${parsed[1]}.${parsed[2]}` : null;
}

function isAllowedReleaseUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname === 'github.com') {
      return parsed.pathname.startsWith('/nachthelad/the-underground/');
    }
    if (parsed.hostname === 'objects.githubusercontent.com') {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function parseGitHubRelease(payload, currentVersion) {
  const normalizedCurrent = normalizeVersion(currentVersion) ?? String(currentVersion || '0.0.0');
  if (!payload || typeof payload !== 'object') {
    return {
      status: 'error',
      currentVersion: normalizedCurrent,
      latestVersion: null,
      downloadUrl: null,
      releaseUrl: REPO_RELEASES_URL,
    };
  }

  const latestVersion = normalizeVersion(payload.tag_name ?? payload.name);
  if (!latestVersion) {
    return {
      status: 'error',
      currentVersion: normalizedCurrent,
      latestVersion: null,
      downloadUrl: null,
      releaseUrl: REPO_RELEASES_URL,
    };
  }

  const releaseUrl = isAllowedReleaseUrl(payload.html_url)
    ? payload.html_url
    : REPO_RELEASES_URL;

  const assets = Array.isArray(payload.assets) ? payload.assets : [];
  const exeAsset = assets.find(
    (asset) =>
      asset &&
      typeof asset.name === 'string' &&
      asset.name.toLowerCase().endsWith('.exe') &&
      isAllowedReleaseUrl(asset.browser_download_url)
  );
  const downloadUrl = exeAsset ? exeAsset.browser_download_url : releaseUrl;

  const hasUpdate = compareSemver(latestVersion, normalizedCurrent) > 0;
  return {
    status: hasUpdate ? 'available' : 'up-to-date',
    currentVersion: normalizedCurrent,
    latestVersion,
    downloadUrl: hasUpdate ? downloadUrl : null,
    releaseUrl,
  };
}

module.exports = {
  REPO_API_LATEST_URL,
  REPO_RELEASES_URL,
  compareSemver,
  isAllowedReleaseUrl,
  normalizeVersion,
  parseGitHubRelease,
  parseSemver,
};
