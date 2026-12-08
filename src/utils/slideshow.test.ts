import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSlideIntervalSec,
  getSlideTransitionClass,
  stepSlideIndex,
} from './slideshow';

test('stepSlideIndex advances, loops, and clamps bounds correctly', () => {
  assert.equal(stepSlideIndex(0, 1, 4), 1);
  assert.equal(stepSlideIndex(3, 1, 4, true), 0);
  assert.equal(stepSlideIndex(0, -1, 4, true), 3);
  assert.equal(stepSlideIndex(0, -1, 4, false), 0);
  assert.equal(stepSlideIndex(3, 1, 4, false), 3);
  assert.equal(stepSlideIndex(0, 1, 0), 0);
});

test('getSlideTransitionClass returns directional transition animation classes', () => {
  assert.equal(getSlideTransitionClass('fade', 'next'), 'slide-anim-fade');
  assert.equal(getSlideTransitionClass('slide', 'next'), 'slide-anim-slide-next');
  assert.equal(getSlideTransitionClass('slide', 'prev'), 'slide-anim-slide-prev');
  assert.equal(getSlideTransitionClass('zoom', 'next'), 'slide-anim-zoom');
  assert.equal(getSlideTransitionClass('flip', 'next'), 'slide-anim-flip-next');
  assert.equal(getSlideTransitionClass('flip', 'prev'), 'slide-anim-flip-prev');
  assert.equal(getSlideTransitionClass('push', 'next'), 'slide-anim-push-next');
  assert.equal(getSlideTransitionClass('push', 'prev'), 'slide-anim-push-prev');
  assert.equal(getSlideTransitionClass('none', 'next'), '');
});

test('clampSlideIntervalSec enforces safe bounds', () => {
  assert.equal(clampSlideIntervalSec(0), 2);
  assert.equal(clampSlideIntervalSec(120), 60);
  assert.equal(clampSlideIntervalSec(NaN), 5);
  assert.equal(clampSlideIntervalSec(6.4), 6);
});
