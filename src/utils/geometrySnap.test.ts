import test from 'node:test';
import assert from 'node:assert/strict';
import type { GeoOverlayType, OverlayState } from '../types/exam';
import {
  OVERLAY_DIMENSIONS,
  PIXELS_PER_CM,
  buildFrenchCurveTicks,
  canvasToLocal,
  clampOverlayScale,
  clampRulerLengthCm,
  clampSetSquareLengthCm,
  doesSegmentCrossSolidRulerBody,
  getOverlayDimensions,
  isPointInsideSolidRulerBody,
  localToCanvas,
  snapPointerToRulers,
} from './geometrySnap';

function makeOverlays(
  overrides: Partial<Record<GeoOverlayType, Partial<OverlayState>>> = {}
): Record<GeoOverlayType, OverlayState> {
  return {
    ruler: { open: false, x: 100, y: 100, rotation: 0, scale: 1, lengthCm: 15, ...overrides.ruler },
    setsquare: {
      open: false,
      x: 100,
      y: 100,
      rotation: 0,
      scale: 1,
      lengthCm: 8,
      ...overrides.setsquare,
    },
    protractor: { open: false, x: 100, y: 100, rotation: 0, scale: 1, ...overrides.protractor },
    frenchcurve: { open: false, x: 100, y: 100, rotation: 0, scale: 1, ...overrides.frenchcurve },
  };
}

test('clampOverlayScale keeps scale locked at 1 so cm graduations never distort, while lengthCm extends cleanly', () => {
  assert.equal(clampOverlayScale(0.5), 1);
  assert.equal(clampOverlayScale(2.5), 1);
  assert.equal(clampRulerLengthCm(5), 10);
  assert.equal(clampRulerLengthCm(25), 25);
  assert.equal(clampRulerLengthCm(45), 30);
  assert.equal(clampSetSquareLengthCm(12), 12);
  const dims20 = getOverlayDimensions('ruler', { lengthCm: 20 });
  assert.equal(dims20.width, 50 + 20 * PIXELS_PER_CM);
});

test('localToCanvas and canvasToLocal round-trip accurately with rotation', () => {
  const overlay: OverlayState = { open: true, x: 120, y: 80, rotation: 35, scale: 1, lengthCm: 15 };
  const dims = OVERLAY_DIMENSIONS.ruler;
  const pt = { x: 400, y: 0 };
  const canvasPt = localToCanvas(pt, overlay, dims);
  const back = canvasToLocal(canvasPt, overlay, dims);
  assert.ok(Math.abs(back.x - pt.x) < 1e-6);
  assert.ok(Math.abs(back.y - pt.y) < 1e-6);
});

test('snapPointerToRulers snaps all around Straight Ruler 4 edges and transitions smoothly at corners', () => {
  const overlays = makeOverlays({
    ruler: { open: true, x: 100, y: 200, rotation: 0, scale: 1, lengthCm: 20 },
  });
  const rulerWidth = getOverlayDimensions('ruler', overlays.ruler).width; // 650

  // Top edge y = 200
  const topRes = snapPointerToRulers({ x: 250, y: 214 }, overlays, 24);
  assert.equal(topRes.snapped, true);
  assert.equal(topRes.edgeId, 'ruler-top');
  assert.ok(Math.abs(topRes.point.y - 200) < 1e-6);

  // Corner transition to Right edge x = 100 + 650 = 750
  const rightCornerRes = snapPointerToRulers(
    { x: 752, y: 238 },
    overlays,
    24,
    { overlayType: 'ruler', edgeId: 'ruler-top' }
  );
  assert.equal(rightCornerRes.snapped, true);
  assert.equal(rightCornerRes.edgeId, 'ruler-right');
  assert.ok(Math.abs(rightCornerRes.point.x - (100 + rulerWidth)) < 1e-6);

  // Left edge x = 100
  const leftRes = snapPointerToRulers({ x: 94, y: 240 }, overlays, 24);
  assert.equal(leftRes.snapped, true);
  assert.equal(leftRes.edgeId, 'ruler-left');
  assert.ok(Math.abs(leftRes.point.x - 100) < 1e-6);
});

test('snapPointerToRulers snaps around Set Square outer+inner, Protractor full contour, and French Curve', () => {
  const sqOverlays = makeOverlays({
    setsquare: { open: true, x: 50, y: 50, rotation: 0, scale: 1, lengthCm: 10 },
  });
  // Left edge of setsquare is x = 50 + 20 = 70
  const sqRes = snapPointerToRulers({ x: 76, y: 180 }, sqOverlays, 24);
  assert.equal(sqRes.snapped, true);
  assert.equal(sqRes.edgeId, 'setsquare-left');
  assert.ok(Math.abs(sqRes.point.x - 70) < 1e-6);

  const proOverlays = makeOverlays({
    protractor: { open: true, x: 100, y: 100, rotation: 0, scale: 1 },
  });
  // Top apex of protractor arc: (100+170, 100+10) = (270, 110)
  const arcRes = snapPointerToRulers({ x: 270, y: 118 }, proOverlays, 24);
  assert.equal(arcRes.snapped, true);
  assert.equal(arcRes.edgeId, 'protractor-arc');
  assert.ok(Math.abs(arcRes.point.y - 110) < 1e-6);

  // Bottom ruler edge of protractor: y = 100 + 182 = 282
  const baseRes = snapPointerToRulers({ x: 220, y: 286 }, proOverlays, 24);
  assert.equal(baseRes.snapped, true);
  assert.equal(baseRes.edgeId, 'protractor-base');

  const fcOverlays = makeOverlays({
    frenchcurve: { open: true, x: 100, y: 100, rotation: 0, scale: 1 },
  });
  // Point near outer spine anchor (100+148, 100+22) = (248, 122)
  const fcRes = snapPointerToRulers({ x: 248, y: 128 }, fcOverlays, 24);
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

test('isPointInsideSolidRulerBody blocks solid plastic while allowing contour edges and hollow cutouts', () => {
  const overlays = makeOverlays({
    ruler: { open: true, x: 100, y: 420, rotation: 0, scale: 1, lengthCm: 15 },
    setsquare: { open: true, x: 50, y: 50, rotation: 0, scale: 1, lengthCm: 10 },
    protractor: { open: true, x: 420, y: 50, rotation: 0, scale: 1 },
    frenchcurve: { open: true, x: 420, y: 260, rotation: 0, scale: 1 },
  });

  // 1. Inside Straight Ruler solid acrylic -> blocked!
  assert.equal(isPointInsideSolidRulerBody({ x: 260, y: 458 }, overlays), true);
  // Right on Straight Ruler top contour -> allowed for edge tracing!
  assert.equal(isPointInsideSolidRulerBody({ x: 260, y: 420 }, overlays), false);
  // Outside Straight Ruler -> allowed!
  assert.equal(isPointInsideSolidRulerBody({ x: 260, y: 405 }, overlays), false);

  // 2. Set Square: inside solid acrylic leg vs inside triangular cutout hole
  // Left leg solid area around local (36, 260) -> canvas (86, 310)
  assert.equal(isPointInsideSolidRulerBody({ x: 86, y: 310 }, overlays), true);
  // Inside Set Square hollow triangle cutout (10cm size=340, cutLeft=58, cutTopY=112, cutBottom=282, cutRightX=228)
  // Pick local (85, 240) -> canvas (135, 290) -> well inside triangle hole!
  assert.equal(isPointInsideSolidRulerBody({ x: 135, y: 290 }, overlays), false);

  // 3. Protractor: solid arch at local (170, 80) -> canvas (590, 130) -> blocked!
  assert.equal(isPointInsideSolidRulerBody({ x: 590, y: 130 }, overlays), true);
  // Protractor hollow inner D-window around local (170, 145) -> canvas (590, 195) -> allowed!
  assert.equal(isPointInsideSolidRulerBody({ x: 590, y: 195 }, overlays), false);

  // 4. French Curve: solid lobe vs hollow cutouts
  // Solid body near local (130, 50) -> canvas (550, 310) -> blocked!
  assert.equal(isPointInsideSolidRulerBody({ x: 550, y: 310 }, overlays), true);
  // Inside Cutout 1 around local (82, 70) -> canvas (502, 330) -> allowed!
  assert.equal(isPointInsideSolidRulerBody({ x: 502, y: 330 }, overlays), false);
  // Inside Cutout 2 around local (180, 122) -> canvas (600, 382) -> allowed!
  assert.equal(isPointInsideSolidRulerBody({ x: 600, y: 382 }, overlays), false);

  // 5. Segment crossing check prevents jumping across Straight Ruler
  assert.equal(
    doesSegmentCrossSolidRulerBody({ x: 250, y: 400 }, { x: 250, y: 520 }, overlays),
    true
  );
  // Segment running cleanly along top edge does not cross solid body
  assert.equal(
    doesSegmentCrossSolidRulerBody({ x: 150, y: 420 }, { x: 350, y: 420 }, overlays),
    false
  );
});

