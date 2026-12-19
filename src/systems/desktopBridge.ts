/**
 * Safe typed bridge to the Electron desktop shell (window.undergroundDesktop).
 * In web / PWA browsers the bridge is absent and every helper safely falls back
 * so web functionality remains 100% unchanged.
 */

export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'error';

export interface DesktopUpdateInfo {
  readonly status: Exclude<DesktopUpdateStatus, 'idle' | 'checking'>;
  readonly currentVersion: string;
  readonly latestVersion: string | null;
  readonly downloadUrl: string | null;
  readonly releaseUrl: string;
}

export interface DesktopBridgeApi {
  readonly platform: string;
  quit(): void;
  toggleFullscreen(): Promise<boolean>;
  isFullscreen(): Promise<boolean>;
  getVersion?(): Promise<string>;
  checkUpdate?(): Promise<DesktopUpdateInfo>;
  openUpdate?(targetUrl?: string | null): Promise<boolean>;
  onFullscreenChanged?(listener: (fullscreen: boolean) => void): () => void;
}

interface DesktopWindow extends Window {
  undergroundDesktop?: DesktopBridgeApi;
}

export function getDesktopBridge(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): DesktopBridgeApi | null {
  if (!win || typeof win !== 'object') return null;
  const candidate = (win as DesktopWindow).undergroundDesktop;
  if (
    !candidate ||
    typeof candidate.quit !== 'function' ||
    typeof candidate.toggleFullscreen !== 'function' ||
    typeof candidate.isFullscreen !== 'function'
  ) {
    return null;
  }
  return candidate;
}

export function isDesktopApp(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): boolean {
  return getDesktopBridge(win) !== null;
}

export function quitDesktopApp(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): boolean {
  const bridge = getDesktopBridge(win);
  if (!bridge) return false;
  bridge.quit();
  return true;
}

export async function toggleDesktopFullscreen(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): Promise<boolean> {
  const bridge = getDesktopBridge(win);
  if (!bridge) return false;
  try {
    return await bridge.toggleFullscreen();
  } catch {
    return false;
  }
}

export async function getDesktopFullscreen(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): Promise<boolean> {
  const bridge = getDesktopBridge(win);
  if (!bridge) return false;
  try {
    return await bridge.isFullscreen();
  } catch {
    return false;
  }
}

export function subscribeDesktopFullscreen(
  listener: (fullscreen: boolean) => void,
  win: unknown = typeof window !== 'undefined' ? window : undefined
): () => void {
  const bridge = getDesktopBridge(win);
  if (!bridge?.onFullscreenChanged) {
    return () => {};
  }
  return bridge.onFullscreenChanged(listener);
}

export async function getDesktopVersion(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): Promise<string | null> {
  const bridge = getDesktopBridge(win);
  if (!bridge?.getVersion) return null;
  try {
    return await bridge.getVersion();
  } catch {
    return null;
  }
}

export async function checkDesktopUpdate(
  win: unknown = typeof window !== 'undefined' ? window : undefined
): Promise<DesktopUpdateInfo | null> {
  const bridge = getDesktopBridge(win);
  if (!bridge?.checkUpdate) return null;
  try {
    return await bridge.checkUpdate();
  } catch {
    return null;
  }
}

export async function openDesktopUpdate(
  targetUrl?: string | null,
  win: unknown = typeof window !== 'undefined' ? window : undefined
): Promise<boolean> {
  const bridge = getDesktopBridge(win);
  if (!bridge?.openUpdate) return false;
  try {
    return await bridge.openUpdate(targetUrl ?? null);
  } catch {
    return false;
  }
}
