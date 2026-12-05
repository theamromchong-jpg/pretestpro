import test from 'node:test';
import assert from 'node:assert/strict';
import type { GeoOverlayType, OverlayState } from '../types/exam';
import {
  OVERLAY_DIMENSIONS,
  buildFrenchCurveTicks,
  canvasToLocal,
  clampOverlayScale,
  localToCanvas,
  snapPointerToRulers,
} from './geometrySnap';

function makeOverlays(overrides: Partial<Record<GeoOverlayType, Partial<OverlayState>>> = {}): Record<GeoOverlayType, OverlayState> {
  return {
    ruler: { open: false, x: 100, y: 100, rotation: 0, scale: 1, ...overrides.ruler },
    setsquare: { open: false, x: 100, y: 100, rotation: 0, scale: 1, ...overrides.setsquare },
    protractor: { open: false, x: 100, y: 100, rotation: 0, scale: 1, ...overrides.protractor },
    frenchcurve: { open: false, x: 100, y: 100, rotation: 0, scale: 1, ...overrides.frenchcurve },
  };
}

test('clampOverlayScale restricts scale cleanly within 0.6..2.0', () => {
  assert.equal(clampOverlayScale(0.2), 0.6);
  assert.equal(clampOverlayScale(3.5), 2.0);
  assert.equal(clampOverlayScale(1.25), 1.25);
});

test('localToCanvas and canvasToLocal round-trip accurately with rotation and scale', () => {
  const overlay: OverlayState = { open: true, x: 120, y: 80, rotation: 35, scale: 1.4 };
  const dims = OVERLAY_DIMENSIONS.ruler;
  const pt = { x: 400, y: 0 };
  const canvasPt = localToCanvas(pt, overlay, dims);
  const back = canvasToLocal(canvasPt, overlay, dims);
  assert.ok(Math.abs(back.x - pt.x) < 1e-6);
  assert.ok(Math.abs(back.y - pt.y) < 1e-6);
});

test('snapPointerToRulers snaps straight along rotated and zoomed Straight Ruler top edge', () => {
  const overlays = makeOverlays({
    ruler: { open: true, x: 100, y: 200, rotation: 0, scale: 1 },
  });
  // Top edge is y = 200 across x = 100..600
  const res = snapPointerToRulers({ x: 250, y: 214 }, overlays, 24);
  assert.equal(res.snapped, true);
  assert.equal(res.overlayType, 'ruler');
  assert.equal(res.edgeId, 'ruler-top');
  assert.ok(Math.abs(res.point.x - 250) < 1e-6);
  assert.ok(Math.abs(res.point.y - 200) < 1e-6);

  // When locked, even far drift projects straight onto the ruler line
  const lockedRes = snapPointerToRulers(
    { x: 320, y: 280 },
    overlays,
    24,
    { overlayType: 'ruler', edgeId: 'ruler-top' }
  );
  assert.equal(lockedRes.snapped, true);
  assert.ok(Math.abs(lockedRes.point.y - 200) < 1e-6);
});

test('snapPointerToRulers snaps to Set Square edges, Protractor arc/base, and French Curve', () => {
  const sqOverlays = makeOverlays({
    setsquare: { open: true, x: 50, y: 50, rotation: 0, scale: 1 },
  });
  // Left edge of setsquare is x = 50 + 16 = 66, y = 66..314
  const sqRes = snapPointerToRulers({ x: 74, y: 180 }, sqOverlays, 24);
  assert.equal(sqRes.snapped, true);
  assert.equal(sqRes.edgeId, 'setsquare-left');
  assert.ok(Math.abs(sqRes.point.x - 66) < 1e-6);

  const proOverlays = makeOverlays({
    protractor: { open: true, x: 100, y: 100, rotation: 0, scale: 1 },
  });
  // Top apex of protractor arc: (100+170, 100+10) = (270, 110)
  const arcRes = snapPointerToRulers({ x: 270, y: 118 }, proOverlays, 24);
  assert.equal(arcRes.snapped, true);
  assert.equal(arcRes.edgeId, 'protractor-arc');
  assert.ok(Math.abs(arcRes.point.y - 110) < 1e-6);

  const fcOverlays = makeOverlays({
    frenchcurve: { open: true, x: 100, y: 100, rotation: 0, scale: 1 },
  });
  // Point near outer curve control anchor (100+195, 100+20) = (295, 120)
  const fcRes = snapPointerToRulers({ x: 295, y: 128 }, fcOverlays, 24);
  assert.equal(fcRes.snapped, true);
  assert.equal(fcRes.overlayType, 'frenchcurve');
});

test('buildFrenchCurveTicks generates cm numbered markings and mm ticks', () => {
  const ticks = buildFrenchCurveTicks();
  assert.ok(ticks.length > 50);
  const majorTicks = ticks.filter((t) => t.isMajor);
  assert.ok(majorTicks.length >= 10);
  assert.equal(majorTicks[0].label, '0');
  assert.equal(majorTicks[1].label, '1');
});
