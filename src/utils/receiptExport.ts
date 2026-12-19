import { Transaction, TxStatus } from '../types/vtu';
import { formatDateTime, formatNaira } from './format';

/**
 * Generates a crisp PNG receipt image using HTML5 Canvas and either opens the
 * native share sheet (when supported) or downloads the receipt PNG directly.
 */
export async function shareOrDownloadReceiptPng(tx: Transaction): Promise<'shared' | 'downloaded'> {
  const canvas = document.createElement('canvas');
  const width = 760;
  const height = tx.token || tx.eduPin ? 980 : 880;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas');
  }

  // Outer background
  ctx.fillStyle = '#F5F7FA';
  ctx.fillRect(0, 0, width, height);

  // Main card
  const cardX = 36;
  const cardY = 36;
  const cardW = width - 72;
  const cardH = height - 72;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28, '#FFFFFF', '#E2E8F0');

  // Header band
  ctx.fillStyle = '#0B1F4B';
  drawTopRoundedRect(ctx, cardX, cardY, cardW, 132, 28);
  ctx.fill();

  // Brand title
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Babadata', cardX + 36, cardY + 58);

  ctx.fillStyle = '#93C5FD';
  ctx.font = '500 16px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Transaction Receipt', cardX + 36, cardY + 88);

  // Status text on right
  const statusColor =
    tx.status === TxStatus.SUCCESS
      ? '#4ADE80'
      : tx.status === TxStatus.PENDING
        ? '#FBBF24'
        : '#F87171';
  const statusLabel =
    tx.status === TxStatus.SUCCESS
      ? 'SUCCESSFUL'
      : tx.status === TxStatus.PENDING
        ? 'PENDING'
        : 'FAILED';
  ctx.fillStyle = statusColor;
  ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(statusLabel, cardX + cardW - 36, cardY + 72);
  ctx.textAlign = 'left';

  // Amount block
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(formatNaira(tx.amount), width / 2, cardY + 214);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(tx.title, width / 2, cardY + 248);
  ctx.textAlign = 'left';

  // Divider
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(cardX + 32, cardY + 286);
  ctx.lineTo(cardX + cardW - 32, cardY + 286);
  ctx.stroke();
  ctx.setLineDash([]);

  // Rows
  const rows: Array<[string, string]> = [
    ['Service', tx.providerLabel],
    ['Recipient', tx.recipient],
  ];
  if (tx.customerName) rows.push(['Customer Name', tx.customerName]);
  if (tx.units) rows.push(['Energy Units', tx.units]);
  rows.push(['Payment Method', tx.paymentMethod]);
  rows.push(['Fee', formatNaira(tx.fee)]);
  rows.push(['Reference', tx.reference]);
  rows.push(['Date & Time', formatDateTime(tx.createdAt)]);

  let y = cardY + 340;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = '500 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(label, cardX + 36, y);

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(value, cardX + cardW - 36, y);
    ctx.textAlign = 'left';
    y += 46;
  }

  // Token or Education PIN highlight
  if (tx.token || tx.eduPin) {
    const tokenText = tx.token || tx.eduPin || '';
    const tokenLabel = tx.token ? 'ELECTRICITY TOKEN' : 'EXAMINATION PIN';
    drawRoundedRect(ctx, cardX + 36, y + 8, cardW - 72, 86, 16, '#EFF6FF', '#BFDBFE');
    ctx.fillStyle = '#1D4ED8';
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(tokenLabel, width / 2, y + 36);
    ctx.fillStyle = '#0B1F4B';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText(tokenText, width / 2, y + 70);
    ctx.textAlign = 'left';
  }

  // Footer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Babadata never asks for your PIN or password · support@babadata.ng', width / 2, cardY + cardH - 34);
  ctx.textAlign = 'left';

  const blob: Blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not export image'))), 'image/png');
  });

  const file = new File([blob], `Babadata-Receipt-${tx.reference}.png`, { type: 'image/png' });

  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: `Babadata Receipt - ${tx.reference}`,
        text: `${tx.title} (${formatNaira(tx.amount)}) - ${statusLabel}`,
        files: [file],
      });
      return 'shared';
    } catch {
      // Fall back to direct file download if share dialog is cancelled or unsupported
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Babadata-Receipt-${tx.reference}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return 'downloaded';
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function drawTopRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
