import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getUpdateBannerMessage,
  PwaUpdateController,
  UPDATE_RELOAD_DELAY_MS,
  type PwaUpdateStatus,
} from '../src/pwa/updateState.ts';

describe('PwaUpdateController state machine', () => {
  it('ignores initial service worker activation when no prior controller existed', () => {
    const statuses: PwaUpdateStatus[] = [];
    let reloadCount = 0;

    const ctrl = new PwaUpdateController({
      hadInitialController: false,
      isInActiveGameplay: () => false,
      scheduleTimeout: (fn) => {
        fn();
        return 1;
      },
      reload: () => {
        reloadCount++;
      },
      onStatusChange: (s) => statuses.push(s),
    });

    ctrl.onUpdateFound();
    assert.equal(ctrl.getStatus(), 'idle');

    ctrl.onControllerChange();
    assert.equal(ctrl.getStatus(), 'idle');
    assert.equal(reloadCount, 0);
    assert.deepEqual(statuses, []);
  });

  it('shows downloading -> updating notice and reloads after delay when in menu', () => {
    const statuses: PwaUpdateStatus[] = [];
    let scheduledDelay: number | null = null;
    let scheduledFn: (() => void) | null = null;
    let reloadCount = 0;

    const ctrl = new PwaUpdateController({
      hadInitialController: true,
      isInActiveGameplay: () => false,
      scheduleTimeout: (fn, ms) => {
        scheduledDelay = ms;
        scheduledFn = fn;
        return 1;
      },
      reload: () => {
        reloadCount++;
      },
      onStatusChange: (s) => statuses.push(s),
    });

    ctrl.onUpdateFound();
    assert.equal(ctrl.getStatus(), 'downloading');
    assert.equal(getUpdateBannerMessage('downloading'), 'DESCARGANDO ACTUALIZACION...');

    ctrl.onControllerChange();
    assert.equal(ctrl.getStatus(), 'updating');
    assert.equal(getUpdateBannerMessage('updating'), 'NUEVA VERSION -- ACTUALIZANDO...');
    assert.equal(scheduledDelay, UPDATE_RELOAD_DELAY_MS);
    assert.equal(reloadCount, 0, 'reload waits for visible notice delay');

    scheduledFn!();
    assert.equal(reloadCount, 1);

    // Duplicate controllerchange must never double-reload
    ctrl.onControllerChange();
    assert.equal(reloadCount, 1);
    assert.deepEqual(statuses, ['downloading', 'updating']);
  });

  it('defers reload during active gameplay and shows updating banner upon exiting to menu', () => {
    let inGameplay = true;
    let reloadCount = 0;
    let scheduledFn: (() => void) | null = null;
    const statuses: PwaUpdateStatus[] = [];

    const ctrl = new PwaUpdateController({
      hadInitialController: true,
      isInActiveGameplay: () => inGameplay,
      scheduleTimeout: (fn) => {
        scheduledFn = fn;
        return 1;
      },
      reload: () => {
        reloadCount++;
      },
      onStatusChange: (s) => statuses.push(s),
    });

    ctrl.onUpdateFound();
    assert.equal(ctrl.getStatus(), 'downloading');

    ctrl.onControllerChange();
    assert.equal(ctrl.getStatus(), 'ready-after-run');
    assert.equal(getUpdateBannerMessage('ready-after-run'), null);
    assert.equal(reloadCount, 0);

    // Returning to foreground while STILL in gameplay must not interrupt the run
    ctrl.onVisible();
    assert.equal(ctrl.getStatus(), 'ready-after-run');
    assert.equal(reloadCount, 0);

    // Exiting gameplay to TitleScene triggers visible updating notice + delayed reload
    inGameplay = false;
    ctrl.onSceneChanged();
    assert.equal(ctrl.getStatus(), 'updating');
    assert.equal(reloadCount, 0);

    scheduledFn!();
    assert.equal(reloadCount, 1);
    assert.deepEqual(statuses, ['downloading', 'ready-after-run', 'updating']);
  });

  it('recovers back to idle if installing worker becomes redundant without activating', () => {
    const statuses: PwaUpdateStatus[] = [];

    const ctrl = new PwaUpdateController({
      hadInitialController: true,
      isInActiveGameplay: () => false,
      scheduleTimeout: () => 1,
      reload: () => {},
      onStatusChange: (s) => statuses.push(s),
    });

    ctrl.onUpdateFound();
    assert.equal(ctrl.getStatus(), 'downloading');

    ctrl.onInstallFailed();
    assert.equal(ctrl.getStatus(), 'idle');
    assert.deepEqual(statuses, ['downloading', 'idle']);
  });

  it('returns ASCII-only messages compatible with PixelFont', () => {
    for (const status of ['downloading', 'updating'] as const) {
      const msg = getUpdateBannerMessage(status);
      assert.ok(msg && msg.length > 0);
      assert.match(msg, /^[\x20-\x7E]+$/);
    }
    assert.equal(getUpdateBannerMessage('idle'), null);
    assert.equal(getUpdateBannerMessage('ready-after-run'), null);
  });
});
