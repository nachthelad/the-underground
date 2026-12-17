import assert from 'node:assert/strict';
import test from 'node:test';
import {
  GUARD_BOARD_MS, GUARD_EXIT_MS, GUARD_RETREAT_MS, JET_DROP_MS, JET_EXIT_MS,
  getBoardingTarget, getConvoyDecks, getConvoyGuardApproach, getConvoyJetApproach, getCrossingLandingX, getLandingDeck,
} from '../src/systems/convoyMotion.ts';

test('ground enemies ride into view and land before they can fire', () => {
  for (const side of ['left', 'right'] as const) {
    const outside = getConvoyGuardApproach(0, side, 222);
    assert.ok(side === 'left' ? outside.x < 0 : outside.x > 480);
    const riding = getConvoyGuardApproach(1650, side, 222);
    assert.equal(riding.x, riding.carrierX);
    assert.equal(riding.y, riding.carrierY);
    const jumping = getConvoyGuardApproach(1900, side, 222);
    assert.ok(jumping.y < riding.y);
    assert.equal(jumping.canAttack, false);
    const landed = getConvoyGuardApproach(GUARD_BOARD_MS, side, 222);
    assert.equal(landed.y, 222);
    assert.equal(landed.canAttack, true);
    assert.equal(getConvoyGuardApproach(GUARD_RETREAT_MS, side, 222).canAttack, false);
    assert.deepEqual(getConvoyGuardApproach(GUARD_EXIT_MS, side, 222), outside);
  }
});

test('the jet crosses the camera edge and flies over its target before release', () => {
  assert.ok(getConvoyJetApproach(0, 100).x > 480);
  assert.ok(getConvoyJetApproach(900, 100).x > 100);
  assert.equal(getConvoyJetApproach(JET_DROP_MS, 100).x, 100);
  assert.ok(getConvoyJetApproach(JET_EXIT_MS, 100).x < 0);
});

test('boarding requires the direction toward an aligned neighboring deck', () => {
  const approaching = getConvoyDecks(250, null);
  const aligned = getConvoyDecks(3000, null);
  assert.equal(getBoardingTarget(approaching, 'home', 168, true, false), null);
  assert.equal(getBoardingTarget(aligned, 'home', 168, false, false), null);
  assert.equal(getBoardingTarget(aligned, 'home', 112, true, false), null);
  assert.equal(getBoardingTarget(aligned, 'home', 168, true, false), 'rescue');
  assert.equal(getBoardingTarget(aligned, 'rescue', 220, true, false), 'guard');
  assert.equal(getBoardingTarget(aligned, 'guard', 270, false, true), 'rescue');
  assert.equal(getBoardingTarget(aligned, 'rescue', 168, false, true), 'home');
});

test('normal jumps only land on the starting deck, even when a second deck is directly above it', () => {
  const decks = getConvoyDecks(3000, null);
  assert.ok(decks[0].railY - decks[1].railY >= 35);
  assert.ok(decks[0].y - decks[1].y >= 30);
  assert.equal(getLandingDeck(decks, 'home', 160, 175, 190), undefined);
  assert.equal(getLandingDeck(decks, 'home', 160, 210, 225)?.id, 'home');
  assert.equal(getLandingDeck(decks, 'rescue', 160, 175, 190)?.id, 'rescue');
  assert.equal(getLandingDeck(decks, 'rescue', 160, 190, 175), undefined);
});

test('the boss wagon returns to the same usable alignment each cycle', () => {
  const aligned = getConvoyDecks(15000, 0);
  const separated = getConvoyDecks(15000, 9000);
  const realigned = getConvoyDecks(15000, 12000);
  assert.equal(getBoardingTarget(aligned, 'home', 168, true, false), 'rescue');
  assert.equal(getBoardingTarget(separated, 'home', 168, true, false), null);
  assert.deepEqual(realigned.slice(0, 2), aligned.slice(0, 2));
  assert.equal(getCrossingLandingX(realigned[1], 'home'), 160);
});
