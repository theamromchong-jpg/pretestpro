import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSlideIntervalSec,
  computePresentationStageScale,
  computeThumbnailPreviewLayout,
  getBigPointerPixelSize,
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

test('computePresentationStageScale fits slide cleanly inside phone, tablet, and desktop viewports', () => {
  // Desktop 1440x900 stage
  const fullScale = computePresentationStageScale(1440, 900, 800, 632, 24);
  assert.ok(fullScale > 1.3 && fullScale < 1.36);
  // Tablet portrait 768x860 stage
  const tabletScale = computePresentationStageScale(768, 860, 800, 632, 16);
  assert.ok(tabletScale > 0.9 && tabletScale < 0.95);
  // Narrow mobile stage 390x600 (16px padding -> 358x568 avail) with 800x632 slide -> ~0.4475
  const mobileScale = computePresentationStageScale(390, 600, 800, 632, 16);
  assert.ok(mobileScale > 0.44 && mobileScale < 0.46);
  // Clamps safe minimum and maximum
  assert.equal(computePresentationStageScale(50, 50, 2000, 2000, 0), 0.2);
  assert.equal(computePresentationStageScale(10000, 10000, 400, 300, 0), 3.5);
});

test('computeThumbnailPreviewLayout computes crisp proportional dimensions', () => {
  const thumb = computeThumbnailPreviewLayout(160, 120, 800, 632);
  assert.ok(thumb.scale > 0.18 && thumb.scale < 0.2);
  assert.ok(thumb.scaledWidth <= 160 && thumb.scaledHeight <= 120);
});

test('getBigPointerPixelSize returns distinct oversized presenter cursor sizes', () => {
  assert.equal(getBigPointerPixelSize('md'), 32);
  assert.equal(getBigPointerPixelSize('lg'), 48);
  assert.equal(getBigPointerPixelSize('xl'), 68);
});

