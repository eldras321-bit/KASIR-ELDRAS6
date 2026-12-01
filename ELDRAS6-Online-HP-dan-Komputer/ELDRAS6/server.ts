import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT || 3000);
const INITIAL_PIN = /^\\d{4}$/.test(process.env.ELDRAS6_INITIAL_PIN || '') ? process.env.ELDRAS6_INITIAL_PIN! : '6601';
const IS_PROD = process.env.NODE_ENV === 'production';

export const EMBEDDED_SHEET_URL =
  'https://script.google.com/macros/s/AKfycbz3sAtSUtn0hSzGlPKjnK9HlKRpXdeMNFZ0Hi0SfVecWS6Nq9HDmOuOCKX51P3drA/exec';
export const DEFAULT_ADMIN_PHONE = '+6281211109277';

type WaDeliveryStatus = 'pending' | 'sent' | 'failed' | 'no_phone' | 'queued_app';

interface StoredTransaction {
  id: string;
  ownerId: string;
  date: string;
  checkInTime: string;
  checkInText: string;
  checkOutText: string;
  checkOutTimestamp: number;
  checkedOutDone: boolean;
  guestName: string;
  guestPhone?: string;
  roomNumber: string;
  roomType: 'AC' | 'NON_AC';
  occupancy: '1 Orang' | '>1 Orang';
  durationType: 'harian' | 'mingguan' | 'bulanan';
  durationQty: number;
  durationText: string;
  normalTotal: number;
  total: number;
  isNego: boolean;
  notes?: string;
  checkInWaStatus?: WaDeliveryStatus;
  checkOutWaStatus?: WaDeliveryStatus;
  checkOutWaSentAtMs?: number;
  createdAtMs: number;
  updatedAtMs: number;
}

interface StoredSettings {
  kosName: string;
  adminPhone: string;
  sheetWebAppUrl: string;
  waGatewayUrl: string;
  waGatewayToken: string;
  autoWaOnCheckIn: boolean;
  autoWaOnCheckOut: boolean;
}

interface DatabaseSchema {
  pinHash: string;
  settings: StoredSettings;
  transactions: StoredTransaction[];
}

const DATA_DIR = path.resolve(process.env.ELDRAS6_DATA_DIR || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'eldras6-db.json');

function hashPin(pin: string): string {
  return crypto.createHash('sha256').update(`eldras6_pin:${pin}`).digest('hex');
}

function createInitialDb(): DatabaseSchema {
  return {
    pinHash: hashPin(INITIAL_PIN),
    settings: {
      kosName: 'Eldras6',
      adminPhone: DEFAULT_ADMIN_PHONE,
      sheetWebAppUrl: EMBEDDED_SHEET_URL,
      waGatewayUrl: '',
      waGatewayToken: '',
      autoWaOnCheckIn: true,
      autoWaOnCheckOut: true,
    },
    transactions: [],
  };
}

function readDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_FILE)) {
      const initial = createInitialDb();
      fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf8');
      return initial;
    }
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
    const defaults = createInitialDb();
    return {
      pinHash: typeof parsed.pinHash === 'string' && parsed.pinHash ? parsed.pinHash : defaults.pinHash,
      settings: {
        kosName: parsed.settings?.kosName || defaults.settings.kosName,
        adminPhone: parsed.settings?.adminPhone || DEFAULT_ADMIN_PHONE,
        sheetWebAppUrl:
          typeof parsed.settings?.sheetWebAppUrl === 'string' && parsed.settings.sheetWebAppUrl.trim()
            ? parsed.settings.sheetWebAppUrl
            : EMBEDDED_SHEET_URL,
        waGatewayUrl: parsed.settings?.waGatewayUrl || '',
        waGatewayToken: parsed.settings?.waGatewayToken || '',
        autoWaOnCheckIn:
          typeof parsed.settings?.autoWaOnCheckIn === 'boolean' ? parsed.settings.autoWaOnCheckIn : true,
        autoWaOnCheckOut:
          typeof parsed.settings?.autoWaOnCheckOut === 'boolean' ? parsed.settings.autoWaOnCheckOut : true,
      },
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
    };
  } catch (error) {
    console.error('Failed to read DB file, using fresh state:', error);
    return createInitialDb();
  }
}

function writeDb(db: DatabaseSchema): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tempFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tempFile, DB_FILE);
}

const activeSessions = new Map<string, number>();
const pinAttempts = new Map<string, { count: number; resetAt: number }>();
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30;

function issueSessionToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  activeSessions.set(token, Date.now() + SESSION_TTL_MS);
  return token;
}

function isTokenValid(token: string | undefined): boolean {
  if (!token) return false;
  const expiry = activeSessions.get(token);
  if (!expiry) return false;
  if (Date.now() > expiry) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

function extractToken(req: Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = req.headers.cookie;
  if (cookieHeader) {
    const parts = cookieHeader.split(';');
    for (const part of parts) {
      const [key, ...rest] = part.trim().split('=');
      if (key === 'eldras6_session') {
        return decodeURIComponent(rest.join('='));
      }
    }
  }
  return undefined;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractToken(req);
  if (!isTokenValid(token)) {
    res.status(401).json({ error: 'Sesi terkunci. Masukkan PIN akses.' });
    return;
  }
  next();
}

function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

function formatRpServer(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function buildCheckInWaText(tx: StoredTransaction, settings: StoredSettings): string {
  const lines = [
    `*RINCIAN SEWA KAMAR - KOS ${settings.kosName.toUpperCase()}*`,
    ``,
    `Halo *${tx.guestName}*, berikut rincian sewa kamar Anda:`,
    `• Kamar: *${tx.roomNumber}* (${tx.roomType === 'AC' ? 'Ber-AC' : 'Non-AC'})`,
    `• Penghuni: ${tx.occupancy}`,
    `• Durasi: ${tx.durationText}`,
    `• Check-In: ${tx.checkInText}`,
    `• Batas Check-Out: ${tx.checkOutText}`,
  ];
  if (tx.isNego && tx.normalTotal !== tx.total) {
    lines.push(`• Tarif Normal: ${formatRpServer(tx.normalTotal)}`);
    lines.push(`• *Total Tagihan (Nego): ${formatRpServer(tx.total)}*`);
  } else {
    lines.push(`• *Total Tagihan: ${formatRpServer(tx.total)}*`);
  }
  if (tx.notes) {
    lines.push(`• Catatan: ${tx.notes}`);
  }
  lines.push(``);
  lines.push(`Jika memerlukan bantuan, hubungi Admin: ${settings.adminPhone || DEFAULT_ADMIN_PHONE}`);
  lines.push(`Terima kasih telah menginap di Kos ${settings.kosName}.`);
  return lines.join('\n');
}

function buildCheckOutWaText(tx: StoredTransaction, settings: StoredSettings): string {
  const adminContact = settings.adminPhone || DEFAULT_ADMIN_PHONE;
  return [
    `*PEMBERITAHUAN CHECK-OUT - KOS ${settings.kosName.toUpperCase()}*`,
    ``,
    `Halo *${tx.guestName}*,`,
    `Waktu menginap Anda di *${tx.roomNumber}* (batas waktu: ${tx.checkOutText}) sudah selesai.`,
    ``,
    `Silakan melakukan konfirmasi check-out atau hubungi Admin jika ingin memperpanjang masa sewa di nomor: *${adminContact}*.`,
    ``,
    `Terima kasih telah menginap di Kos ${settings.kosName}.`,
  ].join('\n');
}

async function sendViaGateway(
  settings: StoredSettings,
  normalizedPhone: string,
  message: string
): Promise<{ ok: boolean; error?: string }> {
  if (!settings.waGatewayUrl && !settings.waGatewayToken) {
    return { ok: false, error: 'NO_GATEWAY' };
  }
  const targetUrl = settings.waGatewayUrl || 'https://api.fonnte.com/send';
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (settings.waGatewayToken) {
      headers.Authorization = settings.waGatewayToken;
    }
    const apiRes = await fetch(targetUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        target: normalizedPhone,
        phone: normalizedPhone,
        message,
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (apiRes.ok) {
      return { ok: true };
    }
    const errText = await apiRes.text().catch(() => '');
    return { ok: false, error: `HTTP ${apiRes.status}: ${errText.slice(0, 120)}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Timeout' };
  }
}

async function syncToAppsScript(url: string, payload: StoredTransaction): Promise<boolean> {
  if (!url || !url.startsWith('https://')) return false;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      redirect: 'follow',
      signal: AbortSignal.timeout(8000),
    });
    return response.ok || response.status === 302;
  } catch (err) {
    console.error('Google Sheets sync warning:', err);
    return false;
  }
}

// Background scheduler: automatically sends check-out ended WhatsApp notifications via gateway when due
let checkoutSweepRunning = false;
async function runCheckOutWaSweep(): Promise<void> {
  if (checkoutSweepRunning) return;
  checkoutSweepRunning = true;
  try {
    const db = readDb();
    if (!db.settings.autoWaOnCheckOut) return;
    const hasGateway = Boolean(db.settings.waGatewayUrl || db.settings.waGatewayToken);
    if (!hasGateway) return;

    const now = Date.now();
    let changed = false;

    for (const tx of db.transactions) {
      if (tx.checkedOutDone) continue;
      if (!tx.checkOutTimestamp || now < tx.checkOutTimestamp) continue;
      if (tx.checkOutWaStatus === 'sent') continue;

      const phone = normalizePhone(tx.guestPhone || '');
      if (!phone || phone.length < 9) {
        if (tx.checkOutWaStatus !== 'no_phone') {
          tx.checkOutWaStatus = 'no_phone';
          changed = true;
        }
        continue;
      }

      const msg = buildCheckOutWaText(tx, db.settings);
      const res = await sendViaGateway(db.settings, phone, msg);
      if (res.ok) {
        tx.checkOutWaStatus = 'sent';
        tx.checkOutWaSentAtMs = Date.now();
        tx.updatedAtMs = Date.now();
        changed = true;
      } else {
        tx.checkOutWaStatus = 'failed';
        tx.updatedAtMs = Date.now();
        changed = true;
      }
    }

    if (changed) {
      writeDb(db);
    }
  } finally {
    checkoutSweepRunning = false;
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Start automated background check-out WhatsApp sweep every 20 seconds
  setInterval(() => {
    void runCheckOutWaSweep();
  }, 20000);

  app.get('/api/auth/status', (req, res) => {
    const token = extractToken(req);
    res.json({ authenticated: isTokenValid(token) });
  });

  app.post('/api/auth/verify', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const nowAttempt = Date.now();
    const attempt = pinAttempts.get(ip);
    if (attempt && attempt.resetAt > nowAttempt && attempt.count >= 8) {
      res.status(429).json({ error: 'Terlalu banyak percobaan. Coba lagi dalam 15 menit.' });
      return;
    }
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    if (!/^\d{4}$/.test(pin)) {
      res.status(400).json({ error: 'PIN harus berupa 4 digit angka.' });
      return;
    }
    const db = readDb();
    if (hashPin(pin) !== db.pinHash) {
      const current = pinAttempts.get(ip);
      if (!current || current.resetAt <= nowAttempt) {
        pinAttempts.set(ip, { count: 1, resetAt: nowAttempt + 15 * 60 * 1000 });
      } else {
        current.count += 1;
      }
      res.status(401).json({ error: 'PIN salah. Silakan coba lagi.' });
      return;
    }
    pinAttempts.delete(ip);
    const token = issueSessionToken();
    res.setHeader(
      'Set-Cookie',
      `eldras6_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; ${IS_PROD ? 'Secure; ' : ''}Max-Age=${60 * 60 * 24 * 30}`
    );
    res.json({ ok: true, token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractToken(req);
    if (token) {
      activeSessions.delete(token);
    }
    res.setHeader('Set-Cookie', 'eldras6_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.post('/api/auth/change-pin', requireAuth, (req, res) => {
    const currentPin = typeof req.body?.currentPin === 'string' ? req.body.currentPin.trim() : '';
    const newPin = typeof req.body?.newPin === 'string' ? req.body.newPin.trim() : '';

    if (!/^\d{4}$/.test(currentPin) || !/^\d{4}$/.test(newPin)) {
      res.status(400).json({ error: 'PIN lama dan PIN baru harus terdiri dari 4 angka.' });
      return;
    }

    const db = readDb();
    if (hashPin(currentPin) !== db.pinHash) {
      res.status(403).json({ error: 'PIN saat ini tidak sesuai.' });
      return;
    }

    db.pinHash = hashPin(newPin);
    writeDb(db);
    res.json({ ok: true });
  });

  app.get('/api/transactions', requireAuth, async (_req, res) => {
    await runCheckOutWaSweep();
    const db = readDb();
    const sorted = [...db.transactions].sort((a, b) => {
      if (a.date !== b.date) return b.date.localeCompare(a.date);
      return (b.createdAtMs || 0) - (a.createdAtMs || 0);
    });
    res.json({ transactions: sorted });
  });

  app.post('/api/transactions', requireAuth, async (req, res) => {
    const body = req.body || {};
    const guestName = String(body.guestName || '').trim().slice(0, 100);
    const roomNumber = String(body.roomNumber || '').trim().slice(0, 50);
    const date = String(body.date || '').trim();
    const checkInTime = String(body.checkInTime || '').trim();

    if (!guestName || !roomNumber || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(checkInTime)) {
      res.status(400).json({ error: 'Data transaksi tidak lengkap atau format tanggal/jam tidak valid.' });
      return;
    }

    const roomType = body.roomType === 'NON_AC' ? 'NON_AC' : 'AC';
    const occupancy = body.occupancy === '>1 Orang' ? '>1 Orang' : '1 Orang';
    const durationType =
      body.durationType === 'mingguan' || body.durationType === 'bulanan' ? body.durationType : 'harian';
    const durationQty = Math.max(1, Math.min(365, Math.floor(Number(body.durationQty) || 1)));
    const now = Date.now();
    const guestPhone = String(body.guestPhone || '').trim().slice(0, 30);
    const normalizedPhone = normalizePhone(guestPhone);

    const db = readDb();

    const newTx: StoredTransaction = {
      id: `tx_${now}_${crypto.randomBytes(3).toString('hex')}`,
      ownerId: 'eldras6_kasir',
      date,
      checkInTime,
      checkInText: String(body.checkInText || `${date} ${checkInTime}`).slice(0, 32),
      checkOutText: String(body.checkOutText || '-').slice(0, 32),
      checkOutTimestamp: Number(body.checkOutTimestamp) || now + 24 * 3600 * 1000,
      checkedOutDone: false,
      guestName,
      guestPhone,
      roomNumber,
      roomType,
      occupancy,
      durationType,
      durationQty,
      durationText: String(body.durationText || `${durationQty}`).slice(0, 32),
      normalTotal: Math.max(0, Number(body.normalTotal) || 0),
      total: Math.max(0, Number(body.total) || 0),
      isNego: Boolean(body.isNego),
      notes: String(body.notes || '').trim().slice(0, 300),
      checkInWaStatus: normalizedPhone.length >= 9 ? 'pending' : 'no_phone',
      checkOutWaStatus: normalizedPhone.length >= 9 ? 'pending' : 'no_phone',
      createdAtMs: now,
      updatedAtMs: now,
    };

    let waAutoSent = false;
    const sendOnCheckIn = body.autoSendWa !== false && db.settings.autoWaOnCheckIn;
    const hasGateway = Boolean(db.settings.waGatewayUrl || db.settings.waGatewayToken);

    if (sendOnCheckIn && normalizedPhone.length >= 9) {
      if (hasGateway) {
        const msg = buildCheckInWaText(newTx, db.settings);
        const waRes = await sendViaGateway(db.settings, normalizedPhone, msg);
        if (waRes.ok) {
          newTx.checkInWaStatus = 'sent';
          waAutoSent = true;
        } else {
          newTx.checkInWaStatus = 'failed';
        }
      } else {
        newTx.checkInWaStatus = 'queued_app';
      }
    }

    db.transactions.unshift(newTx);
    writeDb(db);

    const sheetSynced = await syncToAppsScript(db.settings.sheetWebAppUrl, newTx);
    res.status(201).json({
      transaction: newTx,
      sheetSynced,
      waAutoSent,
      hasGateway,
    });
  });

  app.patch('/api/transactions/:id', requireAuth, (req, res) => {
    const id = req.params.id;
    const db = readDb();
    const index = db.transactions.findIndex((t) => t.id === id);
    if (index === -1) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }

    const existing = db.transactions[index];
    const body = req.body || {};

    if (typeof body.checkedOutDone === 'boolean') {
      existing.checkedOutDone = body.checkedOutDone;
    }
    if (typeof body.guestName === 'string' && body.guestName.trim()) {
      existing.guestName = body.guestName.trim().slice(0, 100);
    }
    if (typeof body.guestPhone === 'string') {
      const cleanedPhone = body.guestPhone.trim().slice(0, 30);
      existing.guestPhone = cleanedPhone;
      const norm = normalizePhone(cleanedPhone);
      if (norm.length >= 9 && existing.checkOutWaStatus === 'no_phone') {
        existing.checkOutWaStatus = 'pending';
      }
    }
    if (typeof body.roomNumber === 'string' && body.roomNumber.trim()) {
      existing.roomNumber = body.roomNumber.trim().slice(0, 50);
    }
    if (typeof body.total === 'number' && body.total >= 0) {
      existing.total = body.total;
    }
    if (typeof body.isNego === 'boolean') {
      existing.isNego = body.isNego;
    }
    if (typeof body.notes === 'string') {
      existing.notes = body.notes.trim().slice(0, 300);
    }
    if (
      body.checkOutWaStatus === 'pending' ||
      body.checkOutWaStatus === 'sent' ||
      body.checkOutWaStatus === 'failed' ||
      body.checkOutWaStatus === 'queued_app'
    ) {
      existing.checkOutWaStatus = body.checkOutWaStatus;
      if (body.checkOutWaStatus === 'sent') {
        existing.checkOutWaSentAtMs = Date.now();
      }
    }
    if (
      body.checkInWaStatus === 'pending' ||
      body.checkInWaStatus === 'sent' ||
      body.checkInWaStatus === 'failed' ||
      body.checkInWaStatus === 'queued_app'
    ) {
      existing.checkInWaStatus = body.checkInWaStatus;
    }

    existing.updatedAtMs = Date.now();
    db.transactions[index] = existing;
    writeDb(db);
    res.json({ transaction: existing });
  });

  app.delete('/api/transactions/:id', requireAuth, (req, res) => {
    const id = req.params.id;
    const db = readDb();
    const next = db.transactions.filter((t) => t.id !== id);
    if (next.length === db.transactions.length) {
      res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
      return;
    }
    db.transactions = next;
    writeDb(db);
    res.json({ ok: true });
  });

  app.post('/api/transactions/import', requireAuth, (req, res) => {
    const items = Array.isArray(req.body?.transactions) ? req.body.transactions : [];
    const db = readDb();
    const existingIds = new Set(db.transactions.map((t) => t.id));
    let imported = 0;

    for (const raw of items.slice(0, 300)) {
      if (!raw || typeof raw !== 'object') continue;
      const now = Date.now();
      const id = String(raw.id || `imp_${now}_${imported}`).replace(/[^a-zA-Z0-9_-]/g, '_');
      if (existingIds.has(id)) continue;

      const phone = String(raw.guestPhone || '').slice(0, 30);
      const norm = normalizePhone(phone);

      const tx: StoredTransaction = {
        id,
        ownerId: 'eldras6_kasir',
        date:
          typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
            ? raw.date
            : new Date().toISOString().slice(0, 10),
        checkInTime:
          typeof raw.checkInTime === 'string' && /^\d{2}:\d{2}$/.test(raw.checkInTime)
            ? raw.checkInTime
            : '12:00',
        checkInText: String(raw.checkInText || raw.date || '-').slice(0, 32),
        checkOutText: String(raw.checkOutText || '-').slice(0, 32),
        checkOutTimestamp: Number(raw.checkOutTimestamp) || now + 24 * 3600 * 1000,
        checkedOutDone: Boolean(raw.checkedOutDone),
        guestName: String(raw.guestName || 'Penghuni').slice(0, 100),
        guestPhone: phone,
        roomNumber: String(raw.roomNumber || 'Kamar').slice(0, 50),
        roomType: raw.roomType === 'NON_AC' ? 'NON_AC' : 'AC',
        occupancy: raw.occupancy === '>1 Orang' ? '>1 Orang' : '1 Orang',
        durationType:
          raw.durationType === 'mingguan' || raw.durationType === 'bulanan' ? raw.durationType : 'harian',
        durationQty: Math.max(1, Math.min(365, Math.floor(Number(raw.durationQty) || 1))),
        durationText: String(raw.durationText || '1 Hari').slice(0, 32),
        normalTotal: Math.max(0, Number(raw.normalTotal ?? raw.total ?? 0)),
        total: Math.max(0, Number(raw.total ?? 0)),
        isNego: Boolean(raw.isNego),
        notes: String(raw.notes || '').slice(0, 300),
        checkOutWaStatus: raw.checkedOutDone ? 'sent' : norm.length >= 9 ? 'pending' : 'no_phone',
        createdAtMs: Number(raw.createdAtMs) || now,
        updatedAtMs: now,
      };
      db.transactions.push(tx);
      existingIds.add(id);
      imported += 1;
    }

    if (imported > 0) {
      writeDb(db);
    }
    res.json({ imported });
  });

  app.get('/api/settings', requireAuth, (_req, res) => {
    const db = readDb();
    res.json({
      kosName: db.settings.kosName,
      adminPhone: db.settings.adminPhone || DEFAULT_ADMIN_PHONE,
      sheetWebAppUrl: db.settings.sheetWebAppUrl,
      waGatewayUrl: db.settings.waGatewayUrl,
      hasWaGatewayToken: Boolean(db.settings.waGatewayToken),
      autoWaOnCheckIn: db.settings.autoWaOnCheckIn,
      autoWaOnCheckOut: db.settings.autoWaOnCheckOut,
    });
  });

  app.put('/api/settings', requireAuth, (req, res) => {
    const db = readDb();
    const body = req.body || {};

    if (typeof body.kosName === 'string' && body.kosName.trim()) {
      db.settings.kosName = body.kosName.trim().slice(0, 80);
    }
    if (typeof body.adminPhone === 'string' && body.adminPhone.trim()) {
      db.settings.adminPhone = body.adminPhone.trim().slice(0, 30);
    }
    if (typeof body.sheetWebAppUrl === 'string') {
      const cleanUrl = body.sheetWebAppUrl.trim().slice(0, 500);
      if (cleanUrl !== '' && !cleanUrl.startsWith('https://')) {
        res.status(400).json({ error: 'URL Google Sheets harus diawali https://' });
        return;
      }
      db.settings.sheetWebAppUrl = cleanUrl || EMBEDDED_SHEET_URL;
    }
    if (typeof body.waGatewayUrl === 'string') {
      const cleanWaUrl = body.waGatewayUrl.trim().slice(0, 500);
      if (cleanWaUrl !== '' && !cleanWaUrl.startsWith('https://')) {
        res.status(400).json({ error: 'URL WhatsApp Gateway harus diawali https://' });
        return;
      }
      db.settings.waGatewayUrl = cleanWaUrl;
    }
    if (typeof body.waGatewayToken === 'string') {
      db.settings.waGatewayToken = body.waGatewayToken.trim().slice(0, 500);
    }
    if (typeof body.autoWaOnCheckIn === 'boolean') {
      db.settings.autoWaOnCheckIn = body.autoWaOnCheckIn;
    }
    if (typeof body.autoWaOnCheckOut === 'boolean') {
      db.settings.autoWaOnCheckOut = body.autoWaOnCheckOut;
    }

    writeDb(db);
    res.json({
      kosName: db.settings.kosName,
      adminPhone: db.settings.adminPhone,
      sheetWebAppUrl: db.settings.sheetWebAppUrl,
      waGatewayUrl: db.settings.waGatewayUrl,
      hasWaGatewayToken: Boolean(db.settings.waGatewayToken),
      autoWaOnCheckIn: db.settings.autoWaOnCheckIn,
      autoWaOnCheckOut: db.settings.autoWaOnCheckOut,
    });
  });

  app.post('/api/whatsapp/send', requireAuth, async (req, res) => {
    const phoneRaw = String(req.body?.phone || '').trim();
    const message = String(req.body?.message || '').trim();
    const txId = typeof req.body?.txId === 'string' ? req.body.txId : undefined;
    const purpose = req.body?.purpose === 'checkout' ? 'checkout' : 'checkin';
    const normalizedPhone = normalizePhone(phoneRaw);

    if (!normalizedPhone || normalizedPhone.length < 9) {
      res.status(400).json({ error: 'Nomor WhatsApp pengunjung tidak valid.' });
      return;
    }
    if (!message) {
      res.status(400).json({ error: 'Isi pesan WhatsApp tidak boleh kosong.' });
      return;
    }

    const db = readDb();
    const hasGateway = Boolean(db.settings.waGatewayUrl || db.settings.waGatewayToken);

    if (hasGateway) {
      const gwResult = await sendViaGateway(db.settings, normalizedPhone, message);
      if (gwResult.ok) {
        if (txId) {
          const found = db.transactions.find((t) => t.id === txId);
          if (found) {
            if (purpose === 'checkout') {
              found.checkOutWaStatus = 'sent';
              found.checkOutWaSentAtMs = Date.now();
            } else {
              found.checkInWaStatus = 'sent';
            }
            found.updatedAtMs = Date.now();
            writeDb(db);
          }
        }
        res.json({ sent: true, mode: 'gateway', normalizedPhone });
        return;
      }
      res.status(502).json({
        error: `Gateway WhatsApp gagal mengirim (${gwResult.error || 'Error'}).`,
      });
      return;
    }

    res.json({
      sent: false,
      mode: 'existing_app_ready',
      normalizedPhone,
      message,
    });
  });

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Eldras6 server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
