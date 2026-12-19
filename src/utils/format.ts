import { NetworkId, Transaction, ServiceType } from '../types/vtu';

export function formatNaira(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

export function formatDateTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return new Intl.DateTimeFormat('en-NG', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function formatShortTime(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) {
    return `Today, ${new Intl.DateTimeFormat('en-NG', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date)}`;
  }
  return new Intl.DateTimeFormat('en-NG', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function normalizeNigerianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('234') && digits.length >= 13) {
    return '0' + digits.slice(3, 13);
  }
  return digits.slice(0, 11);
}

export function formatPhoneDisplay(raw: string): string {
  const clean = normalizeNigerianPhone(raw);
  if (clean.length === 11) {
    return `${clean.slice(0, 4)} ${clean.slice(4, 7)} ${clean.slice(7)}`;
  }
  return clean;
}

export function isValidNigerianPhone(raw: string): boolean {
  const clean = normalizeNigerianPhone(raw);
  return /^0[789][01]\d{8}$/.test(clean);
}

const MTN_PREFIXES = new Set([
  '0803', '0806', '0703', '0706', '0810', '0813', '0814', '0816', '0903', '0906', '0913', '0916', '0704',
]);
const AIRTEL_PREFIXES = new Set([
  '0802', '0808', '0708', '0812', '0701', '0901', '0902', '0904', '0907', '0912',
]);
const GLO_PREFIXES = new Set([
  '0805', '0807', '0705', '0811', '0815', '0905', '0915',
]);
const NINE_MOBILE_PREFIXES = new Set([
  '0809', '0817', '0818', '0908', '0909',
]);

export function detectNigerianNetwork(phone: string): NetworkId | null {
  const clean = normalizeNigerianPhone(phone);
  if (clean.length < 4) return null;
  const prefix = clean.slice(0, 4);
  if (MTN_PREFIXES.has(prefix)) return NetworkId.MTN;
  if (AIRTEL_PREFIXES.has(prefix)) return NetworkId.AIRTEL;
  if (GLO_PREFIXES.has(prefix)) return NetworkId.GLO;
  if (NINE_MOBILE_PREFIXES.has(prefix)) return NetworkId.NINE_MOBILE;
  return null;
}

export function getNetworkName(network: NetworkId): string {
  switch (network) {
    case NetworkId.MTN:
      return 'MTN';
    case NetworkId.AIRTEL:
      return 'Airtel';
    case NetworkId.GLO:
      return 'Glo';
    case NetworkId.NINE_MOBILE:
      return '9mobile';
  }
}

export function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function generateReference(prefix = 'BBD'): string {
  const now = new Date();
  const stamp = `${now.getFullYear().toString().slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `${prefix}-${stamp}-${rand}`;
}

/**
 * Duplicate-purchase protection:
 * Flags if the user attempted the exact same recipient + amount + service within 2 minutes.
 */
export function findRecentDuplicateTransaction(
  transactions: Transaction[],
  service: ServiceType,
  recipient: string,
  amount: number
): Transaction | null {
  const twoMinutesAgo = Date.now() - 2 * 60 * 1000;
  const normalizedTarget = recipient.replace(/\s+/g, '').toLowerCase();

  return (
    transactions.find((tx) => {
      if (tx.service !== service) return false;
      if (tx.amount !== amount) return false;
      const txTime = new Date(tx.createdAt).getTime();
      if (Number.isNaN(txTime) || txTime < twoMinutesAgo) return false;
      return tx.recipient.replace(/\s+/g, '').toLowerCase() === normalizedTarget;
    }) ?? null
  );
}

/**
 * Salted SHA-256 hash so 4-digit PINs are NEVER stored in plain text.
 * Synchronous pure-TypeScript SHA-256 implementation (FIPS 180-4) so it works
 * cleanly across all browser/iframe contexts without requiring HTTPS subtle crypto.
 */
function sha256(message: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Int32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      w[t] = view.getInt32(i + t * 4, false);
    }
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
      const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
    }

    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) | 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0;
      d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }

    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => (n >>> 0).toString(16).padStart(8, '0'))
    .join('');
}

export function createSalt(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

export function hashPin(pin: string, salt: string): string {
  return sha256(`babadata_v1:${salt}:${pin}`);
}

export function verifyPin(pin: string, salt: string, expectedHash: string): boolean {
  return hashPin(pin, salt) === expectedHash;
}
