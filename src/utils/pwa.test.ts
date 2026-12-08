import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isIOSDevice, isStandaloneMode } from './pwa';

test('isIOSDevice detects iPhone, iPad, iPod, and touch-enabled iPadOS', () => {
  assert.equal(
    isIOSDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)', 5),
    true
  );
  assert.equal(
    isIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5),
    true
  );
  assert.equal(
    isIOSDevice('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0),
    false
  );
  assert.equal(
    isIOSDevice('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 5),
    false
  );
});

test('isStandaloneMode detects installed display mode on Chromium and iOS', () => {
  assert.equal(isStandaloneMode(true, false), true);
  assert.equal(isStandaloneMode(false, true), true);
  assert.equal(isStandaloneMode(false, false), false);
});

test('required PWA icon and favicon assets exist in public/ with non-empty content', () => {
  const requiredAssets = [
    'icon.svg',
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'apple-touch-icon.png',
    'favicon-32x32.png',
    'favicon.ico',
  ];

  for (const file of requiredAssets) {
    const fullPath = path.resolve(process.cwd(), 'public', file);
    assert.equal(fs.existsSync(fullPath), true, `Missing public/${file}`);
    assert.ok(fs.statSync(fullPath).size > 100, `Empty asset public/${file}`);
  }
});

test('PNG icons start with valid PNG signature and ICO has valid header', () => {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const pngFile of [
    'pwa-192x192.png',
    'pwa-512x512.png',
    'pwa-maskable-512x512.png',
    'apple-touch-icon.png',
    'favicon-32x32.png',
  ]) {
    const buf = fs.readFileSync(path.resolve(process.cwd(), 'public', pngFile));
    assert.equal(
      buf.subarray(0, 8).equals(pngSig),
      true,
      `${pngFile} must have a valid PNG header`
    );
  }

  const icoBuf = fs.readFileSync(path.resolve(process.cwd(), 'public', 'favicon.ico'));
  assert.equal(icoBuf.readUInt16LE(0), 0);
  assert.equal(icoBuf.readUInt16LE(2), 1);
  assert.equal(icoBuf.readUInt16LE(4), 1);
});
