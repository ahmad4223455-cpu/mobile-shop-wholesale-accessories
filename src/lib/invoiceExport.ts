import { jsPDF } from 'jspdf';
import { ref, uploadBytes } from 'firebase/storage';
import { APP_BRAND } from './constants';
import { storage } from './firebase';
import { formatDateTime, formatPKR } from './format';
import { Invoice, InvoiceItem, PaperSize, PaymentRecord, Shop } from './types';

export type ExportReceiptPayload =
  | { type: 'invoice'; invoice: Invoice; items: InvoiceItem[]; isReprint?: boolean }
  | { type: 'payment'; payment: PaymentRecord };

export function sanitizeFilenameSegment(raw: string, maxLen = 40): string {
  return (raw || 'Customer')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, maxLen) || 'Customer';
}

export function buildExportFilename(
  payload: ExportReceiptPayload,
  ext: 'png' | 'jpg' | 'pdf',
): string {
  if (payload.type === 'invoice') {
    const inv = sanitizeFilenameSegment(payload.invoice.invoiceNumber, 30);
    const cust = sanitizeFilenameSegment(payload.invoice.customerName, 32);
    const date = sanitizeFilenameSegment(payload.invoice.invoiceDate, 16);
    const suffix = payload.isReprint ? '_Reprint' : '';
    return `Invoice_${inv}_${cust}_${date}${suffix}.${ext}`;
  }
  const rcpt = sanitizeFilenameSegment(payload.payment.receiptNumber, 30);
  const cust = sanitizeFilenameSegment(payload.payment.customerName, 32);
  const date = sanitizeFilenameSegment(payload.payment.paymentDate, 16);
  return `Receipt_${rcpt}_${cust}_${date}.${ext}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  if (!text) return [];
  const words = String(text).split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      if (line) lines.push(line);
      line = word;
      while (ctx.measureText(line).width > maxWidth && line.length > 1) {
        let cut = line.length - 1;
        while (cut > 1 && ctx.measureText(line.slice(0, cut)).width > maxWidth) cut--;
        lines.push(line.slice(0, cut));
        line = line.slice(cut);
      }
    }
  }
  if (line) lines.push(line);
  return lines;
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// =========================================================================
// HIGH-RESOLUTION CANVAS 2D RENDERER (PNG & JPG — ZERO OKLCH/CORS ISSUES)
// =========================================================================
async function renderThermalCanvas(
  shop: Shop,
  payload: ExportReceiptPayload,
  paperSize: '58mm' | '80mm',
): Promise<HTMLCanvasElement> {
  const is58 = paperSize === '58mm';
  const width = is58 ? 384 : 576; // exact 203 DPI thermal widths
  const scale = 2; // crisp 2x export resolution
  const padX = is58 ? 18 : 28;
  const contentW = width - padX * 2;
  const fontMono = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

  const logo = await loadImage(shop.logoDataUrl);

  // Use a scratch canvas to accurately measure total height before final render
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  const draw = (ctx: CanvasRenderingContext2D, commit: boolean): number => {
    let y = is58 ? 22 : 28;
    const drawDashedLine = (solid = false) => {
      if (commit) {
        ctx.save();
        ctx.strokeStyle = solid ? '#000000' : '#334155';
        ctx.lineWidth = solid ? 1.5 : 1;
        if (!solid) ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(width - padX, y);
        ctx.stroke();
        ctx.restore();
      }
      y += is58 ? 10 : 13;
    };

    const drawCentered = (text: string, size: number, bold = false, color = '#000000', extraGap = 4) => {
      ctx.font = `${bold ? '700' : '400'} ${size}px ${fontMono}`;
      const lines = wrapCanvasText(ctx, text, contentW);
      if (commit) {
        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
      }
      for (const l of lines) {
        if (commit) ctx.fillText(l, width / 2, y);
        y += size + 4;
      }
      y += extraGap;
    };

    const drawRow = (
      left: string,
      right: string,
      size: number,
      bold = false,
      color = '#000000',
      extraGap = 3,
    ) => {
      ctx.font = `${bold ? '700' : '400'} ${size}px ${fontMono}`;
      if (commit) {
        ctx.fillStyle = color;
        ctx.textBaseline = 'top';
        ctx.textAlign = 'left';
        ctx.fillText(left, padX, y);
        ctx.textAlign = 'right';
        ctx.fillText(right, width - padX, y);
      }
      y += size + 4 + extraGap;
    };

    // Logo
    if (logo) {
      const maxH = is58 ? 56 : 72;
      const maxW = is58 ? 150 : 200;
      const ratio = Math.min(maxW / logo.width, maxH / logo.height, 1);
      const lw = Math.round(logo.width * ratio);
      const lh = Math.round(logo.height * ratio);
      if (commit) {
        ctx.drawImage(logo, (width - lw) / 2, y, lw, lh);
      }
      y += lh + 10;
    }

    // Shop header
    drawCentered(shop.shopName.toUpperCase(), is58 ? 19 : 24, true, '#000000', 2);
    if (shop.address) drawCentered(shop.address, is58 ? 12 : 14, false, '#1e293b', 1);
    drawCentered(`Mob: ${shop.mobileNumber}`, is58 ? 12 : 14, false, '#1e293b', 2);
    if (payload.type === 'invoice' && payload.isReprint) {
      drawCentered('*** REPRINT COPY ***', is58 ? 13 : 15, true, '#0f172a', 2);
    } else if (payload.type === 'payment') {
      drawCentered('PAYMENT RECEIPT', is58 ? 13 : 16, true, '#0f172a', 2);
    }
    y += 4;
    drawDashedLine(false);

    if (payload.type === 'invoice') {
      const inv = payload.invoice;
      drawRow('Inv#:', inv.invoiceNumber, is58 ? 12 : 14, true);
      drawRow('Date:', inv.invoiceDate, is58 ? 12 : 14, false);
      drawRow('Customer:', inv.customerName.slice(0, is58 ? 18 : 28), is58 ? 12 : 14, true);
      if (inv.customerShopName) {
        drawRow('Shop:', inv.customerShopName.slice(0, is58 ? 20 : 30), is58 ? 11 : 13, false);
      }
      if (inv.customerMobile) {
        drawRow('Mobile:', inv.customerMobile, is58 ? 12 : 14, false);
      }
      y += 4;
      drawDashedLine(false);

      // Items header
      drawRow('ITEM (RATE x QTY)', 'TOTAL', is58 ? 12 : 14, true, '#000000', 2);
      drawDashedLine(true);

      for (const item of payload.items) {
        ctx.font = `700 ${is58 ? 12 : 14}px ${fontMono}`;
        const nameLines = wrapCanvasText(ctx, item.productName, contentW);
        if (commit) {
          ctx.fillStyle = '#000000';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
        }
        for (const nl of nameLines) {
          if (commit) ctx.fillText(nl, padX, y);
          y += (is58 ? 12 : 14) + 3;
        }
        drawRow(
          `  Rs. ${Math.round(item.unitPrice)} x ${item.quantity}`,
          `Rs. ${Math.round(item.totalPrice).toLocaleString('en-PK')}`,
          is58 ? 12 : 14,
          false,
          '#1e293b',
          5,
        );
      }

      y += 2;
      drawDashedLine(false);

      drawRow('Subtotal:', formatPKR(inv.subtotal), is58 ? 12 : 14, false);
      if (inv.discountAmount > 0) {
        const dLabel =
          inv.discountType === 'percentage' ? `Discount (${inv.discountValue}%):` : 'Discount:';
        drawRow(dLabel, `-${formatPKR(inv.discountAmount)}`, is58 ? 12 : 14, false);
      }
      drawRow('Net Invoice:', formatPKR(inv.netAmount), is58 ? 13 : 15, true);
      drawRow('Previous Balance:', formatPKR(inv.previousBalance), is58 ? 12 : 14, false);
      y += 2;
      drawDashedLine(true);
      drawRow('TOTAL PAYABLE:', formatPKR(inv.totalPayable), is58 ? 15 : 18, true, '#000000', 4);
      drawRow(`Paid (${inv.paymentMethod}):`, formatPKR(inv.paidAmount), is58 ? 12 : 14, false);
      y += 2;
      drawDashedLine(false);
      drawRow('Remaining Balance:', formatPKR(inv.remainingBalance), is58 ? 13 : 16, true, '#000000', 4);

      if (inv.notes) {
        y += 2;
        drawDashedLine(false);
        ctx.font = `400 ${is58 ? 11 : 13}px ${fontMono}`;
        const nLines = wrapCanvasText(ctx, `Note: ${inv.notes}`, contentW);
        if (commit) {
          ctx.fillStyle = '#334155';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
        }
        for (const nl of nLines) {
          if (commit) ctx.fillText(nl, padX, y);
          y += (is58 ? 11 : 13) + 4;
        }
      }

      if (shop.invoiceFooterNote) {
        y += 6;
        drawCentered(shop.invoiceFooterNote, is58 ? 11 : 13, false, '#334155', 2);
      }
      drawCentered(formatDateTime(inv.createdAt || new Date()), is58 ? 10 : 12, false, '#475569', 6);
    } else {
      const p = payload.payment;
      drawRow('Receipt#:', p.receiptNumber, is58 ? 12 : 14, true);
      drawRow('Date:', p.paymentDate, is58 ? 12 : 14, false);
      drawRow('Customer:', p.customerName.slice(0, is58 ? 18 : 28), is58 ? 12 : 14, true);
      if (p.customerMobile) drawRow('Mobile:', p.customerMobile, is58 ? 12 : 14, false);
      if (p.invoiceNumber) drawRow('Against Inv:', p.invoiceNumber, is58 ? 12 : 14, false);
      drawRow('Method:', p.paymentMethod, is58 ? 12 : 14, false);
      y += 4;
      drawDashedLine(false);
      drawRow('Previous Balance:', formatPKR(p.previousBalance), is58 ? 12 : 14, false);
      drawRow('Amount Received:', formatPKR(p.amount), is58 ? 15 : 18, true, '#000000', 3);
      y += 2;
      drawDashedLine(true);
      drawRow('Remaining Balance:', formatPKR(p.newBalance), is58 ? 13 : 16, true, '#000000', 4);
      if (p.note) {
        y += 4;
        drawCentered(`Note: ${p.note}`, is58 ? 11 : 13, false, '#334155', 2);
      }
      drawCentered('Thank you for your payment!', is58 ? 11 : 13, false, '#1e293b', 2);
      drawCentered(formatDateTime(p.createdAt || new Date()), is58 ? 10 : 12, false, '#475569', 6);
    }

    // Mandatory immutable developer branding footer
    drawDashedLine(true);
    drawCentered(APP_BRAND.DEVELOPER_NAME, is58 ? 13 : 15, true, '#000000', 1);
    drawCentered(APP_BRAND.DEVELOPER_CONTACT, is58 ? 13 : 15, true, '#000000', 1);
    drawCentered(APP_BRAND.DEVELOPER_FOOTER_LINE, is58 ? 10 : 12, false, '#334155', 0);

    return y + (is58 ? 22 : 28);
  };

  const totalHeight = draw(mctx, false);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = totalHeight * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, totalHeight);
  draw(ctx, true);
  return canvas;
}

async function renderA4Canvas(
  shop: Shop,
  payload: ExportReceiptPayload,
): Promise<HTMLCanvasElement> {
  const width = 1240; // ~150 DPI A4 width (210mm)
  const scale = 1.5; // 1860px wide crisp export
  const padX = 72;
  const contentW = width - padX * 2;
  const fontSans = '"DM Sans", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const fontMono = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
  const logo = await loadImage(shop.logoDataUrl);

  // Measure height dynamically so long invoices never get cut off
  const calcHeight = () => {
    if (payload.type === 'payment') return 1180;
    const base = 760 + payload.items.length * 64 + (payload.invoice.notes ? 80 : 0);
    return Math.max(1754, base);
  };
  const height = calcHeight();

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Pure white sheet background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Top accent bar
  ctx.fillStyle = '#0f766e';
  ctx.fillRect(0, 0, width, 14);

  let y = 58;

  // Shop Logo + Name (Left)
  let textStartX = padX;
  if (logo) {
    const maxDim = 92;
    const ratio = Math.min(maxDim / logo.width, maxDim / logo.height, 1);
    const lw = Math.round(logo.width * ratio);
    const lh = Math.round(logo.height * ratio);
    ctx.drawImage(logo, padX, y, lw, lh);
    textStartX = padX + lw + 22;
  }

  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 32px ${fontSans}`;
  ctx.fillText(shop.shopName.toUpperCase(), textStartX, y);

  ctx.fillStyle = '#475569';
  ctx.font = `400 17px ${fontSans}`;
  let hy = y + 42;
  if (shop.address) {
    const addrLines = wrapCanvasText(ctx, shop.address, 500);
    for (const l of addrLines) {
      ctx.fillText(l, textStartX, hy);
      hy += 23;
    }
  }
  ctx.fillText(`Mobile: ${shop.mobileNumber}`, textStartX, hy);
  if (shop.ownerName) {
    ctx.fillText(`Owner: ${shop.ownerName}`, textStartX, hy + 23);
  }

  // Right Document Header
  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f766e';
  ctx.font = `800 28px ${fontSans}`;
  const docTitle =
    payload.type === 'invoice'
      ? payload.isReprint
        ? 'WHOLESALE INVOICE (REPRINT)'
        : 'WHOLESALE INVOICE'
      : 'PAYMENT RECEIPT';
  ctx.fillText(docTitle, width - padX, y);

  ctx.fillStyle = '#0f172a';
  ctx.font = `700 19px ${fontMono}`;
  const refNo = payload.type === 'invoice' ? payload.invoice.invoiceNumber : payload.payment.receiptNumber;
  ctx.fillText(refNo, width - padX, y + 40);

  ctx.fillStyle = '#475569';
  ctx.font = `400 16px ${fontSans}`;
  const dateStr = payload.type === 'invoice' ? payload.invoice.invoiceDate : payload.payment.paymentDate;
  ctx.fillText(`Date: ${dateStr}`, width - padX, y + 69);

  if (payload.type === 'invoice') {
    const st = payload.invoice.paymentStatus.toUpperCase();
    ctx.fillStyle =
      st === 'PAID' ? '#047857' : st === 'PARTIAL' ? '#b45309' : '#b91c1c';
    ctx.font = `700 15px ${fontMono}`;
    ctx.fillText(`STATUS: ${st}`, width - padX, y + 96);
  }

  y = Math.max(hy + 66, y + 140);

  // Horizontal divider
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, y);
  ctx.lineTo(width - padX, y);
  ctx.stroke();
  y += 28;

  if (payload.type === 'invoice') {
    const inv = payload.invoice;

    // Customer Card
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(padX, y, contentW, 114);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX, y, contentW, 114);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = `700 13px ${fontSans}`;
    ctx.fillText('BILL TO CUSTOMER', padX + 24, y + 18);

    ctx.fillStyle = '#0f172a';
    ctx.font = `700 24px ${fontSans}`;
    ctx.fillText(inv.customerName, padX + 24, y + 42);

    ctx.fillStyle = '#334155';
    ctx.font = `400 16px ${fontSans}`;
    const subCust = [inv.customerShopName, inv.customerMobile ? `Tel: ${inv.customerMobile}` : '']
      .filter(Boolean)
      .join('  ·  ');
    if (subCust) ctx.fillText(subCust, padX + 24, y + 76);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = `700 13px ${fontSans}`;
    ctx.fillText('PAYMENT METHOD', width - padX - 24, y + 18);
    ctx.fillStyle = '#0f172a';
    ctx.font = `700 20px ${fontSans}`;
    ctx.fillText(inv.paymentMethod, width - padX - 24, y + 45);
    ctx.fillStyle = '#64748b';
    ctx.font = `400 15px ${fontSans}`;
    ctx.fillText(`Items: ${payload.items.length}`, width - padX - 24, y + 76);

    y += 146;

    // Table Header
    const colSr = padX + 18;
    const colItem = padX + 74;
    const colRate = width - padX - 310;
    const colQty = width - padX - 180;
    const colTotal = width - padX - 18;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(padX, y, contentW, 48);
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 15px ${fontSans}`;
    ctx.textAlign = 'left';
    ctx.fillText('#', colSr, y + 16);
    ctx.fillText('PRODUCT DESCRIPTION', colItem, y + 16);
    ctx.textAlign = 'right';
    ctx.fillText('UNIT PRICE', colRate, y + 16);
    ctx.fillText('QTY', colQty, y + 16);
    ctx.fillText('LINE TOTAL', colTotal, y + 16);
    y += 48;

    // Table Rows
    payload.items.forEach((item, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(padX, y, contentW, 56);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padX, y + 56);
      ctx.lineTo(width - padX, y + 56);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.font = `500 16px ${fontMono}`;
      ctx.textAlign = 'left';
      ctx.fillText(String(idx + 1), colSr, y + 18);

      ctx.fillStyle = '#0f172a';
      ctx.font = `600 17px ${fontSans}`;
      ctx.fillText(item.productName.slice(0, 44), colItem, y + 12);
      if (item.productCode) {
        ctx.fillStyle = '#64748b';
        ctx.font = `400 13px ${fontMono}`;
        ctx.fillText(`SKU: ${item.productCode}`, colItem, y + 34);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#334155';
      ctx.font = `500 16px ${fontMono}`;
      ctx.fillText(formatPKR(item.unitPrice), colRate, y + 18);
      ctx.fillText(String(item.quantity), colQty, y + 18);
      ctx.fillStyle = '#0f172a';
      ctx.font = `700 17px ${fontMono}`;
      ctx.fillText(formatPKR(item.totalPrice), colTotal, y + 18);

      y += 56;
    });

    y += 32;

    // Left notes + Right totals box
    if (inv.notes || shop.invoiceFooterNote) {
      ctx.textAlign = 'left';
      let ny = y + 6;
      if (inv.notes) {
        ctx.fillStyle = '#64748b';
        ctx.font = `700 13px ${fontSans}`;
        ctx.fillText('INVOICE NOTE', padX, ny);
        ny += 22;
        ctx.fillStyle = '#334155';
        ctx.font = `400 16px ${fontSans}`;
        for (const l of wrapCanvasText(ctx, inv.notes, 540)) {
          ctx.fillText(l, padX, ny);
          ny += 23;
        }
        ny += 18;
      }
      if (shop.invoiceFooterNote) {
        ctx.fillStyle = '#64748b';
        ctx.font = `700 13px ${fontSans}`;
        ctx.fillText('TERMS & THANK YOU', padX, ny);
        ny += 22;
        ctx.fillStyle = '#334155';
        ctx.font = `400 16px ${fontSans}`;
        for (const l of wrapCanvasText(ctx, shop.invoiceFooterNote, 540)) {
          ctx.fillText(l, padX, ny);
          ny += 23;
        }
      }
    }

    const boxW = 440;
    const boxX = width - padX - boxW;
    const drawSumRow = (label: string, val: string, bold = false, color = '#0f172a', bg?: string, rowH = 38) => {
      if (bg) {
        ctx.fillStyle = bg;
        ctx.fillRect(boxX, y, boxW, rowH);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = bg === '#0f172a' ? '#cbd5e1' : '#475569';
      ctx.font = `${bold ? '700' : '500'} ${bold ? 18 : 16}px ${fontSans}`;
      ctx.fillText(label, boxX + 18, y + Math.round((rowH - 18) / 2));
      ctx.textAlign = 'right';
      ctx.fillStyle = bg === '#0f172a' ? '#ffffff' : color;
      ctx.font = `700 ${bold ? 19 : 17}px ${fontMono}`;
      ctx.fillText(val, boxX + boxW - 18, y + Math.round((rowH - 18) / 2));
      y += rowH;
    };

    drawSumRow('Subtotal', formatPKR(inv.subtotal), false);
    if (inv.discountAmount > 0) {
      const dLabel =
        inv.discountType === 'percentage' ? `Discount (${inv.discountValue}%)` : 'Discount';
      drawSumRow(dLabel, `-${formatPKR(inv.discountAmount)}`, false, '#b45309');
    }
    drawSumRow('Net Invoice', formatPKR(inv.netAmount), true, '#0f172a', '#f1f5f9', 42);
    drawSumRow('Previous Balance', formatPKR(inv.previousBalance), false, '#334155');
    drawSumRow('TOTAL PAYABLE', formatPKR(inv.totalPayable), true, '#ffffff', '#0f172a', 50);
    drawSumRow(`Received (${inv.paymentMethod})`, formatPKR(inv.paidAmount), true, '#047857', '#ecfdf5', 44);
    drawSumRow(
      'Remaining Balance',
      formatPKR(inv.remainingBalance),
      true,
      inv.remainingBalance > 0 ? '#b91c1c' : '#047857',
      '#f8fafc',
      46,
    );

    ctx.textAlign = 'right';
    ctx.fillStyle = '#64748b';
    ctx.font = `400 13px ${fontSans}`;
    ctx.fillText(`Printed: ${formatDateTime(inv.createdAt || new Date())}`, width - padX, y + 18);
  } else {
    const p = payload.payment;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(padX, y, contentW, 240);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX, y, contentW, 240);

    const drawPayLine = (label: string, value: string, ly: number, bold = false, color = '#0f172a') => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#475569';
      ctx.font = `600 18px ${fontSans}`;
      ctx.fillText(label, padX + 36, ly);
      ctx.textAlign = 'right';
      ctx.fillStyle = color;
      ctx.font = `${bold ? '800' : '600'} ${bold ? 24 : 19}px ${fontMono}`;
      ctx.fillText(value, width - padX - 36, ly);
    };

    drawPayLine('Customer', p.customerName, y + 28, false);
    if (p.customerMobile) drawPayLine('Mobile', p.customerMobile, y + 66, false);
    drawPayLine('Payment Method', p.paymentMethod, y + 104, false);
    drawPayLine('Previous Balance', formatPKR(p.previousBalance), y + 142, false);
    drawPayLine('AMOUNT RECEIVED', formatPKR(p.amount), y + 184, true, '#047857');
    y += 280;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(padX, y, contentW, 64);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#cbd5e1';
    ctx.font = `700 20px ${fontSans}`;
    ctx.fillText('REMAINING BALANCE', padX + 36, y + 22);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 26px ${fontMono}`;
    ctx.fillText(formatPKR(p.newBalance), width - padX - 36, y + 19);
    y += 100;

    if (p.note) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#334155';
      ctx.font = `400 17px ${fontSans}`;
      ctx.fillText(`Note: ${p.note}`, padX, y);
    }
  }

  // Mandatory immutable bottom developer branding bar
  const footerY = height - 110;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(padX, footerY);
  ctx.lineTo(width - padX, footerY);
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f172a';
  ctx.font = `800 20px ${fontSans}`;
  ctx.fillText(
    `${APP_BRAND.DEVELOPER_NAME}   ·   ${APP_BRAND.DEVELOPER_CONTACT}`,
    width / 2,
    footerY + 24,
  );
  ctx.fillStyle = '#475569';
  ctx.font = `500 15px ${fontSans}`;
  ctx.fillText(APP_BRAND.DEVELOPER_FOOTER_LINE, width / 2, footerY + 56);

  return canvas;
}

export async function generateInvoiceImageBlob(
  shop: Shop,
  payload: ExportReceiptPayload,
  paperSize: PaperSize,
  format: 'png' | 'jpg',
): Promise<{ blob: Blob; filename: string; contentType: string }> {
  const canvas =
    paperSize === 'A4'
      ? await renderA4Canvas(shop, payload)
      : await renderThermalCanvas(shop, payload, paperSize);

  const contentType = format === 'jpg' ? 'image/jpeg' : 'image/png';
  const quality = format === 'jpg' ? 0.94 : undefined;

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not generate invoice image.'))),
      contentType,
      quality,
    );
  });

  const filename = buildExportFilename(payload, format);
  return { blob, filename, contentType };
}

export async function downloadInvoiceImage(
  shop: Shop,
  payload: ExportReceiptPayload,
  paperSize: PaperSize,
  format: 'png' | 'jpg',
): Promise<{ filename: string; blob: Blob; contentType: string }> {
  const result = await generateInvoiceImageBlob(shop, payload, paperSize, format);
  downloadBlob(result.blob, result.filename);
  return result;
}

// =========================================================================
// VECTOR PDF GENERATOR (A4 / 58mm / 80mm via jsPDF)
// =========================================================================
export async function generateInvoicePdfBlob(
  shop: Shop,
  payload: ExportReceiptPayload,
  paperSize: PaperSize,
): Promise<{ blob: Blob; filename: string; contentType: string }> {
  const filename = buildExportFilename(payload, 'pdf');

  if (paperSize === 'A4') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const pageH = 297;
    const m = 14;
    const contentW = pageW - m * 2;

    // Top accent strip
    doc.setFillColor(15, 118, 110);
    doc.rect(0, 0, pageW, 4, 'F');

    let y = 14;
    let textX = m;
    if (shop.logoDataUrl && shop.logoDataUrl.startsWith('data:image/')) {
      try {
        const imgType = shop.logoDataUrl.includes('jpeg') || shop.logoDataUrl.includes('jpg') ? 'JPEG' : 'PNG';
        doc.addImage(shop.logoDataUrl, imgType, m, y, 22, 22);
        textX = m + 26;
      } catch {
        // Skip unsupported WebP image cleanly without failing PDF
      }
    }

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(shop.shopName.toUpperCase(), textX, y + 6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    let hy = y + 12;
    if (shop.address) {
      const addrLines = doc.splitTextToSize(shop.address, 90);
      doc.text(addrLines, textX, hy);
      hy += addrLines.length * 4;
    }
    doc.text(`Mobile: ${shop.mobileNumber}`, textX, hy);
    if (shop.ownerName) doc.text(`Owner: ${shop.ownerName}`, textX, hy + 4.5);

    // Right doc header
    doc.setTextColor(15, 118, 110);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    const title =
      payload.type === 'invoice'
        ? payload.isReprint
          ? 'INVOICE (REPRINT)'
          : 'WHOLESALE INVOICE'
        : 'PAYMENT RECEIPT';
    doc.text(title, pageW - m, y + 6, { align: 'right' });

    doc.setTextColor(15, 23, 42);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10);
    const refNo = payload.type === 'invoice' ? payload.invoice.invoiceNumber : payload.payment.receiptNumber;
    doc.text(refNo, pageW - m, y + 12, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const dateStr = payload.type === 'invoice' ? payload.invoice.invoiceDate : payload.payment.paymentDate;
    doc.text(`Date: ${dateStr}`, pageW - m, y + 17, { align: 'right' });

    if (payload.type === 'invoice') {
      const st = payload.invoice.paymentStatus.toUpperCase();
      doc.setFont('helvetica', 'bold');
      if (st === 'PAID') doc.setTextColor(4, 120, 87);
      else if (st === 'PARTIAL') doc.setTextColor(180, 83, 9);
      else doc.setTextColor(185, 28, 28);
      doc.text(`Status: ${st}`, pageW - m, y + 22, { align: 'right' });
    }

    y = Math.max(hy + 12, y + 30);
    doc.setDrawColor(203, 213, 225);
    doc.line(m, y, pageW - m, y);
    y += 7;

    const drawA4Footer = () => {
      doc.setDrawColor(15, 23, 42);
      doc.line(m, pageH - 22, pageW - m, pageH - 22);
      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(`${APP_BRAND.DEVELOPER_NAME}  |  ${APP_BRAND.DEVELOPER_CONTACT}`, pageW / 2, pageH - 16, {
        align: 'center',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(APP_BRAND.DEVELOPER_FOOTER_LINE, pageW / 2, pageH - 11.5, { align: 'center' });
    };

    if (payload.type === 'invoice') {
      const inv = payload.invoice;

      // Customer box
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(m, y, contentW, 22, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('BILL TO CUSTOMER', m + 4, y + 5);
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(inv.customerName, m + 4, y + 11.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      const custSub = [inv.customerShopName, inv.customerMobile].filter(Boolean).join(' · ');
      if (custSub) doc.text(custSub, m + 4, y + 17.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text('PAYMENT METHOD', pageW - m - 4, y + 5, { align: 'right' });
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text(inv.paymentMethod, pageW - m - 4, y + 12, { align: 'right' });
      y += 29;

      // Table Header
      const drawTableHeader = () => {
        doc.setFillColor(15, 23, 42);
        doc.rect(m, y, contentW, 8.5, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text('#', m + 3, y + 5.7);
        doc.text('PRODUCT DESCRIPTION', m + 12, y + 5.7);
        doc.text('UNIT PRICE', pageW - m - 52, y + 5.7, { align: 'right' });
        doc.text('QTY', pageW - m - 32, y + 5.7, { align: 'right' });
        doc.text('TOTAL', pageW - m - 3, y + 5.7, { align: 'right' });
        y += 8.5;
      };
      drawTableHeader();

      payload.items.forEach((item, idx) => {
        const nameLines = doc.splitTextToSize(item.productName, 92);
        const rowH = Math.max(8.5, nameLines.length * 4 + (item.productCode ? 4.5 : 3));
        if (y + rowH > pageH - 65) {
          drawA4Footer();
          doc.addPage();
          y = 16;
          drawTableHeader();
        }
        if (idx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(m, y, contentW, rowH, 'F');
        }
        doc.setDrawColor(226, 232, 240);
        doc.line(m, y + rowH, pageW - m, y + rowH);

        doc.setTextColor(100, 116, 139);
        doc.setFont('courier', 'normal');
        doc.setFontSize(8.5);
        doc.text(String(idx + 1), m + 3, y + 5.2);

        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.text(nameLines, m + 12, y + 4.8);
        if (item.productCode) {
          doc.setTextColor(100, 116, 139);
          doc.setFont('courier', 'normal');
          doc.setFontSize(7);
          doc.text(`SKU: ${item.productCode}`, m + 12, y + nameLines.length * 4 + 3.5);
        }

        doc.setTextColor(51, 65, 85);
        doc.setFont('courier', 'normal');
        doc.setFontSize(8.5);
        doc.text(formatPKR(item.unitPrice), pageW - m - 52, y + 5.2, { align: 'right' });
        doc.text(String(item.quantity), pageW - m - 32, y + 5.2, { align: 'right' });
        doc.setTextColor(15, 23, 42);
        doc.setFont('courier', 'bold');
        doc.text(formatPKR(item.totalPrice), pageW - m - 3, y + 5.2, { align: 'right' });
        y += rowH;
      });

      y += 8;
      if (y > pageH - 80) {
        drawA4Footer();
        doc.addPage();
        y = 18;
      }

      // Notes on left
      if (inv.notes || shop.invoiceFooterNote) {
        let ny = y;
        doc.setTextColor(71, 85, 105);
        if (inv.notes) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.text('NOTE', m, ny + 4);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          const nLines = doc.splitTextToSize(inv.notes, 92);
          doc.text(nLines, m, ny + 8.5);
          ny += nLines.length * 4 + 10;
        }
        if (shop.invoiceFooterNote) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.text('TERMS', m, ny + 4);
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8.5);
          const fLines = doc.splitTextToSize(shop.invoiceFooterNote, 92);
          doc.text(fLines, m, ny + 8.5);
        }
      }

      // Totals box on right
      const bx = pageW - m - 78;
      const bw = 78;
      const addSumLine = (label: string, val: string, bold = false, bg?: [number, number, number], textRgb: [number, number, number] = [15, 23, 42]) => {
        if (bg) {
          doc.setFillColor(bg[0], bg[1], bg[2]);
          doc.rect(bx, y, bw, 7.5, 'F');
        }
        doc.setFont('helvetica', bold ? 'bold' : 'normal');
        doc.setFontSize(8.5);
        const darkBg = bg && bg[0] < 50;
        doc.setTextColor(darkBg ? 226 : 71, darkBg ? 232 : 85, darkBg ? 240 : 105);
        doc.text(label, bx + 3, y + 5.2);
        doc.setFont('courier', 'bold');
        doc.setTextColor(darkBg ? 255 : textRgb[0], darkBg ? 255 : textRgb[1], darkBg ? 255 : textRgb[2]);
        doc.text(val, bx + bw - 3, y + 5.2, { align: 'right' });
        y += 7.5;
      };

      addSumLine('Subtotal', formatPKR(inv.subtotal));
      if (inv.discountAmount > 0) {
        const dLabel = inv.discountType === 'percentage' ? `Discount (${inv.discountValue}%)` : 'Discount';
        addSumLine(dLabel, `-${formatPKR(inv.discountAmount)}`, false, undefined, [180, 83, 9]);
      }
      addSumLine('Net Invoice', formatPKR(inv.netAmount), true, [241, 245, 249]);
      addSumLine('Previous Balance', formatPKR(inv.previousBalance));
      addSumLine('TOTAL PAYABLE', formatPKR(inv.totalPayable), true, [15, 23, 42]);
      addSumLine(`Paid (${inv.paymentMethod})`, formatPKR(inv.paidAmount), true, [236, 253, 245], [4, 120, 87]);
      addSumLine(
        'Remaining Balance',
        formatPKR(inv.remainingBalance),
        true,
        [248, 250, 252],
        inv.remainingBalance > 0 ? [185, 28, 28] : [4, 120, 87],
      );
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Generated: ${formatDateTime(inv.createdAt || new Date())}`, pageW - m, y + 6, { align: 'right' });
    } else {
      const p = payload.payment;
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.rect(m, y, contentW, 56, 'FD');

      const row = (lbl: string, val: string, ry: number, bold = false, rgb: [number, number, number] = [15, 23, 42]) => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(10);
        doc.setTextColor(71, 85, 105);
        doc.text(lbl, m + 6, ry);
        doc.setFont('courier', bold ? 'bold' : 'normal');
        doc.setTextColor(rgb[0], rgb[1], rgb[2]);
        doc.text(val, pageW - m - 6, ry, { align: 'right' });
      };
      row('Customer', p.customerName, y + 10);
      row('Mobile', p.customerMobile || '—', y + 19);
      row('Payment Method', p.paymentMethod, y + 28);
      row('Previous Balance', formatPKR(p.previousBalance), y + 37);
      row('Amount Received', formatPKR(p.amount), y + 48, true, [4, 120, 87]);
      y += 66;
      doc.setFillColor(15, 23, 42);
      doc.rect(m, y, contentW, 14, 'F');
      doc.setTextColor(226, 232, 240);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('REMAINING BALANCE', m + 6, y + 9);
      doc.setTextColor(255, 255, 255);
      doc.setFont('courier', 'bold');
      doc.setFontSize(13);
      doc.text(formatPKR(p.newBalance), pageW - m - 6, y + 9.2, { align: 'right' });
      y += 22;
      if (p.note) {
        doc.setTextColor(51, 65, 85);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        doc.text(`Note: ${p.note}`, m, y);
      }
    }

    drawA4Footer();
    return { blob: doc.output('blob'), filename, contentType: 'application/pdf' };
  }

  // THERMAL PDF (58mm or 80mm roll — exact millimeter width & calculated dynamic height)
  const is58 = paperSize === '58mm';
  const rollW = is58 ? 58 : 80;
  const pad = is58 ? 3 : 4;
  const contentW = rollW - pad * 2;
  const estItemLines = payload.type === 'invoice' ? payload.items.length * 10 : 30;
  const pageH = Math.max(is58 ? 115 : 130, 88 + estItemLines);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [rollW, pageH],
  });

  let y = 5;
  if (shop.logoDataUrl && shop.logoDataUrl.startsWith('data:image/')) {
    try {
      const imgType = shop.logoDataUrl.includes('jpeg') || shop.logoDataUrl.includes('jpg') ? 'JPEG' : 'PNG';
      const lw = is58 ? 14 : 18;
      doc.addImage(shop.logoDataUrl, imgType, (rollW - lw) / 2, y, lw, lw * 0.75);
      y += lw * 0.75 + 3;
    } catch {
      // Skip unsupported WebP
    }
  }

  const center = (txt: string, sz: number, bold = false) => {
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(sz);
    doc.setTextColor(0, 0, 0);
    const lines = doc.splitTextToSize(txt, contentW);
    doc.text(lines, rollW / 2, y, { align: 'center' });
    y += lines.length * (sz * 0.44) + 1;
  };
  const kv = (l: string, r: string, sz: number, bold = false) => {
    doc.setFont('courier', bold ? 'bold' : 'normal');
    doc.setFontSize(sz);
    doc.setTextColor(0, 0, 0);
    doc.text(l, pad, y);
    doc.text(r, rollW - pad, y, { align: 'right' });
    y += sz * 0.46 + 1;
  };
  const line = (dashed = true) => {
    if (dashed) doc.setLineDashPattern([1, 1], 0);
    else doc.setLineDashPattern([], 0);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.2);
    doc.line(pad, y, rollW - pad, y);
    y += 2.6;
    doc.setLineDashPattern([], 0);
  };

  center(shop.shopName.toUpperCase(), is58 ? 9.5 : 11, true);
  if (shop.address) center(shop.address, is58 ? 6.5 : 7.5, false);
  center(`Mob: ${shop.mobileNumber}`, is58 ? 6.5 : 7.5, false);
  if (payload.type === 'invoice' && payload.isReprint) {
    center('*** REPRINT COPY ***', is58 ? 7 : 8, true);
  } else if (payload.type === 'payment') {
    center('PAYMENT RECEIPT', is58 ? 7.5 : 8.5, true);
  }
  line(true);

  if (payload.type === 'invoice') {
    const inv = payload.invoice;
    kv('Inv#:', inv.invoiceNumber, is58 ? 6.8 : 7.8, true);
    kv('Date:', inv.invoiceDate, is58 ? 6.5 : 7.5);
    kv('Cust:', inv.customerName.slice(0, is58 ? 17 : 24), is58 ? 6.5 : 7.5, true);
    if (inv.customerMobile) kv('Mob:', inv.customerMobile, is58 ? 6.5 : 7.5);
    line(true);
    kv('ITEM (RATE x QTY)', 'TOTAL', is58 ? 6.5 : 7.5, true);
    line(false);

    for (const item of payload.items) {
      doc.setFont('courier', 'bold');
      doc.setFontSize(is58 ? 6.5 : 7.5);
      const nLines = doc.splitTextToSize(item.productName, contentW);
      doc.text(nLines, pad, y);
      y += nLines.length * ((is58 ? 6.5 : 7.5) * 0.44);
      kv(
        ` ${Math.round(item.unitPrice)} x ${item.quantity}`,
        formatPKR(item.totalPrice),
        is58 ? 6.5 : 7.5,
      );
    }

    line(true);
    kv('Subtotal:', formatPKR(inv.subtotal), is58 ? 6.8 : 7.8);
    if (inv.discountAmount > 0) {
      const dLabel = inv.discountType === 'percentage' ? `Disc (${inv.discountValue}%):` : 'Discount:';
      kv(dLabel, `-${formatPKR(inv.discountAmount)}`, is58 ? 6.8 : 7.8);
    }
    kv('Net Invoice:', formatPKR(inv.netAmount), is58 ? 7 : 8, true);
    kv('Prev Balance:', formatPKR(inv.previousBalance), is58 ? 6.8 : 7.8);
    line(false);
    kv('TOTAL PAYABLE:', formatPKR(inv.totalPayable), is58 ? 8 : 9, true);
    kv(`Paid(${inv.paymentMethod}):`, formatPKR(inv.paidAmount), is58 ? 6.5 : 7.5);
    line(true);
    kv('Remaining Bal:', formatPKR(inv.remainingBalance), is58 ? 7.2 : 8.2, true);
    if (shop.invoiceFooterNote) {
      y += 1;
      center(shop.invoiceFooterNote, is58 ? 6 : 7);
    }
    center(formatDateTime(inv.createdAt || new Date()), is58 ? 5.8 : 6.5);
  } else {
    const p = payload.payment;
    kv('Receipt#:', p.receiptNumber, is58 ? 6.8 : 7.8, true);
    kv('Date:', p.paymentDate, is58 ? 6.5 : 7.5);
    kv('Cust:', p.customerName.slice(0, is58 ? 17 : 24), is58 ? 6.5 : 7.5, true);
    if (p.customerMobile) kv('Mob:', p.customerMobile, is58 ? 6.5 : 7.5);
    kv('Method:', p.paymentMethod, is58 ? 6.5 : 7.5);
    line(true);
    kv('Prev Balance:', formatPKR(p.previousBalance), is58 ? 6.8 : 7.8);
    kv('Received:', formatPKR(p.amount), is58 ? 8 : 9, true);
    line(false);
    kv('New Balance:', formatPKR(p.newBalance), is58 ? 7.2 : 8.2, true);
    center('Thank you for your payment!', is58 ? 6.2 : 7);
  }

  // Mandatory immutable developer branding footer
  y += 1.5;
  line(false);
  center(APP_BRAND.DEVELOPER_NAME, is58 ? 6.8 : 7.6, true);
  center(APP_BRAND.DEVELOPER_CONTACT, is58 ? 6.8 : 7.6, true);
  center(APP_BRAND.DEVELOPER_FOOTER_LINE, is58 ? 5.6 : 6.4, false);

  return { blob: doc.output('blob'), filename, contentType: 'application/pdf' };
}

export async function downloadInvoicePdf(
  shop: Shop,
  payload: ExportReceiptPayload,
  paperSize: PaperSize,
): Promise<{ filename: string; blob: Blob; contentType: string }> {
  const result = await generateInvoicePdfBlob(shop, payload, paperSize);
  downloadBlob(result.blob, result.filename);
  return result;
}

// =========================================================================
// WHATSAPP SHARE (ATTACHES PNG VIA WEB SHARE API OR DOWNLOAD + WA.ME LINK)
// =========================================================================
function formatPakistanWhatsAppNumber(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('92')) return digits;
  if (digits.startsWith('0')) return `92${digits.slice(1)}`;
  if (digits.length === 10 && digits.startsWith('3')) return `92${digits}`;
  return digits;
}

export function buildWhatsAppSummaryText(
  shop: Shop,
  payload: ExportReceiptPayload,
): string {
  if (payload.type === 'invoice') {
    const inv = payload.invoice;
    const lines = [
      `*${shop.shopName.toUpperCase()}*`,
      `Tel: ${shop.mobileNumber}`,
      `----------------------`,
      `*Invoice:* ${inv.invoiceNumber}`,
      `*Date:* ${inv.invoiceDate}`,
      `*Customer:* ${inv.customerName}`,
      `----------------------`,
      ...payload.items.slice(0, 15).map(
        (i) => `• ${i.productName}: ${Math.round(i.unitPrice)} × ${i.quantity} = ${formatPKR(i.totalPrice)}`,
      ),
      ...(payload.items.length > 15 ? [`...and ${payload.items.length - 15} more items`] : []),
      `----------------------`,
      `Subtotal: ${formatPKR(inv.subtotal)}`,
      ...(inv.discountAmount > 0 ? [`Discount: -${formatPKR(inv.discountAmount)}`] : []),
      `Net Invoice: ${formatPKR(inv.netAmount)}`,
      `Previous Balance: ${formatPKR(inv.previousBalance)}`,
      `*Total Payable: ${formatPKR(inv.totalPayable)}*`,
      `Received (${inv.paymentMethod}): ${formatPKR(inv.paidAmount)}`,
      `*Remaining Balance: ${formatPKR(inv.remainingBalance)}*`,
      `----------------------`,
      `${APP_BRAND.DEVELOPER_NAME} (${APP_BRAND.DEVELOPER_CONTACT})`,
    ];
    return lines.join('\n');
  }
  const p = payload.payment;
  return [
    `*${shop.shopName.toUpperCase()}*`,
    `Tel: ${shop.mobileNumber}`,
    `----------------------`,
    `*PAYMENT RECEIPT:* ${p.receiptNumber}`,
    `Date: ${p.paymentDate}`,
    `Customer: ${p.customerName}`,
    `Previous Balance: ${formatPKR(p.previousBalance)}`,
    `*Amount Received: ${formatPKR(p.amount)}* (${p.paymentMethod})`,
    `*Remaining Balance: ${formatPKR(p.newBalance)}*`,
    `----------------------`,
    `${APP_BRAND.DEVELOPER_NAME} (${APP_BRAND.DEVELOPER_CONTACT})`,
  ].join('\n');
}

export async function shareInvoiceOnWhatsApp(
  shop: Shop,
  payload: ExportReceiptPayload,
  paperSize: PaperSize,
): Promise<'native_share' | 'wa_link_with_download'> {
  const { blob, filename } = await generateInvoiceImageBlob(shop, payload, paperSize, 'png');
  const summaryText = buildWhatsAppSummaryText(shop, payload);
  const file = new File([blob], filename, { type: 'image/png' });

  // Best UX on Android / iOS / supported browsers: attach the actual PNG invoice image directly!
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const canShareFile =
      typeof navigator.canShare === 'function' ? navigator.canShare({ files: [file] }) : false;
    if (canShareFile) {
      await navigator.share({
        title: filename,
        text: summaryText,
        files: [file],
      });
      return 'native_share';
    }
  }

  // Fallback for desktop browsers: download the high-res PNG and open WhatsApp Web with prefilled invoice summary
  downloadBlob(blob, filename);
  const phone =
    payload.type === 'invoice'
      ? formatPakistanWhatsAppNumber(payload.invoice.customerMobile)
      : formatPakistanWhatsAppNumber(payload.payment.customerMobile);
  const encoded = encodeURIComponent(summaryText);
  const waUrl = phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
  const link = document.createElement('a');
  link.href = waUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  link.remove();
  return 'wa_link_with_download';
}

// =========================================================================
// TENANT-SCOPED FIREBASE STORAGE ARCHIVE (shops/{shopId}/invoices/{id}/...)
// =========================================================================
export async function archiveInvoiceFileToStorage(
  shopId: string,
  invoiceId: string,
  blob: Blob,
  filename: string,
  contentType: string,
): Promise<string> {
  if (!shopId || !invoiceId) {
    throw new Error('Missing shopId or invoiceId for Storage archive.');
  }
  const safeFile = filename.replace(/[^a-zA-Z0-9_.\-]/g, '_');
  const objectRef = ref(storage, `shops/${shopId}/invoices/${invoiceId}/${safeFile}`);
  await uploadBytes(objectRef, blob, {
    contentType,
    customMetadata: {
      tenantId: shopId,
      shopId,
      invoiceId,
    },
  });
  return objectRef.fullPath;
}
