import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { PaperElement, WordParagraphBlock } from '../types/exam';
import type { VectorInkOp } from './inkEngine';
import {
  clearKeyedPageEntry,
  clearPageRecordAt,
  clonePageElementsList,
  clonePagePayload,
  cloneVectorInkOps,
  cloneWordBlocks,
  insertPageRecordAt,
  removePageRecordAt,
  shiftKeyedPageMapOnInsert,
  type CopiedPagePayload,
} from './pageClipboard';

describe('pageClipboard utilities', () => {
  it('deep-clones Word blocks with fresh unique IDs and isolated runs', () => {
    const source: WordParagraphBlock[] = [
      {
        id: 'wp_orig_1',
        align: 'center',
        lineHeight: 1.5,
        listType: 'none',
        indent: 1,
        runs: [
          {
            text: 'មេរៀនទី ១',
            fontFamily: 'khmer-muollight',
            fontSize: 22,
            color: '#1d4ed8',
            bold: true,
          },
        ],
      },
    ];

    const cloned = cloneWordBlocks(source);
    assert.equal(cloned.length, 1);
    assert.notEqual(cloned[0].id, source[0].id);
    assert.equal(cloned[0].align, 'center');
    assert.equal(cloned[0].runs[0].text, 'មេរៀនទី ១');

    cloned[0].runs[0].text = 'កែប្រែថ្មី';
    assert.equal(source[0].runs[0].text, 'មេរៀនទី ១');
  });

  it('deep-clones Paper elements without shifting exact coordinates', () => {
    const source: PaperElement[] = [
      {
        id: 'tb_orig',
        type: 'textbox',
        x: 120,
        y: 85,
        width: 240,
        height: 70,
        text: 'ចម្លើយទី ១',
        fontFamily: 'khmer-battambang',
        fontSize: 18,
        color: '#0f172a',
        bold: false,
        italic: false,
        underline: false,
        align: 'left',
        boxed: true,
      },
    ];

    const cloned = clonePageElementsList(source);
    assert.equal(cloned.length, 1);
    assert.notEqual(cloned[0].id, 'tb_orig');
    assert.equal(cloned[0].x, 120);
    assert.equal(cloned[0].y, 85);
  });

  it('deep-clones vector ink ops cleanly', () => {
    const ops: VectorInkOp[] = [
      {
        kind: 'freehand',
        tool: 'pen',
        color: '#2563eb',
        alpha: 1,
        baseWidth: 3,
        segments: [
          {
            mode: 'quadratic',
            points: [
              { x: 10, y: 20, w: 3 },
              { x: 30, y: 40, w: 3.2 },
            ],
          },
        ],
      },
      {
        kind: 'smart-shape',
        shapeType: 'pentagon',
        color: '#0f172a',
        width: 3,
        alpha: 1,
        points: [
          { x: 100, y: 40 },
          { x: 140, y: 70 },
          { x: 125, y: 120 },
          { x: 75, y: 120 },
          { x: 60, y: 70 },
        ],
        bounds: { x: 60, y: 40, width: 80, height: 80, rotation: 0 },
      },
    ];

    const cloned = cloneVectorInkOps(ops);
    assert.equal(cloned.length, 2);
    if (cloned[0].kind === 'freehand' && ops[0].kind === 'freehand') {
      cloned[0].segments[0].points[0].x = 999;
      assert.equal(ops[0].segments[0].points[0].x, 10);
    }
    if (cloned[1].kind === 'smart-shape' && ops[1].kind === 'smart-shape') {
      cloned[1].points[0].x = 555;
      cloned[1].bounds.width = 200;
      assert.equal(ops[1].points[0].x, 100);
      assert.equal(ops[1].bounds.width, 80);
    }
  });

  it('inserts and removes indexed page records while shifting neighbors accurately', () => {
    const base = { 0: 'page-0', 1: 'page-1', 2: 'page-2' };

    const afterInsert = insertPageRecordAt(base, 3, 1, 'pasted-page');
    assert.deepEqual(afterInsert, {
      0: 'page-0',
      1: 'pasted-page',
      2: 'page-1',
      3: 'page-2',
    });

    const afterRemove = removePageRecordAt(afterInsert, 4, 2);
    assert.deepEqual(afterRemove, {
      0: 'page-0',
      1: 'pasted-page',
      2: 'page-2',
    });

    const afterClear = clearPageRecordAt(afterRemove, 1);
    assert.deepEqual(afterClear, {
      0: 'page-0',
      2: 'page-2',
    });
  });

  it('shifts keyed page elements/word maps on insert without touching other questions', () => {
    const initial: Record<string, string[]> = {
      'q1::0': ['p0'],
      'q1::1': ['p1'],
      'q2::0': ['other-q'],
    };

    const inserted = shiftKeyedPageMapOnInsert(initial, 'q1', 1, 2, ['pasted']);
    assert.deepEqual(inserted, {
      'q1::0': ['p0'],
      'q1::1': ['pasted'],
      'q1::2': ['p1'],
      'q2::0': ['other-q'],
    });

    const cleared = clearKeyedPageEntry(inserted, 'q1', 1);
    assert.deepEqual(cleared, {
      'q1::0': ['p0'],
      'q1::2': ['p1'],
      'q2::0': ['other-q'],
    });
  });

  it('clones complete page payload independently for repeated paste operations', () => {
    const payload: CopiedPagePayload = {
      id: 'pgclip_1',
      mode: 'copy',
      sourceQuestionId: 'q1',
      sourcePageIndex: 0,
      sourceTitle: 'ទំព័រទី ១',
      previewDrawingDataUrl: 'data:image/png;base64,abc',
      inkOps: [
        {
          kind: 'shape',
          tool: 'line',
          color: '#dc2626',
          width: 2,
          from: { x: 0, y: 0 },
          to: { x: 100, y: 100 },
        },
      ],
      elements: [],
      wordBlocks: cloneWordBlocks([
        {
          id: 'w1',
          align: 'left',
          lineHeight: 1.5,
          listType: 'none',
          indent: 0,
          runs: [{ text: 'សួស្តី', fontSize: 16 }],
        },
      ]),
      copiedAtMs: 123456,
    };

    const p1 = clonePagePayload(payload, 'copy');
    const p2 = clonePagePayload(payload, 'copy');
    assert.notEqual(p1.id, p2.id);
    assert.notEqual(p1.wordBlocks[0].id, p2.wordBlocks[0].id);
  });
});
