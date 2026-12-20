import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatTvCodeDisplay,
  generateTvRoomCode,
  isValidTvCode,
  parseTvCastSlideJson,
  parseTvDisplayLaunchFromLocation,
  parseTvDisplayLaunchFromSearch,
  sanitizeTvCode,
  serializeSlideForTvCast,
} from './tvCast.ts';
import type { SlideLiveEntry } from './slideshow.ts';

function makeSlide(): SlideLiveEntry {
  return {
    meta: {
      key: 'q1::0',
      questionId: 'q1',
      questionIndex: 0,
      pageIndex: 0,
      totalPagesInQuestion: 2,
      subject: 'គណិតវិទ្យា',
      questionText: 'ដោះស្រាយសមីការ x + 1 = 3',
      workspaceMode: 'study',
    },
    paperStyle: 'paper-lined',
    logicalWidth: 960,
    logicalHeight: 540,
    wordBlocks: [],
    elements: [],
  };
}

test('generateTvRoomCode creates valid 6-digit numeric codes', () => {
  for (let i = 0; i < 20; i += 1) {
    const code = generateTvRoomCode();
    assert.match(code, /^[0-9]{6}$/);
    assert.equal(isValidTvCode(code), true);
  }
  assert.equal(sanitizeTvCode('482-915 abc'), '482915');
  assert.equal(formatTvCodeDisplay('482915'), '482 915');
  assert.equal(isValidTvCode('12345'), false);
  assert.equal(isValidTvCode('12345a'), false);
});

test('parseTvDisplayLaunchFromSearch routes tv, tv-entry, lcd, short ?c/?m, and normal modes cleanly', () => {
  assert.deepEqual(parseTvDisplayLaunchFromSearch(''), { mode: 'none' });
  assert.deepEqual(parseTvDisplayLaunchFromSearch('?tv=482915'), {
    mode: 'tv',
    code: '482915',
  });
  assert.deepEqual(parseTvDisplayLaunchFromSearch('?c=482915'), {
    mode: 'tv',
    code: '482915',
  });
  assert.deepEqual(parseTvDisplayLaunchFromSearch('?m=654321'), {
    mode: 'tv',
    code: '654321',
  });
  assert.deepEqual(parseTvDisplayLaunchFromSearch('?tv=1'), { mode: 'tv-entry' });
  assert.deepEqual(parseTvDisplayLaunchFromSearch('?lcd=123456'), {
    mode: 'lcd',
    code: '123456',
  });
  assert.deepEqual(parseTvDisplayLaunchFromLocation('/482915', ''), {
    mode: 'tv',
    code: '482915',
  });
  assert.deepEqual(parseTvDisplayLaunchFromLocation('/live/987654', ''), {
    mode: 'tv',
    code: '987654',
  });
  assert.deepEqual(parseTvDisplayLaunchFromLocation('/tv/112233/', ''), {
    mode: 'tv',
    code: '112233',
  });
  assert.deepEqual(parseTvDisplayLaunchFromLocation('/dashboard', ''), { mode: 'none' });
});

test('serializeSlideForTvCast round-trips cleanly and compacts oversized payloads', () => {
  const slide = makeSlide();
  const json = serializeSlideForTvCast(slide, {
    questionText: 'សំណួរទី ១',
    wordBlocks: [],
    elements: [],
    drawingDataUrl: 'data:image/png;base64,AAAA',
  });
  const parsed = parseTvCastSlideJson(json);
  assert.ok(parsed);
  assert.equal(parsed.questionText, 'សំណួរទី ១');
  assert.equal(parsed.drawingDataUrl, 'data:image/png;base64,AAAA');

  const bigJson = serializeSlideForTvCast(
    slide,
    {
      questionText: 'A',
      wordBlocks: [],
      elements: [
        {
          id: 'img1',
          type: 'image',
          x: 0,
          y: 0,
          width: 200,
          height: 200,
          src: 'x'.repeat(120_000),
          aspectRatio: 1,
        },
      ],
    },
    10_000
  );
  assert.ok(bigJson.length <= 10_000);
  const compactParsed = parseTvCastSlideJson(bigJson);
  assert.ok(compactParsed);
  assert.equal(compactParsed.elements[0]?.type === 'image' ? compactParsed.elements[0].src : '', '');
});
