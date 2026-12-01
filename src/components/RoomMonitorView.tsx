import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Edit3, MessageSquare, Plus, Trash2 } from 'lucide-react';
import type { Transaction } from '../types';
import { formatRemainingDuration, formatRp } from '../utils/pricing';
import { normalizeWhatsAppPhone } from '../utils/whatsapp';

interface RoomMonitorViewProps {
  transactions: Transaction[];
  nowMs: number;
  loading: boolean;
  onConfirmCheckout: (tx: Transaction) => void;
  onEditTransaction: (tx: Transaction) => void;
  onSendWhatsApp: (tx: Transaction, purpose: 'checkin' | 'checkout') => void;
  onQuickSendCheckOutWa: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onGoToCashier: () => void;
}

export function RoomMonitorView({
  transactions,
  nowMs,
  loading,
  onConfirmCheckout,
  onEditTransaction,
  onSendWhatsApp,
  onQuickSendCheckOutWa,
  onDeleteTransaction,
  onGoToCashier,
}: RoomMonitorViewProps) {
  const { overdueList, activeList, completedCount, acActiveCount, nonAcActiveCount } = useMemo(() => {
    const active = transactions.filter((tx) => !tx.checkedOutDone);
    const overdue: Transaction[] = [];
    const ongoing: Transaction[] = [];
    let ac = 0;
    let nonAc = 0;

    active.forEach((tx) => {
      if (tx.roomType === 'AC') ac += 1;
      else nonAc += 1;

      if (tx.checkOutTimestamp && nowMs >= tx.checkOutTimestamp) {
        overdue.push(tx);
      } else {
        ongoing.push(tx);
      }
    });

    overdue.sort((a, b) => a.checkOutTimestamp - b.checkOutTimestamp);
    ongoing.sort((a, b) => a.checkOutTimestamp - b.checkOutTimestamp);

    return {
      overdueList: overdue,
      activeList: ongoing,
      completedCount: transactions.length - active.length,
      acActiveCount: ac,
      nonAcActiveCount: nonAc,
    };
  }, [transactions, nowMs]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-xl p-5 h-24 animate-pulse" />
          ))}
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-6 h-64 animate-pulse" />
      </div>
    );
  }

  const totalActive = overdueList.length + activeList.length;

  return (
    <div className="space-y-6">
      {/* KPI Strip 4 Kolom */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Kamar Sedang Terisi</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {totalActive}
          </p>
          <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
            {acActiveCount} AC · {nonAcActiveCount} Non-AC
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Waktu Check-Out Tiba</span>
          <p
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              overdueList.length > 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {overdueList.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {overdueList.length > 0 ? 'Perlu konfirmasi keluar' : 'Semua jadwal aman'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Menginap Normal</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {activeList.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Dalam masa sewa aktif</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Riwayat Selesai</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-700 mt-1">
            {completedCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">Sudah check-out</p>
        </div>
      </div>

      {/* Empty State */}
      {totalActive === 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4">
          <div className="mx-auto w-11 h-11 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-base font-bold text-slate-900">Belum Ada Kamar yang Sedang Terisi</h2>
            <p className="text-sm text-slate-500">
              Semua kamar saat ini kosong atau sudah menyelesaikan check-out. Catat check-in baru melalui menu Beranda · Kasir.
            </p>
          </div>
          <button
            type="button"
            onClick={onGoToCashier}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Catat Check-In Baru
          </button>
        </div>
      )}

      {/* Prioritas 1: Waktu Check-Out Tiba / Jatuh Tempo */}
      {overdueList.length > 0 && (
        <section className="bg-white border border-red-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-red-50/70 border-b border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 text-red-700">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <div>
                <h2 className="text-base font-bold text-red-900">
                  Jatuh Tempo Check-Out ({overdueList.length})
                </h2>
                <p className="text-xs text-red-700">
                  Penghuni di bawah ini sudah melewati batas waktu menginap. Sistem otomatis mengirimkan pemberitahuan check-out &amp; kontak Admin ke WA pengunjung.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {overdueList.map((tx) => {
              const remaining = formatRemainingDuration(tx.checkOutTimestamp, nowMs);
              const hasPhone = normalizeWhatsAppPhone(tx.guestPhone || '').length >= 9;
              const waSent = tx.checkOutWaStatus === 'sent';

              return (
                <div
                  key={tx.id}
                  className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-red-50/30 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-base font-bold text-slate-900">{tx.roomNumber}</span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-sm font-semibold text-slate-800">{tx.guestName}</span>
                      {tx.guestPhone && (
                        <>
                          <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            {tx.guestPhone}
                          </span>
                        </>
                      )}
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-600">
                        {tx.roomType === 'AC' ? 'AC' : 'Non-AC'} · {tx.occupancy}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                      <span className="font-bold text-red-700">
                        WAKTU CHECK-OUT ({remaining.label})
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        Masuk {tx.checkInText} · Batas {tx.checkOutText}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">{formatRp(tx.total)}</span>
                    </div>
                    <div className="text-xs">
                      {waSent ? (
                        <span className="font-semibold text-emerald-700">
                          WA pemberitahuan selesai menginap telah dikirim
                        </span>
                      ) : hasPhone ? (
                        <span className="font-medium text-amber-700">
                          Menunggu kirim WA pemberitahuan selesai menginap
                        </span>
                      ) : (
                        <span className="text-slate-500">
                          Nomor WA belum diisi · lengkapi agar dapat mengirim notifikasi
                        </span>
                      )}
                    </div>
                    {tx.notes && (
                      <p className="text-xs text-slate-500">Catatan: {tx.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {hasPhone ? (
                      <button
                        type="button"
                        onClick={() => onQuickSendCheckOutWa(tx)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        {waSent ? 'Kirim Ulang WA' : 'Kirim WA Selesai'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSendWhatsApp(tx, 'checkout')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        Isi &amp; Kirim WA
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmCheckout(tx)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Konfirmasi Keluar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Daftar Kamar Sedang Menginap */}
      {activeList.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Sedang Menginap ({activeList.length})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Diurutkan berdasarkan jadwal check-out terdekat.
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {activeList.map((tx) => {
              const remaining = formatRemainingDuration(tx.checkOutTimestamp, nowMs);
              return (
                <div
                  key={tx.id}
                  className="px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      <span className="text-base font-bold text-slate-900">{tx.roomNumber}</span>
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-sm font-semibold text-slate-800">{tx.guestName}</span>
                      {tx.guestPhone && (
                        <>
                          <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                          <span className="text-xs font-mono tabular-nums text-slate-500">
                            {tx.guestPhone}
                          </span>
                        </>
                      )}
                      <span className="text-xs text-slate-400" aria-hidden="true">·</span>
                      <span className="text-xs font-medium text-slate-600">
                        {tx.roomType === 'AC' ? 'AC' : 'Non-AC'} · {tx.occupancy} · {tx.durationText}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                        <Clock className="w-3.5 h-3.5" />
                        Menginap ({remaining.label})
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        Masuk {tx.checkInText} · Keluar {tx.checkOutText}
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-semibold text-slate-800">{formatRp(tx.total)}</span>
                    </div>
                    {tx.notes && (
                      <p className="text-xs text-slate-500">Catatan: {tx.notes}</p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onSendWhatsApp(tx, 'checkin')}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Kirim WA
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Ubah
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmCheckout(tx)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Konfirmasi Keluar
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTransaction(tx)}
                      aria-label={`Hapus transaksi ${tx.guestName}`}
                      className="p-2 text-slate-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
