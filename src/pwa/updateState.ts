export type PwaUpdateStatus =
  | 'idle'
  | 'downloading'
  | 'updating'
  | 'ready-after-run';

export const UPDATE_RELOAD_DELAY_MS = 1100;
export const UPDATE_CHECK_COOLDOWN_MS = 60 * 1000;

export function getUpdateBannerMessage(
  status: PwaUpdateStatus
): string | null {
  switch (status) {
    case 'downloading':
      return 'DESCARGANDO ACTUALIZACION...';
    case 'updating':
      return 'NUEVA VERSION -- ACTUALIZANDO...';
    default:
      return null;
  }
}

export interface PwaUpdateControllerOptions {
  readonly hadInitialController: boolean;
  readonly isInActiveGameplay: () => boolean;
  readonly scheduleTimeout: (fn: () => void, ms: number) => unknown;
  readonly reload: () => void;
  readonly onStatusChange?: (status: PwaUpdateStatus) => void;
}

export class PwaUpdateController {
  private hadController: boolean;
  private status: PwaUpdateStatus = 'idle';
  private reloadScheduled = false;
  private reloadTriggered = false;
  private readonly opts: PwaUpdateControllerOptions;

  constructor(opts: PwaUpdateControllerOptions) {
    this.opts = opts;
    this.hadController = opts.hadInitialController;
  }

  public getStatus(): PwaUpdateStatus {
    return this.status;
  }

  public onUpdateFound(): void {
    if (!this.hadController) return;
    if (this.reloadScheduled || this.status === 'updating' || this.status === 'ready-after-run') {
      return;
    }
    this.setStatus('downloading');
  }

  public onInstallFailed(): void {
    if (this.status === 'downloading') {
      this.setStatus('idle');
    }
  }

  public onControllerChange(): void {
    if (!this.hadController) {
      this.hadController = true;
      return;
    }
    if (this.reloadScheduled || this.reloadTriggered) return;

    if (this.opts.isInActiveGameplay()) {
      this.setStatus('ready-after-run');
      return;
    }

    this.triggerVisibleUpdateReload();
  }

  public onSceneChanged(): void {
    if (this.status === 'ready-after-run' && !this.opts.isInActiveGameplay()) {
      this.triggerVisibleUpdateReload();
    }
  }

  public onVisible(): void {
    if (this.status === 'ready-after-run' && !this.opts.isInActiveGameplay()) {
      this.triggerVisibleUpdateReload();
    }
  }

  private triggerVisibleUpdateReload(): void {
    if (this.reloadScheduled || this.reloadTriggered) return;
    this.reloadScheduled = true;
    this.setStatus('updating');

    this.opts.scheduleTimeout(() => {
      if (this.reloadTriggered) return;
      this.reloadTriggered = true;
      this.opts.reload();
    }, UPDATE_RELOAD_DELAY_MS);
  }

  private setStatus(next: PwaUpdateStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.opts.onStatusChange?.(next);
  }
}

type PwaUpdateListener = (status: PwaUpdateStatus) => void;

export class PwaUpdateManager {
  private status: PwaUpdateStatus = 'idle';
  private readonly listeners = new Set<PwaUpdateListener>();

  public getStatus(): PwaUpdateStatus {
    return this.status;
  }

  public setStatus(next: PwaUpdateStatus): void {
    if (this.status === next) return;
    this.status = next;

    if (typeof document !== 'undefined') {
      if (next === 'idle') {
        delete document.documentElement.dataset.pwaUpdate;
      } else {
        document.documentElement.dataset.pwaUpdate = next;
      }
    }

    for (const listener of this.listeners) {
      listener(next);
    }
  }

  public subscribe(listener: PwaUpdateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const pwaUpdateManager = new PwaUpdateManager();
