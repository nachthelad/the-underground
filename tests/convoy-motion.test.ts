import assert from 'node:assert/strict';
import test from 'node:test';
import { getBoardingTarget, getConvoyDecks, getLandingDeck } from '../src/systems/convoyMotion.ts';

test('boarding requires a deliberate jump direction and aligned neighboring wagons', () => {
  const early = getConvoyDecks(250, false);
  const aligned = getConvoyDecks(9000, false);
  assert.equal(getBoardingTarget(early, 'home', 170, 1, true), null);
  assert.equal(getBoardingTarget(aligned, 'home', 168, 0, false), null);
  assert.equal(getBoardingTarget(aligned, 'home', 110, 1, false), null);
  assert.equal(getBoardingTarget(aligned, 'home', 170, 1, false), 'rescue');
  assert.equal(getBoardingTarget(aligned, 'rescue', 280, 1, false), 'guard');
  assert.equal(getBoardingTarget(aligned, 'rescue', 205, -1, false), 'home');
});

test('normal jumps land back on their own cart; only an intentional boarding can land across the gap', () => {
  const decks = getConvoyDecks(9000, false);
  assert.equal(getLandingDeck(decks, 'home', null, 214, 200, 225), undefined);
  assert.equal(getLandingDeck(decks, 'home', 'rescue', 214, 200, 225)?.id, 'rescue');
  assert.equal(getLandingDeck(decks, 'home', null, 100, 200, 225)?.id, 'home');
  assert.equal(getLandingDeck(decks, 'home', 'rescue', 214, 225, 200), undefined);
  assert.equal(getLandingDeck(getConvoyDecks(31000, true), 'home', 'rescue', 214, 200, 225)?.id, 'rescue');
  assert.equal(getLandingDeck(getConvoyDecks(39000, true), 'home', 'rescue', 214, 200, 225), undefined);
  assert.equal(getBoardingTarget(getConvoyDecks(43000, true), 'home', 170, 1, false), 'rescue');
});
