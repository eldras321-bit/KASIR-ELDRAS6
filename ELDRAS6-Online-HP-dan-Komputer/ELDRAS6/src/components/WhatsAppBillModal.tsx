import { useEffect, useState } from 'react';
import { Check, Copy, MessageSquare, Send, Smartphone, X } from 'lucide-react';
import { sendWhatsAppMessage } from '../api/client';
import type { Transaction } from '../types';
import { formatRp } from '../utils/pricing';
import {
  DEFAULT_ADMIN_PHONE,
  buildWhatsAppBillMessage,
  buildWhatsAppCheckOutMessage,
  normalizeWhatsAppPhone,
  openExistingWhatsAppApp,
} from '../utils/whatsapp';

interface WhatsAppBillModalProps {
  transaction: Transaction | null;
  initialPurpose?: 'checkin' | 'checkout';
  kosName: string;
  adminPhone: string;
  hasWaGateway: boolean;
  onClose: () => void;
  onUpdatePhone?: (txId: string, phone: string) => Promise<void>;
  onMarkWaSent?: (txId: string, purpose: 'checkin' | 'checkout') => Promise<void>;
  onNotify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export function WhatsAppBillModal({
  transaction,
  initialPurpose = 'checkin',
  kosName,
  adminPhone,
  hasWaGateway,
  onClose,
  onUpdatePhone,
  onMarkWaSent,
  onNotify,
}: WhatsAppBillModalProps) {
  const [purpose, setPurpose] = useState<'checkin' | 'checkout'>(initialPurpose);
  const [phone, setPhone] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [sentGatewaySuccess, setSentGatewaySuccess] = useState(false);

  const effectiveAdminPhone = adminPhone || DEFAULT_ADMIN_PHONE;

  useEffect(() => {
    setPurpose(initialPurpose);
  }, [initialPurpose, transaction]);

  useEffect(() => {
    if (!transaction) return;
    setPhone(transaction.guestPhone || '');
    setSentGatewaySuccess(false);

    if (purpose === 'checkout') {
      setMessage(
        buildWhatsAppCheckOutMessage({
          kosName,
          adminPhone: effectiveAdminPhone,
          guestName: transaction.guestName,
          roomNumber: transaction.roomNumber,
          checkOutText: transaction.checkOutText,
        })
      );
    } else {
      setMessage(
        buildWhatsAppBillMessage({
          kosName,
          adminPhone: effectiveAdminPhone,
          guestName: transaction.guestName,
          roomNumber: transaction.roomNumber,
          roomType: transaction.roomType,
          occupancy: transaction.occupancy,
          durationText: transaction.durationText,
          checkInText: transaction.checkInText,
          checkOutText: transaction.checkOutText,
          normalTotal: transaction.normalTotal,
          total: transaction.total,
          isNego: transaction.isNego,
          notes: transaction.notes,
        })
      );
    }
  }, [transaction, purpose, kosName, effectiveAdminPhone]);

  if (!transaction) return null;

  const normalizedPhone = normalizeWhatsAppPhone(phone);

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopiedMsg(true);
      onNotify('success', 'Pesan WhatsApp disalin ke clipboard.');
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      onNotify('error', 'Gagal menyalin pesan.');
    }
  };

  const handleOpenExistingApp = async () => {
    if (!normalizedPhone || normalizedPhone.length < 9) {
      onNotify('error', 'Masukkan nomor HP / WhatsApp pengunjung yang valid (contoh: 08123456789).');
      return;
    }
    if (onUpdatePhone && phone.trim() !== (transaction.guestPhone || '').trim()) {
      await onUpdatePhone(transaction.id, phone.trim());
    }
    await navigator.clipboard.writeText(message).catch(() => {});
    openExistingWhatsAppApp(normalizedPhone, message);
    if (onMarkWaSent && transaction.id !== 'draft') {
      await onMarkWaSent(transaction.id, purpose);
    }
    onNotify('success', `Membuka chat +${normalizedPhone} di aplikasi WhatsApp terpasang.`);
  };

  const handleSendGateway = async () => {
    if (!normalizedPhone || normalizedPhone.length < 9) {
      onNotify('error', 'Masukkan nomor HP / WhatsApp pengunjung yang valid (contoh: 08123456789).');
      return;
    }

    setSending(true);
    try {
      if (onUpdatePhone && phone.trim() !== (transaction.guestPhone || '').trim()) {
        await onUpdatePhone(transaction.id, phone.trim());
      }

      const result = await sendWhatsAppMessage({
        phone: normalizedPhone,
        message,
        txId: transaction.id !== 'draft' ? transaction.id : undefined,
        purpose,
      });

      if (result.sent && result.mode === 'gateway') {
        setSentGatewaySuccess(true);
        if (onMarkWaSent && transaction.id !== 'draft') {
          await onMarkWaSent(transaction.id, purpose);
        }
        onNotify('success', `Pesan WA terkirim otomatis ke +${result.normalizedPhone}.`);
      } else {
        await handleOpenExistingApp();
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Gagal mengirim pesan WhatsApp.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 id="wa-modal-title" className="text-base font-bold text-slate-900">
                Kirim Pesan WhatsApp Pengunjung
              </h3>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {transaction.roomNumber} · {transaction.guestName} · {formatRp(transaction.total)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal WhatsApp"
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Pilih Jenis Pesan: Rincian Harga vs Check-Out Selesai */}
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setPurpose('checkin')}
            className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              purpose === 'checkin'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rincian Harga Sewa
          </button>
          <button
            type="button"
            onClick={() => setPurpose('checkout')}
            className={`py-2 px-3 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
              purpose === 'checkout'
                ? 'bg-white text-red-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Waktu Check-Out Selesai
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="wa-phone-input" className="block text-xs font-semibold text-slate-700">
                Nomor HP / WhatsApp Pengunjung
              </label>
              {normalizedPhone && (
                <span className="text-xs font-mono tabular-nums text-emerald-700">
                  Format: +{normalizedPhone}
                </span>
              )}
            </div>
            <input
              id="wa-phone-input"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Contoh: 081234567890"
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="wa-msg-input" className="block text-xs font-semibold text-slate-700">
                Isi Pesan WhatsApp
              </label>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                {copiedMsg ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Salin Teks
                  </>
                )}
              </button>
            </div>
            <textarea
              id="wa-msg-input"
              rows={8}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          {sentGatewaySuccess && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
              Pesan WhatsApp berhasil terkirim otomatis ke +{normalizedPhone}.
            </div>
          )}

          {!hasWaGateway && (
            <p className="text-xs text-slate-500 leading-relaxed">
              Tombol di bawah langsung memakai aplikasi WhatsApp yang sudah terpasang di perangkat Anda tanpa membuka tab browser baru. Untuk pengiriman otomatis penuh di latar belakang saat check-out, isi API Gateway di Pengaturan.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            Tutup
          </button>

          <button
            type="button"
            onClick={() => void handleOpenExistingApp()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            Aplikasi WA Terpasang
          </button>

          {hasWaGateway && (
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSendGateway()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sending ? 'Mengirim...' : 'Kirim Otomatis'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
