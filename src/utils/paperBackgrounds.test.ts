import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PAPER_BACKGROUND,
  PAPER_BACKGROUND_PRESETS,
  createPresetBackgroundConfig,
  getPaperBackgroundLabel,
  isPaperBackgroundDark,
  resolvePaperBackgroundCss,
  sanitizePaperBackgroundConfig,
} from './paperBackgrounds.ts';

test('resolvePaperBackgroundCss returns null for default and linear-gradient for mixed presets', () => {
  assert.equal(resolvePaperBackgroundCss(DEFAULT_PAPER_BACKGROUND), null);
  const sunset = createPresetBackgroundConfig('pastel-sunset');
  const css = resolvePaperBackgroundCss(sunset);
  assert.ok(css && css.startsWith('linear-gradient(135deg,'));
  assert.ok(css.includes('#ffe4e6 0%'));
  assert.ok(css.includes('#fbcfe8 100%'));
});

test('sanitizePaperBackgroundConfig normalizes custom colors, short hex, and angles safely', () => {
  const custom = sanitizePaperBackgroundConfig({
    presetId: 'custom',
    colors: ['#abc', '#123456', 'invalid'],
    angleDeg: 450,
  });
  assert.equal(custom.presetId, 'custom');
  assert.deepEqual(custom.colors, ['#aabbcc', '#123456', '#e0e7ff']);
  assert.equal(custom.angleDeg, 90);

  const fallback = sanitizePaperBackgroundConfig({ presetId: 'unknown' });
  assert.equal(fallback.presetId, 'default');
});

test('isPaperBackgroundDark distinguishes pastel vs deep mixed gradients', () => {
  assert.equal(isPaperBackgroundDark(createPresetBackgroundConfig('ocean-mint')), false);
  assert.equal(isPaperBackgroundDark(createPresetBackgroundConfig('royal-violet')), true);
  assert.equal(isPaperBackgroundDark(createPresetBackgroundConfig('midnight-nebula')), true);
  assert.equal(
    isPaperBackgroundDark({
      presetId: 'custom',
      colors: ['#0f172a', '#1e293b'],
      angleDeg: 135,
    }),
    true
  );
});

test('all presets expose non-empty Khmer labels and at least 2 color stops', () => {
  assert.ok(PAPER_BACKGROUND_PRESETS.length >= 9);
  for (const preset of PAPER_BACKGROUND_PRESETS) {
    assert.ok(preset.label.length > 0);
    assert.ok(preset.colors.length >= 2);
    assert.equal(
      getPaperBackgroundLabel(createPresetBackgroundConfig(preset.id)),
      preset.label
    );
  }
});
