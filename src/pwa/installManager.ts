import {
  computeInstallStatus,
  type PwaInstallStatus,
} from './installState.ts';

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export type PromptInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

type InstallStatusListener = (status: PwaInstallStatus) => void;

interface PwaBootWindow extends Window {
  __pwaDeferredPrompt?: BeforeInstallPromptEvent | null;
  __pwaAppInstalled?: boolean;
}

function readStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;
  if (typeof window.matchMedia === 'function') {
    if (
      window.matchMedia('(display-mode: standalone)').matches ||
      window.matchMedia('(display-mode: fullscreen)').matches
    ) {
      return true;
    }
  }
  return false;
}

export class PwaInstallManager {
  private initialized = false;
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private installedEventFired = false;
  private currentStatus: PwaInstallStatus = 'desktop-manual';
  private readonly listeners = new Set<InstallStatusListener>();

  public init(): void {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    const bootWin = window as PwaBootWindow;
    if (bootWin.__pwaAppInstalled) {
      this.installedEventFired = true;
      this.deferredPrompt = null;
    } else if (bootWin.__pwaDeferredPrompt) {
      this.deferredPrompt = bootWin.__pwaDeferredPrompt;
    }

    this.recomputeStatus(false);

    window.addEventListener('beforeinstallprompt', (event: Event) => {
      event.preventDefault();
      this.deferredPrompt = event as BeforeInstallPromptEvent;
      bootWin.__pwaDeferredPrompt = this.deferredPrompt;
      this.recomputeStatus(true);
    });

    window.addEventListener('appinstalled', () => {
      this.installedEventFired = true;
      this.deferredPrompt = null;
      bootWin.__pwaDeferredPrompt = null;
      bootWin.__pwaAppInstalled = true;
      this.recomputeStatus(true);
    });

    if (typeof window.matchMedia === 'function') {
      const handleModeChange = (): void => {
        this.recomputeStatus(true);
      };
      for (const query of [
        '(display-mode: standalone)',
        '(display-mode: fullscreen)',
      ]) {
        const mql = window.matchMedia(query);
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', handleModeChange);
        }
      }
    }
  }

  public getStatus(): PwaInstallStatus {
    if (!this.initialized && typeof window !== 'undefined') {
      this.init();
    }
    return this.currentStatus;
  }

  public subscribe(listener: InstallStatusListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public async promptInstall(): Promise<PromptInstallOutcome> {
    const bootWin =
      typeof window !== 'undefined' ? (window as PwaBootWindow) : null;
    const promptEvent = this.deferredPrompt ?? bootWin?.__pwaDeferredPrompt ?? null;
    if (!promptEvent) {
      this.recomputeStatus(true);
      return 'unavailable';
    }

    try {
      await promptEvent.prompt();
      // Consume one-shot deferred prompt once Chrome actually displays it
      this.deferredPrompt = null;
      if (bootWin) bootWin.__pwaDeferredPrompt = null;
      const choice = await promptEvent.userChoice;
      if (choice.outcome === 'accepted') {
        this.installedEventFired = true;
        if (bootWin) bootWin.__pwaAppInstalled = true;
        this.recomputeStatus(true);
        return 'accepted';
      }
      this.recomputeStatus(true);
      return 'dismissed';
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name !== 'NotAllowedError') {
        this.deferredPrompt = null;
        if (bootWin) bootWin.__pwaDeferredPrompt = null;
      }
      this.recomputeStatus(true);
      return 'unavailable';
    }
  }

  private recomputeStatus(notify: boolean): void {
    const userAgent =
      typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const maxTouchPoints =
      typeof navigator !== 'undefined' ? navigator.maxTouchPoints || 0 : 0;

    const next = computeInstallStatus({
      isStandalone: readStandaloneMode(),
      installedEventFired: this.installedEventFired,
      hasDeferredPrompt: this.deferredPrompt !== null,
      userAgent,
      maxTouchPoints,
    });

    const changed = next !== this.currentStatus;
    this.currentStatus = next;

    if (typeof document !== 'undefined') {
      document.documentElement.dataset.pwaState = next;
    }

    if (notify && changed) {
      for (const listener of this.listeners) {
        listener(next);
      }
    }
  }
}

export const pwaInstallManager = new PwaInstallManager();
