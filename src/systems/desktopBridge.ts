/**
 * Safe typed bridge to the Electron desktop shell (window.undergroundDesktop).
 * In web / PWA browsers the bridge is absent and every helper safely falls back
 * so web functionality remains 100% unchanged.
 */

export interface DesktopBridgeApi {
  readonly platform: string;
  quit(): void;
  toggleFullscreen(): Promise<boolean>;
  isFullscreen(): Promise<boolean>;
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
