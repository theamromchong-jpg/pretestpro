import type {
  PaperBackgroundConfig,
  PaperBackgroundPresetId,
} from '../types/exam';

export interface PaperBackgroundPreset {
  id: PaperBackgroundPresetId;
  label: string;
  colors: string[];
  angleDeg: number;
  isDark?: boolean;
}

export const DEFAULT_PAPER_BACKGROUND: PaperBackgroundConfig = {
  presetId: 'default',
  colors: ['#ffffff', '#f8fafc'],
  angleDeg: 135,
};

export const PAPER_BACKGROUND_PRESETS: PaperBackgroundPreset[] = [
  {
    id: 'default',
    label: 'សធម្មតា',
    colors: ['#ffffff', '#f8fafc'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'pastel-sunset',
    label: 'ថ្ងៃលិចផ្កាឈូក',
    colors: ['#ffe4e6', '#fde68a', '#fbcfe8'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'ocean-mint',
    label: 'សមុទ្រត្រជាក់',
    colors: ['#dbeafe', '#cffafe', '#d1fae5'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'aurora-dream',
    label: 'អ័ររ៉ូរ៉ាស្វាយ',
    colors: ['#e0e7ff', '#f3e8ff', '#fce7f3'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'warm-peach',
    label: 'មាសទឹកក្រូច',
    colors: ['#fef3c7', '#fed7aa', '#fecdd3'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'lavender-sky',
    label: 'ផ្កាឡាវេនឌ័រ',
    colors: ['#ede9fe', '#e0f2fe', '#fae8ff'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'emerald-breeze',
    label: 'បៃតងផ្ទៃមេឃ',
    colors: ['#dcfce7', '#ccfbf1', '#e0f2fe'],
    angleDeg: 135,
    isDark: false,
  },
  {
    id: 'rainbow-soft',
    label: 'ឥន្ទធនូចម្រុះ',
    colors: ['#ffe4e6', '#fef9c3', '#dcfce7', '#dbeafe', '#f3e8ff'],
    angleDeg: 125,
    isDark: false,
  },
  {
    id: 'royal-violet',
    label: 'ស្វាយខៀវចម្រុះ',
    colors: ['#312e81', '#7c3aed', '#0ea5e9'],
    angleDeg: 135,
    isDark: true,
  },
  {
    id: 'midnight-nebula',
    label: 'រាត្រីផ្កាយ',
    colors: ['#0f172a', '#312e81', '#581c87'],
    angleDeg: 135,
    isDark: true,
  },
];

export const PAPER_GRADIENT_ANGLES: { deg: number; label: string }[] = [
  { deg: 135, label: '↘ 135°' },
  { deg: 90, label: '→ 90°' },
  { deg: 180, label: '↓ 180°' },
  { deg: 45, label: '↗ 45°' },
];

const VALID_PRESET_IDS = new Set<PaperBackgroundPresetId>([
  ...PAPER_BACKGROUND_PRESETS.map((p) => p.id),
  'custom',
]);

export function sanitizeHexColor(raw: unknown, fallback = '#e0e7ff'): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function clampGradientAngle(angleDeg: unknown): number {
  const num = Number(angleDeg);
  if (!Number.isFinite(num)) return 135;
  const mod = ((Math.round(num) % 360) + 360) % 360;
  return mod;
}

export function sanitizePaperBackgroundConfig(
  raw: unknown
): PaperBackgroundConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_PAPER_BACKGROUND, colors: [...DEFAULT_PAPER_BACKGROUND.colors] };
  }
  const obj = raw as Record<string, unknown>;
  const presetId = VALID_PRESET_IDS.has(obj.presetId as PaperBackgroundPresetId)
    ? (obj.presetId as PaperBackgroundPresetId)
    : 'default';

  if (presetId === 'default') {
    return { ...DEFAULT_PAPER_BACKGROUND, colors: [...DEFAULT_PAPER_BACKGROUND.colors] };
  }

  const preset = PAPER_BACKGROUND_PRESETS.find((p) => p.id === presetId);
  const rawColors = Array.isArray(obj.colors) ? obj.colors : [];
  const sanitizedColors = rawColors
    .slice(0, 5)
    .map((c, idx) => sanitizeHexColor(c, preset?.colors[idx] || '#e0e7ff'));

  const colors =
    presetId === 'custom'
      ? sanitizedColors.length >= 2
        ? sanitizedColors
        : ['#ffe4e6', '#e0e7ff', '#d1fae5']
      : preset
        ? [...preset.colors]
        : sanitizedColors.length >= 2
          ? sanitizedColors
          : ['#ffe4e6', '#e0e7ff'];

  const angleDeg =
    obj.angleDeg !== undefined
      ? clampGradientAngle(obj.angleDeg)
      : preset?.angleDeg ?? 135;

  return {
    presetId,
    colors,
    angleDeg,
  };
}

export function createPresetBackgroundConfig(
  presetId: PaperBackgroundPresetId
): PaperBackgroundConfig {
  if (presetId === 'default') {
    return { ...DEFAULT_PAPER_BACKGROUND, colors: [...DEFAULT_PAPER_BACKGROUND.colors] };
  }
  const found = PAPER_BACKGROUND_PRESETS.find((p) => p.id === presetId);
  if (found) {
    return {
      presetId: found.id,
      colors: [...found.colors],
      angleDeg: found.angleDeg,
    };
  }
  return {
    presetId: 'custom',
    colors: ['#ffe4e6', '#e0e7ff', '#ccfbf1'],
    angleDeg: 135,
  };
}

export function resolvePaperBackgroundCss(
  config?: PaperBackgroundConfig | null
): string | null {
  if (!config || config.presetId === 'default') return null;
  const safe = sanitizePaperBackgroundConfig(config);
  if (safe.presetId === 'default' || safe.colors.length === 0) return null;
  if (safe.colors.length === 1) return safe.colors[0];
  const stops = safe.colors.map((c, i) => {
    const pct = Math.round((i / (safe.colors.length - 1)) * 100);
    return `${c} ${pct}%`;
  });
  return `linear-gradient(${safe.angleDeg}deg, ${stops.join(', ')})`;
}

export function hexLuminance(hex: string): number {
  const safe = sanitizeHexColor(hex, '#ffffff');
  const r = parseInt(safe.slice(1, 3), 16) / 255;
  const g = parseInt(safe.slice(3, 5), 16) / 255;
  const b = parseInt(safe.slice(5, 7), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function isPaperBackgroundDark(
  config?: PaperBackgroundConfig | null
): boolean {
  if (!config || config.presetId === 'default') return false;
  const safe = sanitizePaperBackgroundConfig(config);
  if (safe.presetId === 'default') return false;
  const preset = PAPER_BACKGROUND_PRESETS.find((p) => p.id === safe.presetId);
  if (preset && preset.isDark !== undefined) return preset.isDark;
  const avg =
    safe.colors.reduce((sum, c) => sum + hexLuminance(c), 0) /
    Math.max(1, safe.colors.length);
  return avg < 0.44;
}

export function drawPaperBackgroundGradientOnCtx(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  config?: PaperBackgroundConfig | null
): boolean {
  if (!config || config.presetId === 'default') return false;
  const safe = sanitizePaperBackgroundConfig(config);
  if (safe.presetId === 'default' || safe.colors.length === 0) return false;
  if (safe.colors.length === 1) {
    ctx.save();
    ctx.fillStyle = safe.colors[0];
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return true;
  }
  // CSS linear-gradient angle: 0deg = bottom->top, 90deg = left->right, 180deg = top->bottom
  const rad = ((safe.angleDeg - 90) * Math.PI) / 180;
  const halfLen =
    (Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
  const cx = width / 2;
  const cy = height / 2;
  const dx = Math.cos(rad) * halfLen;
  const dy = Math.sin(rad) * halfLen;

  const grad = ctx.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
  safe.colors.forEach((c, i) => {
    const offset = safe.colors.length === 1 ? 0 : i / (safe.colors.length - 1);
    grad.addColorStop(offset, c);
  });
  ctx.save();
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
  return true;
}

export function getPaperBackgroundLabel(
  config?: PaperBackgroundConfig | null
): string {
  if (!config || config.presetId === 'default') return 'សធម្មតា';
  if (config.presetId === 'custom') return 'ពណ៌លាយផ្ទាល់ខ្លួន';
  return (
    PAPER_BACKGROUND_PRESETS.find((p) => p.id === config.presetId)?.label ||
    'ពណ៌លាយចម្រុះ'
  );
}
