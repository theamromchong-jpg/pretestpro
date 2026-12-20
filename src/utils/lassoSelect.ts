import type { PaperElement, PenToolType } from '../types/exam';
import type { Point2D, RulerClipPolygonSnapshot, VectorInkOp } from './inkEngine';
import { getSmartShapeLabel } from './smartShape';

export interface SelectionBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export type LayerOrderAction = 'front' | 'forward' | 'backward' | 'back';

export type ToolSizeKey = 'pen' | 'pencil' | 'highlighter' | 'eraser' | 'shape';

export type ToolSizesMap = Record<ToolSizeKey, number>;

export const DEFAULT_TOOL_SIZES: ToolSizesMap = {
  pen: 4,
  pencil: 3,
  highlighter: 18,
  eraser: 24,
  shape: 4,
};

export const TOOL_SIZE_META: Record<
  ToolSizeKey,
  { min: number; max: number; step: number; label: string; shortLabel: string }
> = {
  pen: { min: 1, max: 60, step: 1, label: 'ទំហំប៊ិក', shortLabel: 'ប៊ិក' },
  pencil: { min: 1, max: 40, step: 1, label: 'ទំហំខ្មៅដៃ', shortLabel: 'ខ្មៅដៃ' },
  highlighter: { min: 4, max: 120, step: 1, label: 'ទំហំហាយឡាយ', shortLabel: 'ហាយឡាយ' },
  eraser: { min: 4, max: 140, step: 1, label: 'ទំហំជ័រលុប', shortLabel: 'ជ័រលុប' },
  shape: { min: 1, max: 40, step: 1, label: 'ទំហំបន្ទាត់/រូប', shortLabel: 'បន្ទាត់' },
};

export function resolveToolSizeKey(tool: PenToolType): ToolSizeKey {
  if (tool === 'pen') return 'pen';
  if (tool === 'pencil') return 'pencil';
  if (tool === 'highlighter') return 'highlighter';
  if (tool === 'eraser') return 'eraser';
  if (
    tool === 'line' ||
    tool === 'dashed' ||
    tool === 'arrow' ||
    tool === 'rect' ||
    tool === 'compass' ||
    tool === 'parabola'
  ) {
    return 'shape';
  }
  return 'pen';
}

export function clampToolSize(key: ToolSizeKey, value: number): number {
  const meta = TOOL_SIZE_META[key];
  if (!Number.isFinite(value)) return DEFAULT_TOOL_SIZES[key];
  return Math.max(meta.min, Math.min(meta.max, Math.round(value)));
}

export function computeActualToolStrokeWidth(
  tool: PenToolType,
  rawSize: number,
  pointerType: string,
  pressure: number
): number {
  const key = resolveToolSizeKey(tool);
  const clamped = clampToolSize(key, rawSize);
  if (tool === 'pen') {
    const safePressure = pressure > 0 ? Math.min(1, pressure) : 0.5;
    const pressureFactor = pointerType === 'pen' ? 0.45 + safePressure * 1.1 : 1;
    return Math.round(clamped * pressureFactor * 10) / 10;
  }
  return clamped;
}

function expandBounds(
  current: SelectionBounds | null,
  x: number,
  y: number,
  pad = 0
): SelectionBounds {
  const x0 = x - pad;
  const y0 = y - pad;
  const x1 = x + pad;
  const y1 = y + pad;
  if (!current) {
    return { minX: x0, minY: y0, maxX: x1, maxY: y1 };
  }
  return {
    minX: Math.min(current.minX, x0),
    minY: Math.min(current.minY, y0),
    maxX: Math.max(current.maxX, x1),
    maxY: Math.max(current.maxY, y1),
  };
}

function mergeBounds(
  a: SelectionBounds | null,
  b: SelectionBounds | null
): SelectionBounds | null {
  if (!a) return b;
  if (!b) return a;
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function isPointInPolygon(pt: Point2D, polygon: Point2D[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x;
    const yi = polygon[i].y;
    const xj = polygon[j].x;
    const yj = polygon[j].y;

    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function computePolygonBounds(polygon: Point2D[]): SelectionBounds | null {
  if (polygon.length === 0) return null;
  let bounds: SelectionBounds | null = null;
  for (let i = 0; i < polygon.length; i += 1) {
    bounds = expandBounds(bounds, polygon[i].x, polygon[i].y);
  }
  return bounds;
}

export function computeVectorInkOpBounds(op: VectorInkOp): SelectionBounds | null {
  if (op.kind === 'freehand') {
    if (op.tool === 'eraser') return null;
    const halfW = Math.max(1, op.baseWidth * 0.5);
    let bounds: SelectionBounds | null = null;
    for (const seg of op.segments) {
      for (const pt of seg.points) {
        bounds = expandBounds(bounds, pt.x, pt.y, Math.max(halfW, (pt.w ?? op.baseWidth) * 0.5));
      }
    }
    return bounds;
  }

  if (op.kind === 'highlighter') {
    const halfW = Math.max(2, op.width * 0.5);
    let bounds: SelectionBounds | null = null;
    for (const poly of op.segments) {
      for (const pt of poly) {
        bounds = expandBounds(bounds, pt.x, pt.y, halfW);
      }
    }
    return bounds;
  }

  if (op.kind === 'smart-shape') {
    const halfW = Math.max(1, op.width * 0.5);
    let bounds: SelectionBounds | null = null;
    if (op.shapeType === 'line') {
      for (const pt of op.points) {
        bounds = expandBounds(bounds, pt.x, pt.y, halfW);
      }
      return bounds;
    }
    bounds = expandBounds(bounds, op.bounds.x, op.bounds.y, halfW);
    bounds = expandBounds(
      bounds,
      op.bounds.x + op.bounds.width,
      op.bounds.y + op.bounds.height,
      halfW
    );
    for (const pt of op.points) {
      bounds = expandBounds(bounds, pt.x, pt.y, halfW);
    }
    return bounds;
  }

  const halfW = Math.max(1, op.width * 0.5);
  if (op.tool === 'compass') {
    const radius = Math.hypot(op.to.x - op.from.x, op.to.y - op.from.y);
    return {
      minX: op.from.x - radius - halfW,
      minY: op.from.y - radius - halfW,
      maxX: op.from.x + radius + halfW,
      maxY: op.from.y + radius + halfW,
    };
  }
  if (op.tool === 'parabola') {
    const dx = op.to.x - op.from.x;
    const span = Math.abs(dx) * 1.3;
    const a = Math.abs(dx) >= 2 ? (op.to.y - op.from.y) / (dx * dx) : 0;
    let bounds: SelectionBounds | null = null;
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const x = op.from.x - span + (span * 2 * i) / steps;
      const y = op.from.y + a * (x - op.from.x) * (x - op.from.x);
      bounds = expandBounds(bounds, x, y, halfW);
    }
    return bounds;
  }

  let bounds: SelectionBounds | null = null;
  bounds = expandBounds(bounds, op.from.x, op.from.y, halfW);
  bounds = expandBounds(bounds, op.to.x, op.to.y, halfW);
  return bounds;
}

function sampleOpPoints(op: VectorInkOp): Point2D[] {
  const pts: Point2D[] = [];
  if (op.kind === 'freehand') {
    if (op.tool === 'eraser') return pts;
    for (const seg of op.segments) {
      const step = Math.max(1, Math.floor(seg.points.length / 20));
      for (let i = 0; i < seg.points.length; i += step) {
        pts.push({ x: seg.points[i].x, y: seg.points[i].y });
      }
      if (seg.points.length > 0) {
        const last = seg.points[seg.points.length - 1];
        pts.push({ x: last.x, y: last.y });
      }
    }
    return pts;
  }

  if (op.kind === 'highlighter') {
    for (const poly of op.segments) {
      const step = Math.max(1, Math.floor(poly.length / 16));
      for (let i = 0; i < poly.length; i += step) {
        pts.push({ x: poly[i].x, y: poly[i].y });
      }
    }
    return pts;
  }

  if (op.kind === 'smart-shape') {
    const { x, y, width, height } = op.bounds;
    pts.push({ x: x + width * 0.5, y: y + height * 0.5 });
    const step = Math.max(1, Math.floor(op.points.length / 18));
    for (let i = 0; i < op.points.length; i += step) {
      pts.push({ x: op.points[i].x, y: op.points[i].y });
    }
    if (op.shapeType !== 'line') {
      pts.push(
        { x, y },
        { x: x + width, y },
        { x: x + width, y: y + height },
        { x, y: y + height }
      );
    } else if (op.points.length >= 2) {
      pts.push({
        x: (op.points[0].x + op.points[op.points.length - 1].x) * 0.5,
        y: (op.points[0].y + op.points[op.points.length - 1].y) * 0.5,
      });
    }
    return pts;
  }

  pts.push(
    { x: op.from.x, y: op.from.y },
    { x: op.to.x, y: op.to.y },
    { x: (op.from.x + op.to.x) * 0.5, y: (op.from.y + op.to.y) * 0.5 }
  );
  if (op.tool === 'compass') {
    const r = Math.hypot(op.to.x - op.from.x, op.to.y - op.from.y);
    for (let i = 0; i < 8; i += 1) {
      const a = (i * Math.PI * 2) / 8;
      pts.push({ x: op.from.x + Math.cos(a) * r, y: op.from.y + Math.sin(a) * r });
    }
  } else if (op.tool === 'rect') {
    pts.push(
      { x: op.from.x, y: op.to.y },
      { x: op.to.x, y: op.from.y }
    );
  }
  return pts;
}

export function selectVectorOpIndicesInLasso(
  ops: VectorInkOp[],
  lassoPolygon: Point2D[]
): number[] {
  if (lassoPolygon.length < 3) return [];
  const lassoBounds = computePolygonBounds(lassoPolygon);
  if (!lassoBounds) return [];

  const selected: number[] = [];
  for (let i = 0; i < ops.length; i += 1) {
    const op = ops[i];
    const bounds = computeVectorInkOpBounds(op);
    if (!bounds) continue;
    if (
      bounds.maxX < lassoBounds.minX ||
      bounds.minX > lassoBounds.maxX ||
      bounds.maxY < lassoBounds.minY ||
      bounds.minY > lassoBounds.maxY
    ) {
      continue;
    }

    const samples = sampleOpPoints(op);
    if (samples.length === 0) continue;

    let insideCount = 0;
    for (const pt of samples) {
      if (isPointInPolygon(pt, lassoPolygon)) insideCount += 1;
    }
    const center = {
      x: (bounds.minX + bounds.maxX) * 0.5,
      y: (bounds.minY + bounds.maxY) * 0.5,
    };
    if (isPointInPolygon(center, lassoPolygon) || insideCount / samples.length >= 0.35) {
      selected.push(i);
    }
  }
  return selected;
}

export function computePaperElementBounds(el: PaperElement): SelectionBounds {
  const estHeight =
    el.type === 'table'
      ? Math.max(80, el.rows * (el.fontSize + 18))
      : el.height;
  return {
    minX: el.x,
    minY: el.y,
    maxX: el.x + el.width,
    maxY: el.y + estHeight,
  };
}

export function selectElementIdsInLasso(
  elements: PaperElement[],
  lassoPolygon: Point2D[]
): string[] {
  if (lassoPolygon.length < 3) return [];
  const lassoBounds = computePolygonBounds(lassoPolygon);
  if (!lassoBounds) return [];

  const ids: string[] = [];
  for (const el of elements) {
    const b = computePaperElementBounds(el);
    if (
      b.maxX < lassoBounds.minX ||
      b.minX > lassoBounds.maxX ||
      b.maxY < lassoBounds.minY ||
      b.minY > lassoBounds.maxY
    ) {
      continue;
    }
    const cx = (b.minX + b.maxX) * 0.5;
    const cy = (b.minY + b.maxY) * 0.5;
    const testPts: Point2D[] = [
      { x: cx, y: cy },
      { x: b.minX, y: b.minY },
      { x: b.maxX, y: b.minY },
      { x: b.maxX, y: b.maxY },
      { x: b.minX, y: b.maxY },
    ];
    if (
      isPointInPolygon({ x: cx, y: cy }, lassoPolygon) ||
      testPts.some((p) => isPointInPolygon(p, lassoPolygon))
    ) {
      ids.push(el.id);
    }
  }
  return ids;
}

export function expandSelectionWithGroups(
  ops: VectorInkOp[],
  initialOpIndices: number[],
  elements: PaperElement[],
  initialElementIds: string[]
): { opIndices: number[]; elementIds: string[] } {
  const groupIds = new Set<string>();
  for (const idx of initialOpIndices) {
    const g = ops[idx]?.groupId;
    if (g) groupIds.add(g);
  }
  const initElSet = new Set(initialElementIds);
  for (const el of elements) {
    if (initElSet.has(el.id) && el.groupId) {
      groupIds.add(el.groupId);
    }
  }

  if (groupIds.size === 0) {
    return { opIndices: [...initialOpIndices], elementIds: [...initialElementIds] };
  }

  const opSet = new Set(initialOpIndices);
  for (let i = 0; i < ops.length; i += 1) {
    const g = ops[i].groupId;
    if (g && groupIds.has(g)) opSet.add(i);
  }

  const elSet = new Set(initialElementIds);
  for (const el of elements) {
    if (el.groupId && groupIds.has(el.groupId)) elSet.add(el.id);
  }

  return {
    opIndices: Array.from(opSet).sort((a, b) => a - b),
    elementIds: elements.filter((el) => elSet.has(el.id)).map((el) => el.id),
  };
}

export function hasGroupedItemInSelection(
  ops: VectorInkOp[],
  opIndices: number[],
  elements: PaperElement[],
  elementIds: string[]
): boolean {
  for (const idx of opIndices) {
    if (ops[idx]?.groupId) return true;
  }
  const idSet = new Set(elementIds);
  for (const el of elements) {
    if (idSet.has(el.id) && el.groupId) return true;
  }
  return false;
}

export function groupSelectedItems(
  ops: VectorInkOp[],
  opIndices: number[],
  elements: PaperElement[],
  elementIds: string[],
  groupId: string
): { nextOps: VectorInkOp[]; nextElements: PaperElement[] } {
  const opSet = new Set(opIndices);
  const elSet = new Set(elementIds);
  return {
    nextOps: ops.map((op, idx) => (opSet.has(idx) ? { ...op, groupId } : op)),
    nextElements: elements.map((el) => (elSet.has(el.id) ? { ...el, groupId } : el)),
  };
}

export function ungroupSelectedItems(
  ops: VectorInkOp[],
  opIndices: number[],
  elements: PaperElement[],
  elementIds: string[]
): { nextOps: VectorInkOp[]; nextElements: PaperElement[] } {
  const targetGroups = new Set<string>();
  for (const idx of opIndices) {
    const g = ops[idx]?.groupId;
    if (g) targetGroups.add(g);
  }
  const elSet = new Set(elementIds);
  for (const el of elements) {
    if (elSet.has(el.id) && el.groupId) targetGroups.add(el.groupId);
  }
  const opSet = new Set(opIndices);

  return {
    nextOps: ops.map((op, idx) => {
      if (opSet.has(idx) || (op.groupId && targetGroups.has(op.groupId))) {
        const copy = { ...op };
        delete copy.groupId;
        return copy;
      }
      return op;
    }),
    nextElements: elements.map((el) => {
      if (elSet.has(el.id) || (el.groupId && targetGroups.has(el.groupId))) {
        const copy = { ...el };
        delete copy.groupId;
        return copy;
      }
      return el;
    }),
  };
}

export function reorderVectorInkOps(
  ops: VectorInkOp[],
  opIndices: number[],
  action: LayerOrderAction
): { nextOps: VectorInkOp[]; nextIndices: number[] } {
  if (ops.length <= 1 || opIndices.length === 0) {
    return { nextOps: [...ops], nextIndices: [...opIndices] };
  }
  const selectedSet = new Set(opIndices.filter((i) => i >= 0 && i < ops.length));
  if (selectedSet.size === 0 || selectedSet.size === ops.length) {
    return { nextOps: [...ops], nextIndices: Array.from(selectedSet).sort((a, b) => a - b) };
  }

  // Track original index identity so we return updated selected indices cleanly
  const tagged = ops.map((op, idx) => ({ op, selected: selectedSet.has(idx) }));

  if (action === 'front') {
    const rest = tagged.filter((t) => !t.selected);
    const picked = tagged.filter((t) => t.selected);
    const merged = [...rest, ...picked];
    return {
      nextOps: merged.map((t) => t.op),
      nextIndices: merged.flatMap((t, i) => (t.selected ? [i] : [])),
    };
  }

  if (action === 'back') {
    const picked = tagged.filter((t) => t.selected);
    const rest = tagged.filter((t) => !t.selected);
    const merged = [...picked, ...rest];
    return {
      nextOps: merged.map((t) => t.op),
      nextIndices: merged.flatMap((t, i) => (t.selected ? [i] : [])),
    };
  }

  if (action === 'forward') {
    const arr = [...tagged];
    for (let i = arr.length - 2; i >= 0; i -= 1) {
      if (arr[i].selected && !arr[i + 1].selected) {
        const tmp = arr[i];
        arr[i] = arr[i + 1];
        arr[i + 1] = tmp;
      }
    }
    return {
      nextOps: arr.map((t) => t.op),
      nextIndices: arr.flatMap((t, i) => (t.selected ? [i] : [])),
    };
  }

  // backward
  const arr = [...tagged];
  for (let i = 1; i < arr.length; i += 1) {
    if (arr[i].selected && !arr[i - 1].selected) {
      const tmp = arr[i];
      arr[i] = arr[i - 1];
      arr[i - 1] = tmp;
    }
  }
  return {
    nextOps: arr.map((t) => t.op),
    nextIndices: arr.flatMap((t, i) => (t.selected ? [i] : [])),
  };
}

export function reorderPaperElements(
  elements: PaperElement[],
  elementIds: string[],
  action: LayerOrderAction
): PaperElement[] {
  if (elements.length <= 1 || elementIds.length === 0) return [...elements];
  const selectedSet = new Set(elementIds);
  const idxs = elements.flatMap((el, i) => (selectedSet.has(el.id) ? [i] : []));
  if (idxs.length === 0 || idxs.length === elements.length) return [...elements];

  if (action === 'front') {
    return [
      ...elements.filter((el) => !selectedSet.has(el.id)),
      ...elements.filter((el) => selectedSet.has(el.id)),
    ];
  }
  if (action === 'back') {
    return [
      ...elements.filter((el) => selectedSet.has(el.id)),
      ...elements.filter((el) => !selectedSet.has(el.id)),
    ];
  }
  const arr = [...elements];
  if (action === 'forward') {
    for (let i = arr.length - 2; i >= 0; i -= 1) {
      if (selectedSet.has(arr[i].id) && !selectedSet.has(arr[i + 1].id)) {
        const tmp = arr[i];
        arr[i] = arr[i + 1];
        arr[i + 1] = tmp;
      }
    }
    return arr;
  }
  for (let i = 1; i < arr.length; i += 1) {
    if (selectedSet.has(arr[i].id) && !selectedSet.has(arr[i - 1].id)) {
      const tmp = arr[i];
      arr[i] = arr[i - 1];
      arr[i - 1] = tmp;
    }
  }
  return arr;
}

export function describeVectorInkOpLabel(op: VectorInkOp): string {
  if (op.kind === 'smart-shape') {
    return getSmartShapeLabel(op.shapeType);
  }
  if (op.kind === 'highlighter') return 'ហាយឡាយ';
  if (op.kind === 'freehand') {
    if (op.tool === 'pencil') return 'គំនូសខ្មៅដៃ';
    if (op.tool === 'eraser') return 'ជ័រលុប';
    return 'គំនូសប៊ិក';
  }
  if (op.tool === 'line') return 'បន្ទាត់ត្រង់';
  if (op.tool === 'dashed') return 'បន្ទាត់ដាច់ៗ';
  if (op.tool === 'arrow') return 'ព្រួញ';
  if (op.tool === 'rect') return 'ប្រអប់ចតុកោណ';
  if (op.tool === 'compass') return 'រង្វង់ដែកឈាន';
  return 'ប៉ារ៉ាបូល';
}

export function describePaperElementLabel(el: PaperElement): string {
  if (el.type === 'textbox') {
    const clean = el.text.trim().slice(0, 18);
    return clean ? `អក្សរ៖ ${clean}` : 'ប្រអប់អក្សរ';
  }
  if (el.type === 'table') return `តារាង ${el.rows}×${el.cols}`;
  return 'រូបភាព';
}

export function computeCombinedSelectionBounds(
  ops: VectorInkOp[],
  opIndices: number[],
  elements: PaperElement[],
  elementIds: string[],
  pad = 8
): SelectionBounds | null {
  let combined: SelectionBounds | null = null;
  for (const idx of opIndices) {
    const op = ops[idx];
    if (!op) continue;
    combined = mergeBounds(combined, computeVectorInkOpBounds(op));
  }
  if (elementIds.length > 0) {
    const idSet = new Set(elementIds);
    for (const el of elements) {
      if (idSet.has(el.id)) {
        combined = mergeBounds(combined, computePaperElementBounds(el));
      }
    }
  }
  if (!combined) return null;
  return {
    minX: combined.minX - pad,
    minY: combined.minY - pad,
    maxX: combined.maxX + pad,
    maxY: combined.maxY + pad,
  };
}

export function isPointInsideBounds(
  pt: Point2D,
  bounds: SelectionBounds | null,
  pad = 8
): boolean {
  if (!bounds) return false;
  return (
    pt.x >= bounds.minX - pad &&
    pt.x <= bounds.maxX + pad &&
    pt.y >= bounds.minY - pad &&
    pt.y <= bounds.maxY + pad
  );
}

export function isPointOnResizeHandle(
  pt: Point2D,
  bounds: SelectionBounds | null,
  radius = 18
): boolean {
  if (!bounds) return false;
  return Math.hypot(pt.x - bounds.maxX, pt.y - bounds.maxY) <= radius;
}

function translateClipSnapshots(
  clips: RulerClipPolygonSnapshot[] | undefined,
  dx: number,
  dy: number
): RulerClipPolygonSnapshot[] | undefined {
  if (!clips) return undefined;
  return clips.map((c) => ({
    outer: c.outer.map((p) => ({ x: p.x + dx, y: p.y + dy })),
    cutouts: c.cutouts.map((hole) => hole.map((p) => ({ x: p.x + dx, y: p.y + dy }))),
  }));
}

export function translateVectorInkOp(
  op: VectorInkOp,
  dx: number,
  dy: number
): VectorInkOp {
  if (op.kind === 'freehand') {
    return {
      ...op,
      segments: op.segments.map((seg) => ({
        mode: seg.mode,
        points: seg.points.map((p) => ({
          x: p.x + dx,
          y: p.y + dy,
          ...(p.w !== undefined ? { w: p.w } : {}),
        })),
      })),
      clips: translateClipSnapshots(op.clips, dx, dy),
    };
  }
  if (op.kind === 'highlighter') {
    return {
      ...op,
      segments: op.segments.map((poly) =>
        poly.map((p) => ({ x: p.x + dx, y: p.y + dy }))
      ),
      clips: translateClipSnapshots(op.clips, dx, dy),
    };
  }
  if (op.kind === 'smart-shape') {
    return {
      ...op,
      points: op.points.map((p) => ({ x: p.x + dx, y: p.y + dy })),
      bounds: {
        ...op.bounds,
        x: op.bounds.x + dx,
        y: op.bounds.y + dy,
      },
      clips: translateClipSnapshots(op.clips, dx, dy),
    };
  }
  return {
    ...op,
    from: { x: op.from.x + dx, y: op.from.y + dy },
    to: { x: op.to.x + dx, y: op.to.y + dy },
    clips: translateClipSnapshots(op.clips, dx, dy),
  };
}

export function scaleVectorInkOp(
  op: VectorInkOp,
  anchor: Point2D,
  sx: number,
  sy: number
): VectorInkOp {
  const safeSx = Math.max(0.15, Math.min(8, sx));
  const safeSy = Math.max(0.15, Math.min(8, sy));
  const strokeScale = (safeSx + safeSy) * 0.5;
  const mapX = (x: number) => anchor.x + (x - anchor.x) * safeSx;
  const mapY = (y: number) => anchor.y + (y - anchor.y) * safeSy;

  if (op.kind === 'freehand') {
    return {
      ...op,
      baseWidth: Math.max(1, Math.round(op.baseWidth * strokeScale * 10) / 10),
      segments: op.segments.map((seg) => ({
        mode: seg.mode,
        points: seg.points.map((p) => ({
          x: mapX(p.x),
          y: mapY(p.y),
          ...(p.w !== undefined ? { w: Math.max(1, Math.round(p.w * strokeScale * 10) / 10) } : {}),
        })),
      })),
    };
  }
  if (op.kind === 'highlighter') {
    return {
      ...op,
      width: Math.max(2, Math.round(op.width * strokeScale * 10) / 10),
      segments: op.segments.map((poly) => poly.map((p) => ({ x: mapX(p.x), y: mapY(p.y) }))),
    };
  }
  if (op.kind === 'smart-shape') {
    return {
      ...op,
      points: op.points.map((p) => ({ x: mapX(p.x), y: mapY(p.y) })),
      bounds: {
        ...op.bounds,
        x: mapX(op.bounds.x),
        y: mapY(op.bounds.y),
        width: Math.max(8, op.bounds.width * safeSx),
        height: Math.max(8, op.bounds.height * safeSy),
      },
    };
  }
  return {
    ...op,
    from: { x: mapX(op.from.x), y: mapY(op.from.y) },
    to: { x: mapX(op.to.x), y: mapY(op.to.y) },
  };
}

export function translatePaperElement(
  el: PaperElement,
  dx: number,
  dy: number
): PaperElement {
  return {
    ...el,
    x: el.x + dx,
    y: el.y + dy,
  };
}

export function scalePaperElement(
  el: PaperElement,
  anchor: Point2D,
  sx: number,
  sy: number
): PaperElement {
  const safeSx = Math.max(0.2, Math.min(8, sx));
  const safeSy = Math.max(0.2, Math.min(8, sy));
  const nx = anchor.x + (el.x - anchor.x) * safeSx;
  const ny = anchor.y + (el.y - anchor.y) * safeSy;
  if (el.type === 'table') {
    return {
      ...el,
      x: nx,
      y: ny,
      width: Math.max(80, Math.round(el.width * safeSx)),
    };
  }
  return {
    ...el,
    x: nx,
    y: ny,
    width: Math.max(40, Math.round(el.width * safeSx)),
    height: Math.max(24, Math.round(el.height * safeSy)),
  };
}

export function duplicateSelectedVectorInkOps(
  ops: VectorInkOp[],
  opIndices: number[],
  offset: Point2D = { x: 24, y: 24 }
): { nextOps: VectorInkOp[]; newIndices: number[] } {
  const nextOps = [...ops];
  const newIndices: number[] = [];
  for (const idx of opIndices) {
    const src = ops[idx];
    if (!src) continue;
    const copy = translateVectorInkOp(src, offset.x, offset.y);
    delete copy.groupId;
    nextOps.push(copy);
    newIndices.push(nextOps.length - 1);
  }
  return { nextOps, newIndices };
}

export function removeSelectedVectorInkOps(
  ops: VectorInkOp[],
  opIndices: number[]
): VectorInkOp[] {
  const removeSet = new Set(opIndices);
  return ops.filter((_, idx) => !removeSet.has(idx));
}
