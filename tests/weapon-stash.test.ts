import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createWeaponInventory,
  depleteActiveWeapon,
  pickUpWeapon,
} from '../src/systems/weaponStash.ts';

const PISTOL = { id: 'PISTOL' as const, ammo: null };

describe('weapon stash', () => {
  it('stashes the previous non-pistol weapon when picking a different one', () => {
    let inv = createWeaponInventory({ id: 'SHOTGUN', ammo: 12 });
    inv = pickUpWeapon(inv, 'ROCKET', 15);
    assert.deepEqual(inv.active, { id: 'ROCKET', ammo: 15 });
    assert.deepEqual(inv.stash, [{ id: 'SHOTGUN', ammo: 12 }]);
  });

  it('does not stash the pistol', () => {
    let inv = createWeaponInventory(PISTOL);
    inv = pickUpWeapon(inv, 'SHOTGUN', 20);
    assert.deepEqual(inv.active, { id: 'SHOTGUN', ammo: 20 });
    assert.deepEqual(inv.stash, []);
  });

  it('reverts to the stashed weapon with its saved ammo when the active one runs out', () => {
    let inv = createWeaponInventory({ id: 'SHOTGUN', ammo: 12 });
    inv = pickUpWeapon(inv, 'ROCKET', 15);
    inv = depleteActiveWeapon(inv, PISTOL);
    assert.deepEqual(inv.active, { id: 'SHOTGUN', ammo: 12 });
    assert.deepEqual(inv.stash, []);
  });

  it('handles a chain of 3 weapons in LIFO order', () => {
    let inv = createWeaponInventory({ id: 'SHOTGUN', ammo: 12 });
    inv = pickUpWeapon(inv, 'ROCKET', 9);
    inv = pickUpWeapon(inv, 'LASER', 40);
    assert.deepEqual(inv.active, { id: 'LASER', ammo: 40 });
    assert.deepEqual(inv.stash, [
      { id: 'SHOTGUN', ammo: 12 },
      { id: 'ROCKET', ammo: 9 },
    ]);
    inv = depleteActiveWeapon(inv, PISTOL);
    assert.deepEqual(inv.active, { id: 'ROCKET', ammo: 9 });
    inv = depleteActiveWeapon(inv, PISTOL);
    assert.deepEqual(inv.active, { id: 'SHOTGUN', ammo: 12 });
    inv = depleteActiveWeapon(inv, PISTOL);
    assert.deepEqual(inv.active, PISTOL);
  });

  it('refills ammo like before when picking the same type as the active one', () => {
    let inv = createWeaponInventory({ id: 'SHOTGUN', ammo: 4 });
    inv = pickUpWeapon(inv, 'ROCKET', 9);
    inv = pickUpWeapon(inv, 'ROCKET', 15);
    assert.deepEqual(inv.active, { id: 'ROCKET', ammo: 15 });
    assert.deepEqual(inv.stash, [{ id: 'SHOTGUN', ammo: 4 }]);
  });

  it('merges a pickup of a stashed type into the active slot without duplicates', () => {
    let inv = createWeaponInventory({ id: 'SHOTGUN', ammo: 12 });
    inv = pickUpWeapon(inv, 'ROCKET', 9);
    inv = pickUpWeapon(inv, 'SHOTGUN', 20);
    assert.deepEqual(inv.active, { id: 'SHOTGUN', ammo: 32 });
    assert.deepEqual(inv.stash, [{ id: 'ROCKET', ammo: 9 }]);
    inv = depleteActiveWeapon(inv, PISTOL);
    assert.deepEqual(inv.active, { id: 'ROCKET', ammo: 9 });
  });

  it('falls back to the pistol when the stash is empty', () => {
    let inv = createWeaponInventory({ id: 'LASER', ammo: 1 });
    inv = depleteActiveWeapon(inv, PISTOL);
    assert.deepEqual(inv.active, PISTOL);
    assert.deepEqual(inv.stash, []);
  });
});
