import { useMemo, useState, type FormEvent } from 'react';
import { CalendarClock, Check, MessageSquare, RotateCcw, Sparkles } from 'lucide-react';
import type { DurationType, OccupancyType, RoomType, Transaction } from '../types';
import {
  PRICING,
  calculateRentalSummary,
  formatRp,
  getDefaultDateTime,
} from '../utils/pricing';
import { normalizeWhatsAppPhone } from '../utils/whatsapp';

interface CashierViewProps {
  activeTransactions: Transaction[];
  sheetConnected: boolean;
  autoWaOnCheckIn: boolean;
  onCreateTransaction: (payload: {
    date: string;
    checkInTime: string;
    checkInText: string;
    checkOutText: string;
    checkOutTimestamp: number;
    guestName: string;
    guestPhone: string;
    roomNumber: string;
    roomType: RoomType;
    occupancy: OccupancyType;
    durationType: DurationType;
    durationQty: number;
    durationText: string;
    normalTotal: number;
    total: number;
    isNego: boolean;
    notes: string;
    autoSendWa: boolean;
  }) => Promise<Transaction | null>;
  onOpenWhatsAppDraft: (draftTx: Transaction) => void;
}

export function CashierView({
  activeTransactions,
  sheetConnected,
  autoWaOnCheckIn,
  onCreateTransaction,
  onOpenWhatsAppDraft,
}: CashierViewProps) {
  const initialDT = useMemo(() => getDefaultDateTime(), []);

  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [roomType, setRoomType] = useState<RoomType>('AC');
  const [occupancy, setOccupancy] = useState<OccupancyType>('1 Orang');
  const [durationType, setDurationType] = useState<DurationType>('harian');
  const [durationQty, setDurationQty] = useState<number>(1);
  const [checkInDate, setCheckInDate] = useState(initialDT.date);
  const [checkInTime, setCheckInTime] = useState(initialDT.time);
  const [negoPriceInput, setNegoPriceInput] = useState('');
  const [notes, setNotes] = useState('');
  const [autoSendWa, setAutoSendWa] = useState<boolean>(autoWaOnCheckIn);
  const [submitting, setSubmitting] = useState(false);

  const calc = useMemo(
    () =>
      calculateRentalSummary({
        roomType,
        occupancy,
        durationType,
        durationQty,
        checkInDate,
        checkInTime,
        negoPriceInput,
      }),
    [roomType, occupancy, durationType, durationQty, checkInDate, checkInTime, negoPriceInput]
  );

  const matchingActiveRoom = useMemo(() => {
    const clean = roomNumber.trim().toLowerCase();
    if (!clean) return null;
    return activeTransactions.find((tx) => tx.roomNumber.trim().toLowerCase() === clean) || null;
  }, [activeTransactions, roomNumber]);

  const hasValidPhone = normalizeWhatsAppPhone(guestPhone).length >= 9;

  const handleResetToNow = () => {
    const now = getDefaultDateTime();
    setCheckInDate(now.date);
    setCheckInTime(now.time);
  };

  const handleSendDraftWhatsApp = () => {
    const qty = Math.max(1, Math.min(365, Math.floor(durationQty || 1)));
    onOpenWhatsAppDraft({
      id: 'draft',
      ownerId: 'eldras6_kasir',
      date: checkInDate,
      checkInTime,
      checkInText: calc.checkInFormatted,
      checkOutText: calc.checkOutFormatted,
      checkOutTimestamp: calc.checkOutTimestamp,
      checkedOutDone: false,
      guestName: guestName.trim() || 'Pengunjung',
      guestPhone: guestPhone.trim(),
      roomNumber: roomNumber.trim() || 'Kamar',
      roomType,
      occupancy,
      durationType,
      durationQty: qty,
      durationText: `${qty} ${calc.unitLabel}`,
      normalTotal: calc.normalTotal,
      total: calc.finalTotal,
      isNego: calc.isNego,
      notes: notes.trim(),
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanGuest = guestName.trim().slice(0, 100);
    const cleanRoom = roomNumber.trim().slice(0, 50);
    if (!cleanGuest || !cleanRoom) return;

    setSubmitting(true);
    const qty = Math.max(1, Math.min(365, Math.floor(durationQty || 1)));
    const created = await onCreateTransaction({
      date: checkInDate,
      checkInTime,
      checkInText: calc.checkInFormatted,
      checkOutText: calc.checkOutFormatted,
      checkOutTimestamp: calc.checkOutTimestamp,
      guestName: cleanGuest,
      guestPhone: guestPhone.trim().slice(0, 30),
      roomNumber: cleanRoom,
      roomType,
      occupancy,
      durationType,
      durationQty: qty,
      durationText: `${qty} ${calc.unitLabel}`,
      normalTotal: calc.normalTotal,
      total: calc.finalTotal,
      isNego: calc.isNego,
      notes: notes.trim().slice(0, 300),
      autoSendWa,
    });

    if (created) {
      const now = getDefaultDateTime();
      setGuestName('');
      setGuestPhone('');
      setRoomNumber('');
      setDurationQty(1);
      setNegoPriceInput('');
      setNotes('');
      setCheckInDate(now.date);
      setCheckInTime(now.time);
    }
    setSubmitting(false);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Form Input Kasir */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6"
      >
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Input Transaksi Sewa Kamar</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Isi data penghuni dan paket sewa untuk menghitung biaya serta jadwal check-out otomatis.
            </p>
          </div>
          {sheetConnected && (
            <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
              Auto-sync Sheets aktif
            </span>
          )}
        </div>

        {/* Penghuni, Nomor WA & Kamar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="guestName" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nama Penghuni
            </label>
            <input
              id="guestName"
              type="text"
              required
              maxLength={100}
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
            />
          </div>

          <div>
            <label htmlFor="guestPhone" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nomor HP / WhatsApp
            </label>
            <input
              id="guestPhone"
              type="tel"
              maxLength={30}
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="Contoh: 08123456789"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600"
            />
          </div>

          <div>
            <label htmlFor="roomNumber" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Nomor / Nama Kamar
            </label>
            <input
              id="roomNumber"
              type="text"
              required
              maxLength={50}
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="Contoh: Kamar 04"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:border-indigo-600"
            />
          </div>
        </div>

        {matchingActiveRoom && (
          <p className="-mt-3 text-xs text-amber-700 font-medium">
            Catatan: {matchingActiveRoom.roomNumber} saat ini sedang ditempati oleh{' '}
            {matchingActiveRoom.guestName} (keluar {matchingActiveRoom.checkOutText}).
          </p>
        )}

        {/* Tipe Kamar & Jumlah Penghuni */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">Tipe Kamar</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['AC', 'NON_AC'] as const).map((type) => {
                const active = roomType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setRoomType(type)}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {type === 'AC' ? 'Kamar Ber-AC' : 'Kamar Non-AC'}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">Jumlah Penghuni</span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['1 Orang', '>1 Orang'] as const).map((occ) => {
                const active = occupancy === occ;
                return (
                  <button
                    key={occ}
                    type="button"
                    onClick={() => setOccupancy(occ)}
                    className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {occ}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Paket Sewa & Durasi */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-end">
          <div className="sm:col-span-8">
            <span className="block text-xs font-semibold text-slate-700 mb-1.5">Paket Sewa</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['harian', 'mingguan', 'bulanan'] as const).map((pkg) => {
                const active = durationType === pkg;
                const labelMap: Record<DurationType, string> = {
                  harian: 'Harian',
                  mingguan: 'Mingguan',
                  bulanan: 'Bulanan',
                };
                return (
                  <button
                    key={pkg}
                    type="button"
                    onClick={() => setDurationType(pkg)}
                    className={`py-2 px-2.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-white text-indigo-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {labelMap[pkg]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="sm:col-span-4">
            <label htmlFor="durationQty" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Durasi ({calc.unitLabel})
            </label>
            <input
              id="durationQty"
              type="number"
              min={1}
              max={365}
              required
              value={durationQty}
              onChange={(e) => setDurationQty(Math.max(1, Number(e.target.value) || 1))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        <p className="text-xs text-slate-500 -mt-2">
          Paket {PRICING[roomType][durationType].hint} · Tarif dasar{' '}
          <span className="font-mono tabular-nums font-medium text-slate-700">
            {formatRp(calc.basePrice)}
          </span>
          {occupancy === '>1 Orang' && (
            <>
              {' '}
              + tambahan{' '}
              <span className="font-mono tabular-nums font-medium text-amber-700">
                {formatRp(calc.extraPrice)}
              </span>
            </>
          )}
        </p>

        {/* Waktu Check-In & Check-Out Otomatis */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="checkInDate" className="block text-xs font-semibold text-slate-700">
                Waktu Check-In
              </label>
              <button
                type="button"
                onClick={handleResetToNow}
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-700 hover:text-indigo-800 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Sekarang
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                id="checkInDate"
                type="date"
                required
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
              <input
                id="checkInTime"
                type="time"
                aria-label="Jam Check-In"
                required
                value={checkInTime}
                onChange={(e) => setCheckInTime(e.target.value)}
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="checkOutPreview" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Estimasi Check-Out (Otomatis)
            </label>
            <div className="flex items-center gap-2 px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm font-mono tabular-nums font-semibold text-indigo-700">
              <CalendarClock className="w-4 h-4 shrink-0 text-indigo-600" />
              <span id="checkOutPreview">{calc.checkOutFormatted}</span>
            </div>
          </div>
        </div>

        {/* Harga Nego & Catatan */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
          <div>
            <label htmlFor="negoPrice" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Harga Nego / Kesepakatan (Opsional)
            </label>
            <input
              id="negoPrice"
              type="number"
              min={0}
              value={negoPriceInput}
              onChange={(e) => setNegoPriceInput(e.target.value)}
              placeholder="Kosongkan untuk tarif normal"
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums font-semibold bg-amber-50/40 border border-amber-300/80 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label htmlFor="txNotes" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Catatan Tambahan (Opsional)
            </label>
            <input
              id="txNotes"
              type="text"
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Transfer BCA, titip KTP"
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
        </div>

        {/* Toggle otomatis kirim WA saat simpan */}
        <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={autoSendWa}
            onChange={(e) => setAutoSendWa(e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
          />
          <span>
            Otomatis kirim rincian harga ke WhatsApp pengunjung saat transaksi disimpan
            {hasValidPhone ? '' : ' (isi Nomor HP di atas agar aktif)'}
          </span>
        </label>

        <div className="pt-1 flex flex-col sm:flex-row gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 inline-flex items-center justify-center gap-2 bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 text-white font-semibold py-3 px-5 rounded-lg transition-colors cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {submitting ? 'Menyimpan Transaksi...' : 'Simpan & Kirim Otomatis'}
          </button>

          <button
            type="button"
            onClick={handleSendDraftWhatsApp}
            className="inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3 px-4 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageSquare className="w-4 h-4" />
            Kirim Harga ke WA
          </button>
        </div>
      </form>

      {/* Panel Ringkasan Kalkulasi Real-Time */}
      <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6 lg:sticky lg:top-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">Rincian Biaya &amp; Jadwal</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {roomType === 'AC' ? 'Kamar Ber-AC' : 'Kamar Non-AC'} · {occupancy} · {durationQty} {calc.unitLabel}
          </p>
        </div>

        <dl className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">Tarif Dasar (1 Orang)</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              {formatRp(calc.basePrice)}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">Tambahan (&gt;1 Orang)</dt>
            <dd className="font-mono tabular-nums font-medium text-amber-700">
              {formatRp(calc.extraPrice)}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="text-slate-500">Pengali Durasi</dt>
            <dd className="font-mono tabular-nums font-medium text-slate-900">
              × {Math.max(1, Math.min(365, Math.floor(durationQty || 1)))} {calc.unitLabel}
            </dd>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            <dt className="text-slate-600 font-medium">Total Tarif Normal</dt>
            <dd
              className={`font-mono tabular-nums font-semibold ${
                calc.isNego ? 'line-through text-slate-400' : 'text-slate-900'
              }`}
            >
              {formatRp(calc.normalTotal)}
            </dd>
          </div>

          {calc.isNego && (
            <div className="flex items-center justify-between text-amber-800 bg-amber-50 px-3 py-2 rounded-lg">
              <dt className="text-xs font-semibold flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Selisih Harga Nego
              </dt>
              <dd className="font-mono tabular-nums font-bold text-sm">
                {calc.negoDiff >= 0 ? '-' : '+'} {formatRp(Math.abs(calc.negoDiff))}
              </dd>
            </div>
          )}
        </dl>

        <div className="pt-4 border-t border-slate-100 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Jadwal Masuk</span>
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {calc.checkInFormatted}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Estimasi Keluar</span>
            <span className="font-mono tabular-nums font-bold text-indigo-700">
              {calc.checkOutFormatted}
            </span>
          </div>
        </div>

        <div className="pt-4 border-t border-dashed border-slate-200">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">Total Tagihan Akhir</span>
            {calc.isNego && (
              <span className="text-xs font-bold text-amber-700">Tarif Nego Diterapkan</span>
            )}
          </div>
          <p className="text-3xl font-bold font-mono tabular-nums text-indigo-700 mt-1">
            {formatRp(calc.finalTotal)}
          </p>
        </div>
      </aside>
    </div>
  );
}
