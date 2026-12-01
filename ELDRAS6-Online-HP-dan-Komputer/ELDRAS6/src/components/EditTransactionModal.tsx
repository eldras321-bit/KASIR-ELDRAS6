import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { Transaction } from '../types';
import { formatRp } from '../utils/pricing';

interface EditTransactionModalProps {
  transaction: Transaction | null;
  saving: boolean;
  onClose: () => void;
  onSave: (
    tx: Transaction,
    updates: {
      guestName: string;
      guestPhone: string;
      roomNumber: string;
      total: number;
      isNego: boolean;
      notes: string;
    }
  ) => Promise<void>;
}

export function EditTransactionModal({
  transaction,
  saving,
  onClose,
  onSave,
}: EditTransactionModalProps) {
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [totalInput, setTotalInput] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (transaction) {
      setGuestName(transaction.guestName);
      setGuestPhone(transaction.guestPhone || '');
      setRoomNumber(transaction.roomNumber);
      setTotalInput(String(transaction.total));
      setNotes(transaction.notes || '');
    }
  }, [transaction]);

  if (!transaction) return null;

  const parsedTotal = Math.max(0, Math.round(Number(totalInput) || 0));
  const isNego = parsedTotal !== transaction.normalTotal;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanGuest = guestName.trim().slice(0, 100);
    const cleanRoom = roomNumber.trim().slice(0, 50);
    if (!cleanGuest || !cleanRoom) return;

    await onSave(transaction, {
      guestName: cleanGuest,
      guestPhone: guestPhone.trim().slice(0, 30),
      roomNumber: cleanRoom,
      total: parsedTotal,
      isNego,
      notes: notes.trim().slice(0, 300),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-tx-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3 id="edit-tx-title" className="text-base font-bold text-slate-900">
              Ubah Data Penghuni Aktif
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
              {transaction.checkInText} · {transaction.durationText}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-guest" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nama Penghuni
              </label>
              <input
                id="edit-guest"
                type="text"
                required
                maxLength={100}
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label htmlFor="edit-phone" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nomor HP / WhatsApp
              </label>
              <input
                id="edit-phone"
                type="tel"
                maxLength={30}
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="08123456789"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="edit-room" className="block text-xs font-semibold text-slate-600 mb-1.5">
                Nomor / Nama Kamar
              </label>
              <input
                id="edit-room"
                type="text"
                required
                maxLength={50}
                value={roomNumber}
                onChange={(e) => setRoomNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="edit-total" className="block text-xs font-semibold text-slate-600">
                  Total Tagihan (Rp)
                </label>
                <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                  Normal: {formatRp(transaction.normalTotal)}
                </span>
              </div>
              <input
                id="edit-total"
                type="number"
                min={0}
                required
                value={totalInput}
                onChange={(e) => setTotalInput(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div>
            <label htmlFor="edit-notes" className="block text-xs font-semibold text-slate-600 mb-1.5">
              Catatan (Opsional)
            </label>
            <textarea
              id="edit-notes"
              rows={2}
              maxLength={300}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Titip kunci cadangan, bayar DP..."
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600 resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
