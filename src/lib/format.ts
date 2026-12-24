import { Timestamp } from 'firebase/firestore';
import { Subscription, SubscriptionPlanId } from './types';

export function formatPKR(amount: number, includeDecimal = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = new Intl.NumberFormat('en-PK', {
    minimumFractionDigits: includeDecimal ? 2 : 0,
    maximumFractionDigits: includeDecimal ? 2 : 0,
  }).format(Math.round(includeDecimal ? safe * 100 : safe) / (includeDecimal ? 100 : 1));
  return `Rs. ${formatted}`;
}

export function formatNumber(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  return new Intl.NumberFormat('en-PK').format(safe);
}

export function timestampToDate(ts?: Timestamp | Date | null): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof (ts as Timestamp).toDate === 'function') {
    return (ts as Timestamp).toDate();
  }
  return null;
}

export function formatDate(ts?: Timestamp | Date | string | null): string {
  if (!ts) return '—';
  const d = typeof ts === 'string' ? new Date(ts) : timestampToDate(ts);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(ts?: Timestamp | Date | string | null): string {
  if (!ts) return '—';
  const d = typeof ts === 'string' ? new Date(ts) : timestampToDate(ts);
  if (!d || Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateId(prefix: string): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const randomBytes = new Uint8Array(8);
  crypto.getRandomValues(randomBytes);
  let suffix = '';
  for (let i = 0; i < randomBytes.length; i++) {
    suffix += chars[randomBytes[i] % chars.length];
  }
  const timePart = Date.now().toString(36).toUpperCase().slice(-5);
  return `${prefix}_${timePart}${suffix}`;
}

export function generateInvoiceNumber(prefix: string): string {
  const cleanPrefix = (prefix || 'INV').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6) || 'INV';
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)));
  return `${cleanPrefix}-${yy}${mm}${dd}-${rand}`;
}

export function generateReceiptNumber(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = String(Math.floor(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)));
  return `RCP-${yy}${mm}${dd}-${rand}`;
}

export function computeExpiryDate(plan: SubscriptionPlanId, baseDate: Date = new Date()): Date | null {
  if (plan === 'lifetime') return null;
  const result = new Date(baseDate.getTime());
  if (plan === 'six_months') {
    result.setMonth(result.getMonth() + 6);
  } else if (plan === 'one_year') {
    result.setFullYear(result.getFullYear() + 1);
  }
  return result;
}

export function getPlanLabel(plan?: SubscriptionPlanId): string {
  if (plan === 'six_months') return 'Six Months';
  if (plan === 'one_year') return 'One Year';
  if (plan === 'lifetime') return 'Lifetime';
  return 'Unknown';
}

export function isSubscriptionExpired(sub?: Subscription | null): boolean {
  if (!sub) return true;
  if (sub.status !== 'active') return true;
  if (sub.isLifetime || sub.plan === 'lifetime') return false;
  const exp = timestampToDate(sub.expiresAt);
  if (!exp) return true;
  return exp.getTime() <= Date.now();
}

export function daysUntilExpiry(sub?: Subscription | null): number | null {
  if (!sub || sub.isLifetime || sub.plan === 'lifetime') return null;
  const exp = timestampToDate(sub.expiresAt);
  if (!exp) return 0;
  return Math.ceil((exp.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

export function downloadCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (v: string | number) => {
    const str = String(v ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function compressLogoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please select a valid image file (PNG, JPG, or WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 240;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not process image.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/webp', 0.82);
        if (!dataUrl.startsWith('data:image/webp')) {
          dataUrl = canvas.toDataURL('image/png');
        }
        if (dataUrl.length > 200000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        if (dataUrl.length > 215000) {
          reject(new Error('Image is still too large. Please use a simpler logo under 150KB.'));
          return;
        }
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('Could not read the selected image.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function sanitizeCsvString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}
