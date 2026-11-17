import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Blueprint validation constants synchronized with firebase-blueprint.json
export const FIELD_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  SHOP_NAME_MAX: 120,
  PRODUCT_NAME_MAX: 140,
  BARCODE_MAX: 64,
  BARCODES_ARRAY_MAX: 10,
  CATEGORY_NAME_MAX: 80,
  SUPPLIER_NAME_MAX: 120,
  DESCRIPTION_MAX: 500,
  REASON_MAX: 240,
  NOTES_MAX: 300,
  IMAGE_MAX: 60000,
} as const;

export function formatCurrency(amount: number, currency = 'NGN', locale = 'en-NG'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `₦${safe.toLocaleString('en-NG', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-NG').format(Number.isFinite(value) ? value : 0);
}

export function formatDate(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

export function formatDateTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function isTodayIso(iso: string): boolean {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

export function generateId(prefix = 'sf'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function generateReceiptNumber(): string {
  const now = new Date();
  const y = now.getFullYear().toString().slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `SF-${y}${m}${d}-${rand}`;
}

export function generateInternalBarcode(): string {
  const digits = `${Date.now().toString().slice(-8)}${Math.floor(1000 + Math.random() * 9000)}`;
  return `200${digits.slice(0, 9)}`;
}

/**
 * Sanitizes any barcode string into a valid Firestore document ID matching ^[a-zA-Z0-9_-]+$
 */
export function sanitizeBarcodeKey(barcode: string): string {
  const trimmed = barcode.trim();
  const hex = Array.from(trimmed)
    .map((c) => c.charCodeAt(0).toString(16).padStart(2, '0'))
    .join('');
  return `bc_${hex}`.slice(0, 120);
}

export function getOrCreateDeviceId(): string {
  const key = 'shopflow_device_id';
  let id = localStorage.getItem(key);
  if (!id || !FIELD_LIMITS.ID_PATTERN.test(id)) {
    id = generateId('dev');
    localStorage.setItem(key, id);
  }
  return id;
}

export function getDeviceDefaultName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone POS';
  if (/iPad/i.test(ua)) return 'iPad Terminal';
  if (/Android/i.test(ua)) return 'Android Mobile POS';
  if (/Mac/i.test(ua)) return 'Mac Desktop Counter';
  if (/Windows/i.test(ua)) return 'Windows Counter PC';
  if (/Linux/i.test(ua)) return 'Linux Counter Terminal';
  return 'ShopFlow Web Terminal';
}

export async function compressImageFile(file: File, maxDim = 260, quality = 0.75): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        if (dataUrl.length > FIELD_LIMITS.IMAGE_MAX) {
          resolve(canvas.toDataURL('image/jpeg', 0.45).slice(0, FIELD_LIMITS.IMAGE_MAX));
        } else {
          resolve(dataUrl);
        }
      };
      img.onerror = () => reject(new Error('Could not decode image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

let audioCtx: AudioContext | null = null;

export function playScanBeep(success = true): void {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') {
      void audioCtx.resume();
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = success ? 'sine' : 'sawtooth';
    osc.frequency.setValueAtTime(success ? 1480 : 320, audioCtx.currentTime);
    gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (success ? 0.11 : 0.24));
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + (success ? 0.12 : 0.25));
  } catch {
    // Ignore audio errors when autoplay is blocked
  }
}
