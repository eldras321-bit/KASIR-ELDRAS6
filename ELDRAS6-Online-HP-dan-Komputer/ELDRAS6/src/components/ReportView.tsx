import { useMemo, useState } from 'react';
import { Download, Edit3, MessageSquare, Plus, Printer, Search, Trash2 } from 'lucide-react';
import type { ReportPeriodFilter, RoomStatusFilter, Transaction } from '../types';
import { exportTransactionsToXls } from '../utils/exportExcel';
import { formatRp } from '../utils/pricing';

interface ReportViewProps {
  transactions: Transaction[];
  nowMs: number;
  loading: boolean;
  kosName: string;
  onConfirmCheckout: (tx: Transaction) => void;
  onEditTransaction: (tx: Transaction) => void;
  onSendWhatsApp: (tx: Transaction) => void;
  onDeleteTransaction: (tx: Transaction) => void;
  onGoToCashier: () => void;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function ReportView({
  transactions,
  nowMs,
  loading,
  kosName,
  onConfirmCheckout,
  onEditTransaction,
  onSendWhatsApp,
  onDeleteTransaction,
  onGoToCashier,
  onNotify,
}: ReportViewProps) {
  const [periodFilter, setPeriodFilter] = useState<ReportPeriodFilter>('all');
  const [statusFilter, setStatusFilter] = useState<RoomStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const q = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      if (periodFilter === 'today' && tx.date !== todayStr) return false;
      if (periodFilter === 'week') {
        const txDate = new Date(`${tx.date}T00:00:00`);
        const sevenDaysAgo = new Date(now);
        sevenDaysAgo.setDate(now.getDate() - 7);
        sevenDaysAgo.setHours(0, 0, 0, 0);
        if (txDate < sevenDaysAgo || txDate > now) return false;
      }
      if (periodFilter === 'month') {
        const txDate = new Date(`${tx.date}T00:00:00`);
        if (txDate.getMonth() !== now.getMonth() || txDate.getFullYear() !== now.getFullYear()) {
          return false;
        }
      }

      const isOverdue = !tx.checkedOutDone && Boolean(tx.checkOutTimestamp && nowMs >= tx.checkOutTimestamp);
      if (statusFilter === 'done' && !tx.checkedOutDone) return false;
      if (statusFilter === 'overdue' && !isOverdue) return false;
      if (statusFilter === 'active' && (tx.checkedOutDone || isOverdue)) return false;

      if (q) {
        const matchGuest = tx.guestName.toLowerCase().includes(q);
        const matchRoom = tx.roomNumber.toLowerCase().includes(q);
        const matchPhone = (tx.guestPhone || '').toLowerCase().includes(q);
        if (!matchGuest && !matchRoom && !matchPhone) return false;
      }

      return true;
    });
  }, [transactions, periodFilter, statusFilter, searchQuery, nowMs]);

  const stats = useMemo(() => {
    let totalRevenue = 0;
    let acCount = 0;
    let nonAcCount = 0;
    let negoCount = 0;

    filtered.forEach((tx) => {
      totalRevenue += tx.total;
      if (tx.roomType === 'AC') acCount += 1;
      else nonAcCount += 1;
      if (tx.isNego) negoCount += 1;
    });

    return {
      totalRevenue,
      count: filtered.length,
      acCount,
      nonAcCount,
      negoCount,
    };
  }, [filtered]);

  const handleExportXls = () => {
    if (filtered.length === 0) {
      onNotify('info', 'Tidak ada data transaksi pada filter ini untuk diunduh.');
      return;
    }
    const ok = exportTransactionsToXls(filtered, kosName);
    if (ok) {
      onNotify('success', `Berhasil mengunduh laporan Excel (${filtered.length} transaksi).`);
    }
  };

  return (
    <div className="space-y-6 print-only-full">
      {/* Header khusus saat cetak PDF */}
      <div className="hidden print:block border-b border-slate-300 pb-3 mb-4">
        <h1 className="text-xl font-bold text-slate-900">Laporan Keuangan Kos {kosName}</h1>
        <p className="text-xs text-slate-600">
          Dicetak pada: {new Date().toLocaleString('id-ID')} · Total {filtered.length} transaksi
        </p>
      </div>

      {/* KPI Strip 4 Kolom */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Pendapatan</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-indigo-700 mt-1">
            {formatRp(stats.totalRevenue)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Jumlah Transaksi</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.count}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Kamar AC / Non-AC</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {stats.acCount} / {stats.nonAcCount}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Transaksi Harga Nego</span>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {stats.negoCount}
          </p>
        </div>
      </div>

      {/* Toolbar Filter & Ekspor */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200 space-y-4 no-print">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Segmented Period Filter */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { key: 'all', label: 'Semua' },
                    { key: 'today', label: 'Hari Ini' },
                    { key: 'week', label: '7 Hari' },
                    { key: 'month', label: 'Bulan Ini' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setPeriodFilter(item.key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      periodFilter === item.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { key: 'all', label: 'Semua Status' },
                    { key: 'overdue', label: 'Jatuh Tempo' },
                    { key: 'active', label: 'Menginap' },
                    { key: 'done', label: 'Selesai' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setStatusFilter(item.key)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === item.key
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Search & Export Buttons */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-56">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, kamar, atau HP..."
                  aria-label="Cari nama penghuni, kamar, atau nomor HP"
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <button
                type="button"
                onClick={handleExportXls}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Excel (.xls)
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Cetak PDF
              </button>
            </div>
          </div>
        </div>

        {/* Tabel Data */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs font-semibold border-b border-slate-200">
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Jadwal Check-In &amp; Out</th>
                <th className="py-3 px-4">Penghuni</th>
                <th className="py-3 px-4">Kamar</th>
                <th className="py-3 px-4">Durasi</th>
                <th className="py-3 px-4 text-right">Total Biaya</th>
                <th className="py-3 px-4 text-center no-print">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {loading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td colSpan={7} className="py-4 px-4">
                      <div className="h-5 bg-slate-100 rounded animate-pulse" />
                    </td>
                  </tr>
                ))
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 px-4 text-center">
                    <p className="text-sm font-medium text-slate-700">
                      {transactions.length === 0
                        ? 'Belum ada data transaksi tersimpan.'
                        : 'Tidak ada transaksi yang cocok dengan filter saat ini.'}
                    </p>
                    {transactions.length === 0 && (
                      <button
                        type="button"
                        onClick={onGoToCashier}
                        className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-lg transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Catat Transaksi Pertama
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const isOverdue =
                    !tx.checkedOutDone && Boolean(tx.checkOutTimestamp && nowMs >= tx.checkOutTimestamp);

                  let statusText = 'Menginap';
                  let statusClass = 'text-emerald-700';
                  if (tx.checkedOutDone) {
                    statusText = 'Selesai';
                    statusClass = 'text-slate-500';
                  } else if (isOverdue) {
                    statusText = 'WAKTU CHECK-OUT';
                    statusClass = 'text-red-700 font-bold';
                  }

                  return (
                    <tr
                      key={tx.id}
                      className={`transition-colors ${
                        isOverdue ? 'bg-red-50/50 hover:bg-red-50/80' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap text-xs font-semibold">
                        <span className={statusClass}>{statusText}</span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-xs font-mono tabular-nums">
                        <div className="text-slate-500">
                          In: <span className="text-slate-800 font-medium">{tx.checkInText || tx.date}</span>
                        </div>
                        <div
                          className={`mt-0.5 font-semibold ${
                            isOverdue ? 'text-red-700' : 'text-indigo-700'
                          }`}
                        >
                          Out: {tx.checkOutText || '-'}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{tx.guestName}</div>
                        <div className="text-xs text-slate-500">
                          {tx.occupancy}
                          {tx.guestPhone ? ` · ${tx.guestPhone}` : ''}
                          {tx.notes ? ` · ${tx.notes}` : ''}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-900">{tx.roomNumber}</span>
                        <span className="text-slate-400 mx-1.5" aria-hidden="true">·</span>
                        <span
                          className={`text-xs font-semibold ${
                            tx.roomType === 'AC' ? 'text-sky-700' : 'text-amber-700'
                          }`}
                        >
                          {tx.roomType === 'AC' ? 'AC' : 'Non-AC'}
                        </span>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-slate-700 font-mono tabular-nums text-xs">
                        {tx.durationText}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="font-bold font-mono tabular-nums text-slate-900">
                          {formatRp(tx.total)}
                        </div>
                        {tx.isNego && (
                          <div className="text-xs font-mono tabular-nums text-amber-700">
                            Nego · <span className="line-through text-slate-400">{formatRp(tx.normalTotal)}</span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap no-print">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onSendWhatsApp(tx)}
                            aria-label={`Kirim WA ke ${tx.guestName}`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors cursor-pointer"
                          >
                            <MessageSquare className="w-3 h-3" />
                            WA
                          </button>
                          {!tx.checkedOutDone && (
                            <>
                              <button
                                type="button"
                                onClick={() => onConfirmCheckout(tx)}
                                className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer"
                              >
                                Keluar
                              </button>
                              <button
                                type="button"
                                onClick={() => onEditTransaction(tx)}
                                aria-label={`Ubah ${tx.guestName}`}
                                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(tx)}
                            aria-label={`Hapus ${tx.guestName}`}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
