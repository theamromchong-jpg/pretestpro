import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EASY_TOUCH_BG_COLOR,
  DEFAULT_EASY_TOUCH_BORDER_COLOR,
  DEFAULT_EASY_TOUCH_LOGO,
  EASY_TOUCH_DRAG_THRESHOLD_PX,
  EASY_TOUCH_LOGO_OPTIONS,
  EASY_TOUCH_MARGIN,
  EASY_TOUCH_MAX_ORB_SIZE,
  EASY_TOUCH_MIN_ORB_SIZE,
  EASY_TOUCH_ORB_SIZE,
  clampEasyTouchPosition,
  clampEasyTouchSize,
  computeEasyTouchMenuAnchor,
  didExceedEasyTouchDragThreshold,
  getDefaultEasyTouchPosition,
  getEasyTouchLogoHotspot,
  getEasyTouchTouchDragHotspot,
  isDarkHexColor,
  isPointInsideEasyTouchPointerLogo,
  isValidEasyTouchLogoId,
  normalizeEasyTouchHexColor,
  positionToRatio,
  ratioToPosition,
} from './easyTouch.ts';

test('clampEasyTouchPosition constrains orb strictly inside viewport margins', () => {
  const vp = { width: 1280, height: 800 };
  assert.deepEqual(clampEasyTouchPosition({ x: -50, y: -20 }, vp), {
    x: EASY_TOUCH_MARGIN,
    y: EASY_TOUCH_MARGIN,
  });
  assert.deepEqual(clampEasyTouchPosition({ x: 2000, y: 1500 }, vp), {
    x: 1280 - EASY_TOUCH_ORB_SIZE - EASY_TOUCH_MARGIN,
    y: 800 - EASY_TOUCH_ORB_SIZE - EASY_TOUCH_MARGIN,
  });
});

test('getDefaultEasyTouchPosition places orb near top-right without clipping on phone or tablet', () => {
  const phone = getDefaultEasyTouchPosition({ width: 360, height: 800 });
  assert.ok(phone.x >= EASY_TOUCH_MARGIN);
  assert.ok(phone.x + EASY_TOUCH_ORB_SIZE <= 360 - EASY_TOUCH_MARGIN);

  const tablet = getDefaultEasyTouchPosition({ width: 1200, height: 750 });
  assert.ok(tablet.x > 1000);
  assert.ok(tablet.y >= EASY_TOUCH_MARGIN);
});

test('positionToRatio & ratioToPosition preserve relative placement across screen sizes', () => {
  const tablet = { width: 1200, height: 750 };
  const centerPos = { x: 574, y: 349 };
  const ratio = positionToRatio(centerPos, tablet);
  assert.ok(Math.abs(ratio.xRatio - 0.5) < 0.02);
  assert.ok(Math.abs(ratio.yRatio - 0.5) < 0.02);

  const phone = { width: 360, height: 800 };
  const projected = ratioToPosition(ratio, phone);
  assert.ok(projected.x >= EASY_TOUCH_MARGIN && projected.x <= 360 - EASY_TOUCH_ORB_SIZE - EASY_TOUCH_MARGIN);
  assert.ok(projected.y >= EASY_TOUCH_MARGIN && projected.y <= 800 - EASY_TOUCH_ORB_SIZE - EASY_TOUCH_MARGIN);
});

test('didExceedEasyTouchDragThreshold distinguishes clean tap from drag', () => {
  const start = { x: 100, y: 100 };
  assert.equal(didExceedEasyTouchDragThreshold(start, { x: 103, y: 103 }), false);
  assert.equal(
    didExceedEasyTouchDragThreshold(start, { x: 100 + EASY_TOUCH_DRAG_THRESHOLD_PX + 2, y: 100 }),
    true
  );
});

test('computeEasyTouchMenuAnchor keeps expanded menu inside viewport from all 4 corners', () => {
  const vp = { width: 360, height: 800 };
  const menu = { width: 320, height: 390 };

  // Bottom-right parked orb -> should open above & aligned inside right edge
  const brAnchor = computeEasyTouchMenuAnchor({ x: 296, y: 730 }, vp, menu);
  assert.ok(brAnchor.left >= EASY_TOUCH_MARGIN);
  assert.ok(brAnchor.left + menu.width <= vp.width - EASY_TOUCH_MARGIN);
  assert.ok(brAnchor.top >= EASY_TOUCH_MARGIN);
  assert.ok(brAnchor.top + menu.height < 730);

  // Top-left parked orb -> should open below & aligned inside left edge
  const tlAnchor = computeEasyTouchMenuAnchor({ x: 12, y: 12 }, vp, menu);
  assert.equal(tlAnchor.left, EASY_TOUCH_MARGIN);
  assert.ok(tlAnchor.top > 12 + EASY_TOUCH_ORB_SIZE);
  assert.ok(tlAnchor.top + menu.height <= vp.height - EASY_TOUCH_MARGIN);
});

test('EASY_TOUCH_LOGO_OPTIONS exposes hand, arrow, laser, pen, target, spark, orb, and wand logos', () => {
  const ids = EASY_TOUCH_LOGO_OPTIONS.map((item) => item.id);
  assert.deepEqual(ids, ['hand', 'arrow', 'laser', 'pen', 'target', 'spark', 'orb', 'wand']);
  assert.equal(isValidEasyTouchLogoId(DEFAULT_EASY_TOUCH_LOGO), true);
  assert.equal(isValidEasyTouchLogoId('laser'), true);
  assert.equal(isValidEasyTouchLogoId('unknown-logo'), false);
});

test('computeEasyTouchMenuAnchor caps maxHeight so a tall menu never overlaps the orb', () => {
  const vp = { width: 1024, height: 768 };
  const orb = { x: 956, y: 76 };
  const anchor = computeEasyTouchMenuAnchor(orb, vp, { width: 344, height: 710 });
  assert.ok(anchor.top >= orb.y + EASY_TOUCH_ORB_SIZE + 10);
  assert.ok(anchor.top + anchor.maxHeight <= vp.height - EASY_TOUCH_MARGIN);
});

test('clampEasyTouchSize and getEasyTouchLogoHotspot enforce valid bounds across all logos', () => {
  assert.equal(clampEasyTouchSize(10), EASY_TOUCH_MIN_ORB_SIZE);
  assert.equal(clampEasyTouchSize(999), EASY_TOUCH_MAX_ORB_SIZE);
  assert.equal(clampEasyTouchSize('not-a-number'), EASY_TOUCH_ORB_SIZE);
  assert.equal(clampEasyTouchSize(72.4), 72);

  for (const opt of EASY_TOUCH_LOGO_OPTIONS) {
    const framed = getEasyTouchLogoHotspot(opt.id, false);
    const bare = getEasyTouchLogoHotspot(opt.id, true);
    assert.ok(framed.xRatio > 0 && framed.xRatio < 1);
    assert.ok(framed.yRatio > 0 && framed.yRatio < 1);
    assert.ok(bare.xRatio > 0 && bare.xRatio < 1);
    assert.ok(bare.yRatio > 0 && bare.yRatio < 1);
  }

  // Hand fingertip red dot (18.6, 12.1) exact transformed ratios
  const handBare = getEasyTouchLogoHotspot('hand', true);
  assert.ok(Math.abs(handBare.xRatio - 0.456) < 0.002);
  assert.ok(Math.abs(handBare.yRatio - 0.249) < 0.002);

  const handFramed = getEasyTouchLogoHotspot('hand', false);
  assert.ok(Math.abs(handFramed.xRatio - 0.475) < 0.002);
  assert.ok(Math.abs(handFramed.yRatio - 0.358) < 0.002);
});

test('isPointInsideEasyTouchPointerLogo detects taps on logo body including hotspot offsets', () => {
  // Hand logo in no-ring mode at (200, 300), size 60px
  assert.equal(
    isPointInsideEasyTouchPointerLogo(200, 300, 200, 300, 60, 'hand', true),
    true
  );
  // Center of hand logo visually sits below the fingertip hotspot
  assert.equal(
    isPointInsideEasyTouchPointerLogo(205, 330, 200, 300, 60, 'hand', true),
    true
  );
  // Far away tap on canvas is outside logo bounds
  assert.equal(
    isPointInsideEasyTouchPointerLogo(340, 420, 200, 300, 60, 'hand', true),
    false
  );
});

test('touch-drag bottom anchor places logo above finger and hits reliably', () => {
  const touchHotspot = getEasyTouchTouchDragHotspot();
  assert.equal(touchHotspot.xRatio, 0.5);
  assert.ok(touchHotspot.yRatio > 0.8);

  // Touching bottom (200, 300) puts visual logo top at ~247..307 -> top tip (200, 255) is inside
  assert.equal(
    isPointInsideEasyTouchPointerLogo(200, 255, 200, 300, 60, 'pen', true, undefined, true),
    true
  );
  // Tapping below finger (outside logo bottom) is outside
  assert.equal(
    isPointInsideEasyTouchPointerLogo(200, 345, 200, 300, 60, 'pen', true, undefined, true),
    false
  );
});

test('normalizeEasyTouchHexColor and isDarkHexColor validate colors safely', () => {
  assert.equal(
    normalizeEasyTouchHexColor('#FF00AA', DEFAULT_EASY_TOUCH_BG_COLOR),
    '#ff00aa'
  );
  assert.equal(
    normalizeEasyTouchHexColor('not-hex', DEFAULT_EASY_TOUCH_BORDER_COLOR),
    DEFAULT_EASY_TOUCH_BORDER_COLOR
  );
  assert.equal(isDarkHexColor('#0f172a'), true);
  assert.equal(isDarkHexColor('#ffffff'), false);
  assert.equal(isDarkHexColor('#fef08a'), false);
});


