import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Database, FileSpreadsheet, KeyRound, MessageSquare, RotateCcw, Save } from 'lucide-react';
import { changePin } from '../api/client';
import type { WorkspaceSettings } from '../types';
import { PRICING, formatRp } from '../utils/pricing';
import { DEFAULT_ADMIN_PHONE } from '../utils/whatsapp';

export const DEFAULT_ELDRAS6_SHEET_URL =
  'https://script.google.com/macros/s/AKfycbz3sAtSUtn0hSzGlPKjnK9HlKRpXdeMNFZ0Hi0SfVecWS6Nq9HDmOuOCKX51P3drA/exec';

interface SettingsViewProps {
  settings: WorkspaceSettings;
  legacyLocalCount: number;
  migratingLegacy: boolean;
  onSaveSettings: (updates: {
    kosName: string;
    adminPhone: string;
    sheetWebAppUrl: string;
    waGatewayUrl: string;
    waGatewayToken?: string;
    autoWaOnCheckIn: boolean;
    autoWaOnCheckOut: boolean;
  }) => Promise<void>;
  onMigrateLegacyLocalData: () => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const APPS_SCRIPT_TEMPLATE = `function doPost(e) {
  var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  var data = JSON.parse(e.postData.contents);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow([
      "ID", "Check-In", "Check-Out", "Penghuni", "No HP",
      "Kamar", "Tipe", "Jumlah Orang", "Durasi",
      "Tarif Normal", "Total Akhir", "Status Nego"
    ]);
  }
  sheet.appendRow([
    data.id, data.checkInText, data.checkOutText, data.guestName, data.guestPhone || "-",
    data.roomNumber, data.roomType, data.occupancy, data.durationText,
    data.normalTotal, data.total, data.isNego ? "Nego" : "Normal"
  ]);
  return ContentService.createTextOutput(JSON.stringify({ status: "ok" }))
    .setMimeType(ContentService.MimeType.JSON);
}`;

export function SettingsView({
  settings,
  legacyLocalCount,
  migratingLegacy,
  onSaveSettings,
  onMigrateLegacyLocalData,
  onNotify,
}: SettingsViewProps) {
  const [kosName, setKosName] = useState(settings.kosName);
  const [adminPhone, setAdminPhone] = useState(settings.adminPhone || DEFAULT_ADMIN_PHONE);
  const [sheetUrl, setSheetUrl] = useState(settings.sheetWebAppUrl || DEFAULT_ELDRAS6_SHEET_URL);
  const [waGatewayUrl, setWaGatewayUrl] = useState(settings.waGatewayUrl || '');
  const [waGatewayToken, setWaGatewayToken] = useState('');
  const [autoWaOnCheckIn, setAutoWaOnCheckIn] = useState(settings.autoWaOnCheckIn);
  const [autoWaOnCheckOut, setAutoWaOnCheckOut] = useState(settings.autoWaOnCheckOut);
  const [saving, setSaving] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  useEffect(() => {
    setKosName(settings.kosName);
    setAdminPhone(settings.adminPhone || DEFAULT_ADMIN_PHONE);
    setSheetUrl(settings.sheetWebAppUrl || DEFAULT_ELDRAS6_SHEET_URL);
    setWaGatewayUrl(settings.waGatewayUrl || '');
    setAutoWaOnCheckIn(settings.autoWaOnCheckIn);
    setAutoWaOnCheckOut(settings.autoWaOnCheckOut);
  }, [settings]);

  const handleSubmitSettings = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = kosName.trim().slice(0, 80) || 'Eldras6';
    const cleanAdmin = adminPhone.trim().slice(0, 30) || DEFAULT_ADMIN_PHONE;
    const cleanUrl = sheetUrl.trim().slice(0, 500) || DEFAULT_ELDRAS6_SHEET_URL;
    const cleanWaUrl = waGatewayUrl.trim().slice(0, 500);

    if (!cleanUrl.startsWith('https://')) {
      onNotify('error', 'URL Web App Google Sheets harus diawali dengan https://');
      return;
    }
    if (cleanWaUrl !== '' && !cleanWaUrl.startsWith('https://')) {
      onNotify('error', 'URL WhatsApp Gateway harus diawali dengan https://');
      return;
    }

    setSaving(true);
    await onSaveSettings({
      kosName: cleanName,
      adminPhone: cleanAdmin,
      sheetWebAppUrl: cleanUrl,
      waGatewayUrl: cleanWaUrl,
      autoWaOnCheckIn,
      autoWaOnCheckOut,
      ...(waGatewayToken.trim() ? { waGatewayToken: waGatewayToken.trim() } : {}),
    });
    setWaGatewayToken('');
    setSaving(false);
  };

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(currentPin)) {
      onNotify('error', 'PIN saat ini harus 4 angka.');
      return;
    }
    if (!/^\d{4}$/.test(newPin)) {
      onNotify('error', 'PIN baru harus terdiri dari 4 angka.');
      return;
    }
    if (newPin !== confirmNewPin) {
      onNotify('error', 'Konfirmasi PIN baru tidak cocok.');
      return;
    }

    setSavingPin(true);
    try {
      await changePin(currentPin, newPin);
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      onNotify('success', 'PIN akses 4 angka berhasil diperbarui.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal memperbarui PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_TEMPLATE);
      setCopiedScript(true);
      onNotify('success', 'Kode Google Apps Script disalin ke clipboard.');
      setTimeout(() => setCopiedScript(false), 2000);
    } catch {
      onNotify('error', 'Gagal menyalin kode ke clipboard.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      {legacyLocalCount > 0 && (
        <section className="bg-amber-50/70 border border-amber-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-white border border-amber-200 text-amber-700 shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Ditemukan {legacyLocalCount} Transaksi Lama di Browser Lokal
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Anda memiliki riwayat transaksi dari versi sebelumnya. Impor agar tersimpan permanen di sistem.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={migratingLegacy}
            onClick={onMigrateLegacyLocalData}
            className="px-4 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {migratingLegacy ? 'Mengimpor...' : `Impor ${legacyLocalCount} Data`}
          </button>
        </section>
      )}

      {/* Ubah PIN Akses 4 Angka */}
      <form
        onSubmit={handlePinSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700 shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Ubah PIN Akses (4 Angka)</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Ganti kata sandi masuk menjadi 4 angka baru sesuai keinginan Anda.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="currentPinInput" className="block text-xs font-semibold text-slate-700 mb-1.5">
              PIN Saat Ini
            </label>
            <input
              id="currentPinInput"
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full px-3.5 py-2 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div>
            <label htmlFor="newPinInput" className="block text-xs font-semibold text-slate-700 mb-1.5">
              PIN Baru (4 Angka)
            </label>
            <input
              id="newPinInput"
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full px-3.5 py-2 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div>
            <label htmlFor="confirmPinInput" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ulangi PIN Baru
            </label>
            <input
              id="confirmPinInput"
              type="password"
              inputMode="numeric"
              maxLength={4}
              pattern="\d{4}"
              required
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full px-3.5 py-2 text-sm font-mono tracking-widest bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        <div>
          <button
            type="submit"
            disabled={savingPin}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <KeyRound className="w-4 h-4" />
            {savingPin ? 'Menyimpan PIN...' : 'Simpan PIN Baru'}
          </button>
        </div>
      </form>

      {/* Pengaturan Properti, Google Sheets Melekat & Otomatisasi WhatsApp */}
      <form
        onSubmit={handleSubmitSettings}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex items-start gap-3 border-b border-slate-100 pb-4">
          <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Integrasi Spreadsheet &amp; Otomatisasi WhatsApp</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Spreadsheet Eldras6 melekat otomatis, lengkap dengan pengiriman WA saat check-in dan jatuh tempo check-out.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="kosNameInput" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Properti Kos
              </label>
              <input
                id="kosNameInput"
                type="text"
                required
                maxLength={80}
                value={kosName}
                onChange={(e) => setKosName(e.target.value)}
                placeholder="Eldras6"
                className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label htmlFor="adminPhoneInput" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nomor WhatsApp Admin (Untuk Pesan Check-Out)
              </label>
              <input
                id="adminPhoneInput"
                type="tel"
                required
                maxLength={30}
                value={adminPhone}
                onChange={(e) => setAdminPhone(e.target.value)}
                placeholder="+6281211109277"
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="sheetUrlInput" className="block text-xs font-semibold text-slate-700">
                Link Google Spreadsheet (Web App URL)
              </label>
              <button
                type="button"
                onClick={() => setSheetUrl(DEFAULT_ELDRAS6_SHEET_URL)}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-800 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset Link Bawaan
              </button>
            </div>
            <input
              id="sheetUrlInput"
              type="url"
              required
              maxLength={500}
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <p className="text-xs text-emerald-700 font-medium mt-1.5">
              Status: Terhubung dan melekat otomatis setiap transaksi baru.
            </p>
          </div>

          {/* Otomatisasi WhatsApp */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex items-center gap-2 text-slate-900">
              <MessageSquare className="w-4 h-4 text-emerald-600" />
              <h3 className="text-sm font-bold">Otomatisasi WhatsApp Pengunjung</h3>
            </div>

            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoWaOnCheckIn}
                  onChange={(e) => setAutoWaOnCheckIn(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>Otomatis kirim rincian harga ke WA pengunjung saat transaksi check-in disimpan</span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoWaOnCheckOut}
                  onChange={(e) => setAutoWaOnCheckOut(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
                />
                <span>
                  Otomatis kirim notifikasi selesai menginap + kontak Admin ({adminPhone}) saat waktu check-out tiba
                </span>
              </label>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Tanpa Gateway API, pengiriman menggunakan aplikasi WhatsApp yang sudah terpasang di perangkat Anda tanpa membuka tab baru. Untuk pengiriman otomatis 100% di latar belakang saat waktu check-out tiba, isi URL &amp; Token Gateway (misalnya Fonnte) di bawah ini.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="waGatewayUrl" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Endpoint URL Gateway WhatsApp
                </label>
                <input
                  id="waGatewayUrl"
                  type="url"
                  maxLength={500}
                  value={waGatewayUrl}
                  onChange={(e) => setWaGatewayUrl(e.target.value)}
                  placeholder="https://api.fonnte.com/send"
                  className="w-full px-3.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div>
                <label htmlFor="waGatewayToken" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  API Token {settings.hasWaGatewayToken ? '(Sudah Tersimpan)' : ''}
                </label>
                <input
                  id="waGatewayToken"
                  type="password"
                  maxLength={500}
                  value={waGatewayToken}
                  onChange={(e) => setWaGatewayToken(e.target.value)}
                  placeholder={settings.hasWaGatewayToken ? 'Biarkan kosong jika tidak diubah' : 'Tempel Token API Gateway'}
                  className="w-full px-3.5 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Panduan Apps Script */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">Template Google Apps Script</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Referensi struktur kolom yang dikirim aplikasi ke Google Spreadsheet Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyScript}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedScript ? 'Tersalin' : 'Salin Kode Script'}
          </button>
        </div>

        <pre className="bg-slate-900 text-slate-100 p-4 rounded-lg text-xs font-mono overflow-x-auto leading-relaxed">
          {APPS_SCRIPT_TEMPLATE}
        </pre>
      </section>

      {/* Referensi Tarif Resmi */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-base font-bold text-slate-900">Daftar Tarif Resmi Kos Eldras6</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tarif acuan yang digunakan oleh kalkulator kasir otomatis.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs font-semibold border-b border-slate-200">
                <th className="py-3 px-6">Tipe Kamar</th>
                <th className="py-3 px-6">Paket</th>
                <th className="py-3 px-6 text-right">1 Orang</th>
                <th className="py-3 px-6 text-right">Tambahan (&gt;1 Orang)</th>
                <th className="py-3 px-6 text-right">Total (&gt;1 Orang)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-mono tabular-nums text-xs">
              {(['AC', 'NON_AC'] as const).map((type) =>
                (['harian', 'mingguan', 'bulanan'] as const).map((pkg) => {
                  const rate = PRICING[type][pkg];
                  return (
                    <tr key={`${type}-${pkg}`} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-sans font-semibold text-slate-900">
                        {type === 'AC' ? 'Kamar Ber-AC' : 'Kamar Non-AC'}
                      </td>
                      <td className="py-3 px-6 font-sans text-slate-600">
                        {rate.label} ({rate.hint})
                      </td>
                      <td className="py-3 px-6 text-right font-semibold text-slate-900">
                        {formatRp(rate.base)}
                      </td>
                      <td className="py-3 px-6 text-right text-amber-700">
                        + {formatRp(rate.extra)}
                      </td>
                      <td className="py-3 px-6 text-right font-bold text-indigo-700">
                        {formatRp(rate.base + rate.extra)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
