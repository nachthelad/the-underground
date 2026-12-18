import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  getLureColumns,
  planLeviathanAttack,
  touchesBeam,
} from '../src/entities/leviathanPattern.ts';

const left = 4320;
const width = 480;
const floor = 238;
const standing = { left: left + 96, right: left + 116, top: floor - 44, bottom: floor };

describe('Leviathan', () => {
  it('targets the current deck and leaves room to crouch under the low beam', () => {
    for (const feet of [133, 181, floor]) {
      const attack = planLeviathanAttack(1, false, feet);
      assert.ok(attack.beam);
      const lane = { x: left + 312, y: attack.mouthY, vertical: false, length: 312 };
      assert.ok(touchesBeam(lane, { ...standing, top: feet - 44, bottom: feet }));
      if (feet === floor) {
        assert.ok(!touchesBeam(lane, { ...standing, top: floor - 26 }));
      }
      assert.ok(!touchesBeam(lane, { ...standing, left: lane.x + 1, right: lane.x + 21 }));
    }
  });

  it('always leaves a clear escape from the combined low beam and curtain', () => {
    const attack = planLeviathanAttack(2, true, floor);
    const low = { x: left + 312, y: attack.mouthY, vertical: false, length: 312 };
    const crouch = (x: number) => ({ left: x - 11, right: x + 11, top: floor - 26, bottom: floor });
    for (let x = left + 12; x <= left + width - 12; x++) {
      const columns = getLureColumns(x, left, width).map((col) => ({
        x: col, y: 0, vertical: true, length: floor,
      }));
      assert.ok(columns.some(lane => touchesBeam(lane, crouch(x))));
      // Even crawling at 62 px/s leaves at least half a second to react.
      const safe = [x - 36, x + 36].filter(nx => nx >= left + 12 && nx <= left + width - 12);
      assert.ok(safe.some(nx => [low, ...columns].every(lane => !touchesBeam(lane, crouch(nx)))));
      assert.ok(attack.chargeMs > 500 + 1000 * 36 / 62);
    }
  });

  it('gives pistol openings from the floor and changes patterns in phase two', () => {
    for (const enraged of [false, true]) {
      const plan = [0, 1, 2, 3].map(turn => planLeviathanAttack(turn, enraged, 133));
      assert.equal(plan.filter(attack => Math.abs(attack.mouthY - (floor - 46)) < 18).length, 2);
      assert.equal(plan[0].orbCount, enraged ? 5 : 3);
      assert.equal(plan[2].beam, enraged);
      assert.ok(plan[2].curtain);
      assert.deepEqual(planLeviathanAttack(4, enraged, 133), plan[0]);
    }
  });
});
