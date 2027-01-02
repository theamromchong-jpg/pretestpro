import { jsPDF } from 'jspdf';
import {
  COMPETITION_TRACKS,
  type CompetitionAwardRecord,
  getAwardToneClasses,
} from './competitionEngine';

/**
 * Formats an epoch timestamp into a clean Khmer-readable certificate date string.
 */
function formatCertificateDate(ms: number): string {
  try {
    return new Date(ms).toLocaleDateString('km-KH', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date(ms).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}

function formatDurationShort(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m} នាទី ${s} វិនាទី`;
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const clean = text.trim();
  if (!clean) return [''];
  if (ctx.measureText(clean).width <= maxWidth) return [clean];

  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

/**
 * Draws a high-resolution A4 Landscape award certificate directly on Canvas
 * using native browser Khmer font shaping so ligatures and subscripts render cleanly.
 */
export function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  award: CompetitionAwardRecord,
  customRecipientName?: string
): void {
  const W = 1600;
  const H = 1131; // A4 landscape ratio (1.414)
  canvas.width = W;
  canvas.height = H;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const tone = getAwardToneClasses(award.awardTier);
  const trackMeta = COMPETITION_TRACKS[award.track];
  const recipient = (customRecipientName ?? award.recipientName).trim() || 'អ្នកសិក្សាឆ្នើម';

  // Background paper gradient
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#FFFDF7');
  bgGrad.addColorStop(0.5, '#FFFFFF');
  bgGrad.addColorStop(1, '#F8FAFC');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle corner radial wash
  const glow = ctx.createRadialGradient(W / 2, H * 0.3, 40, W / 2, H * 0.3, 650);
  glow.addColorStop(0, `${tone.secondaryHex}1A`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Double ornate frame
  ctx.strokeStyle = tone.accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  ctx.strokeStyle = tone.secondaryHex;
  ctx.lineWidth = 3;
  ctx.strokeRect(58, 58, W - 116, H - 116);

  // Corner diamonds
  const corners: [number, number][] = [
    [58, 58],
    [W - 58, 58],
    [58, H - 58],
    [W - 58, H - 58],
  ];
  ctx.fillStyle = tone.accentHex;
  for (const [cx, cy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-10, -10, 20, 20);
    ctx.restore();
  }

  // Emblem seal circle at top center
  const sealX = W / 2;
  const sealY = 172;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 54, 0, Math.PI * 2);
  ctx.fillStyle = `${tone.secondaryHex}22`;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = tone.accentHex;
  ctx.stroke();

  // Inner star emblem inside seal
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const r = i % 2 === 0 ? 28 : 12;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    const px = sealX + Math.cos(angle) * r;
    const py = sealY + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = tone.accentHex;
  ctx.fill();

  // Title header
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = tone.accentHex;
  ctx.font = 'bold 58px "Khmer OS Muol Light", "Moul", "Kantumruy Pro", serif';
  ctx.fillText('បណ្ណសរសើរកិត្តិយស', W / 2, 286);

  ctx.fillStyle = '#475569';
  ctx.font = '600 28px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText(trackMeta.title, W / 2, 348);

  // Decorative divider
  ctx.strokeStyle = tone.secondaryHex;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 220, 386);
  ctx.lineTo(W / 2 + 220, 386);
  ctx.stroke();

  // Intro line
  ctx.fillStyle = '#64748B';
  ctx.font = '500 26px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText('សូមប្រគល់ជូន', W / 2, 438);

  // Recipient name (hero element)
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 62px "Khmer OS Muol Light", "Kantumruy Pro", "Battambang", sans-serif';
  const nameLines = wrapTextLines(ctx, recipient, W - 320, 1);
  ctx.fillText(nameLines[0], W / 2, 518);

  // Name underline
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 360, 566);
  ctx.lineTo(W / 2 + 360, 566);
  ctx.stroke();

  // Achievement citation
  ctx.fillStyle = '#334155';
  ctx.font = '500 28px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText('ដែលបានប្រឡងបញ្ចប់ដោយជោគជ័យឆ្លងកាត់ទាំង ៤ វគ្គ នៅក្នុង', W / 2, 622);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 34px "Kantumruy Pro", "Battambang", sans-serif';
  const titleLines = wrapTextLines(ctx, award.competitionTitle, W - 280, 2);
  titleLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, 676 + i * 44);
  });

  // Award banner line
  const awardY = titleLines.length > 1 ? 788 : 762;
  ctx.fillStyle = `${tone.secondaryHex}1F`;
  ctx.strokeStyle = tone.accentHex;
  ctx.lineWidth = 3;
  const boxW = 680;
  const boxH = 88;
  ctx.beginPath();
  ctx.roundRect(W / 2 - boxW / 2, awardY - boxH / 2, boxW, boxH, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = tone.accentHex;
  ctx.font = '700 42px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText(`ទទួលបាន៖ ${award.awardLabel}`, W / 2, awardY + 2);

  // Metrics strip (unboxed quiet metadata with separators)
  ctx.fillStyle = '#475569';
  ctx.font = '600 24px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText(
    `ពិន្ទុមធ្យម ${award.overallPercentage}%   ·   រយៈពេលសរុប ${formatDurationShort(award.totalDurationSec)}`,
    W / 2,
    878
  );

  // Round scores breakdown
  const r = award.roundScores;
  ctx.fillStyle = '#64748B';
  ctx.font = '500 20px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText(
    `វគ្គជម្រុះ ${r[0] ?? 0}%   ·   ៨ នាក់ចុងក្រោយ ${r[1] ?? 0}%   ·   ពាក់កណ្តាលផ្តាច់ព្រ័ត្រ ${r[2] ?? 0}%   ·   ផ្តាច់ព្រ័ត្រ ${r[3] ?? 0}%`,
    W / 2,
    920
  );

  // Footer left: date & code
  ctx.textAlign = 'left';
  ctx.fillStyle = '#475569';
  ctx.font = '500 22px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText(`កាលបរិច្ឆេទ៖ ${formatCertificateDate(award.awardedAtMs)}`, 110, 1002);
  ctx.fillStyle = '#64748B';
  ctx.font = '600 19px monospace';
  ctx.fillText(`លេខកូដ៖ ${award.certificateCode}`, 110, 1036);

  // Footer right: brand signature line
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0F172A';
  ctx.font = '700 24px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText('ប្រព័ន្ធត្រៀមប្រឡងឆ្លាតវៃ', W - 110, 1002);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 19px "Kantumruy Pro", "Battambang", sans-serif';
  ctx.fillText('Smart Exam Prep Official Certificate', W - 110, 1036);
}

function buildSafeCertificateFilename(award: CompetitionAwardRecord, ext: 'png' | 'pdf'): string {
  const safeCode = award.certificateCode.replace(/[^a-zA-Z0-9_-]/g, '');
  return `certificate-${safeCode || 'award'}.${ext}`;
}

export async function downloadCertificatePng(
  award: CompetitionAwardRecord,
  customRecipientName?: string
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const canvas = document.createElement('canvas');
  renderCertificateToCanvas(canvas, award, customRecipientName);
  const dataUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = buildSafeCertificateFilename(award, 'png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function downloadCertificatePdf(
  award: CompetitionAwardRecord,
  customRecipientName?: string
): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }
  const canvas = document.createElement('canvas');
  renderCertificateToCanvas(canvas, award, customRecipientName);
  const dataUrl = canvas.toDataURL('image/png');
  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  pdf.addImage(dataUrl, 'PNG', 0, 0, 297, 210, undefined, 'FAST');
  pdf.save(buildSafeCertificateFilename(award, 'pdf'));
}
