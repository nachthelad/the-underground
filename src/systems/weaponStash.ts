import type { WeaponId } from '../config/weapons.ts';

export interface WeaponSlot {
  id: WeaponId;
  ammo: number | null;
}

export interface WeaponInventory {
  active: WeaponSlot;
  /** LIFO stack; the last entry is the most recently stashed weapon. Never contains PISTOL. */
  stash: WeaponSlot[];
}

export function createWeaponInventory(active: WeaponSlot): WeaponInventory {
  return { active: { ...active }, stash: [] };
}

/**
 * Pick up a weapon crate.
 * - Same type as active: the crate ammo is added to the current ammo (no cap configured).
 * - Type already stashed: it becomes active with its stashed ammo plus the crate ammo.
 * - Different type: the active non-pistol weapon (with ammo left) is stashed, the crate becomes active.
 */
export function pickUpWeapon(
  inv: WeaponInventory,
  id: WeaponId,
  pickupAmmo: number | null
): WeaponInventory {
  const stash = inv.stash.map((s) => ({ ...s }));
  const active = { ...inv.active };

  if (id === active.id) {
    const added =
      active.ammo === null || pickupAmmo === null ? null : active.ammo + pickupAmmo;
    return { active: { id, ammo: added }, stash };
  }

  const idx = stash.findIndex((s) => s.id === id);
  if (idx >= 0) {
    const [saved] = stash.splice(idx, 1);
    const merged =
      saved.ammo === null || pickupAmmo === null ? null : saved.ammo + pickupAmmo;
    if (active.id !== 'PISTOL' && active.ammo !== 0) {
      stash.push(active);
    }
    return { active: { id, ammo: merged }, stash };
  }

  if (active.id !== 'PISTOL' && active.ammo !== 0) {
    stash.push(active);
  }
  return { active: { id, ammo: pickupAmmo }, stash };
}

/** Called when the active weapon's ammo reaches 0: restore the most recent stashed weapon, else pistol. */
export function depleteActiveWeapon(
  inv: WeaponInventory,
  pistol: WeaponSlot
): WeaponInventory {
  const stash = inv.stash.map((s) => ({ ...s }));
  const restored = stash.pop();
  if (restored) {
    return { active: restored, stash };
  }
  return { active: { ...pistol }, stash };
}
