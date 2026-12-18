export const CRATE_MAX_HP = 4;

/**
 * Wooden crate hit-damage rules shared across all stages:
 * - Shotgun ('pellet') & Rocket ('rocket'): breaks in 1 shot (even on a single shotgun pellet)
 * - Laser ('laser', base damage 2): breaks in 2 shots
 * - Pistol ('bullet', base damage 1): breaks in 4 shots
 */
export function getCrateHitDamage(
  damage: number,
  behavior?: 'bullet' | 'pellet' | 'rocket' | 'laser'
): number {
  if (behavior === 'pellet' || behavior === 'rocket') {
    return Math.max(damage, CRATE_MAX_HP);
  }
  return damage;
}
