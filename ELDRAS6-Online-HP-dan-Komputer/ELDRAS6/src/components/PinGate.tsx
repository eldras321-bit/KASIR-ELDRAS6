import { useCallback, useEffect, useState } from 'react';
import { Delete, Lock } from 'lucide-react';
import { verifyPin } from '../api/client';

interface PinGateProps {
  onUnlocked: () => void;
}

export function PinGate({ onUnlocked }: PinGateProps) {
  const [digits, setDigits] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submitPin = useCallback(
    async (pinValue: string) => {
      if (pinValue.length !== 4 || submitting) return;
      setSubmitting(true);
      setError(null);
      try {
        await verifyPin(pinValue);
        onUnlocked();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'PIN salah. Silakan coba lagi.');
        setDigits('');
      } finally {
        setSubmitting(false);
      }
    },
    [onUnlocked, submitting]
  );

  const appendDigit = useCallback(
    (digit: string) => {
      if (submitting) return;
      setError(null);
      setDigits((prev) => {
        if (prev.length >= 4) return prev;
        const next = `${prev}${digit}`;
        if (next.length === 4) {
          void submitPin(next);
        }
        return next;
      });
    },
    [submitPin, submitting]
  );

  const removeDigit = useCallback(() => {
    if (submitting) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
  }, [submitting]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        appendDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        removeDigit();
      } else if (e.key === 'Enter' && digits.length === 4) {
        e.preventDefault();
        void submitPin(digits);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [appendDigit, removeDigit, submitPin, digits]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto w-11 h-11 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">ELDRAS6</h1>
          <p className="text-xs text-slate-500">
            Masukkan 4 angka PIN akses untuk masuk ke aplikasi kasir.
          </p>
        </div>

        {/* 4 Indikator Digit Tersembunyi */}
        <div
          className="flex items-center justify-center gap-3 py-2"
          aria-label="Input PIN 4 angka"
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <div
                key={idx}
                className={`w-12 h-12 rounded-lg border flex items-center justify-center transition-colors ${
                  error
                    ? 'border-red-300 bg-red-50/40'
                    : filled
                      ? 'border-indigo-600 bg-indigo-50/60'
                      : 'border-slate-200 bg-slate-50'
                }`}
              >
                <span
                  className={`w-3 h-3 rounded-full transition-transform duration-150 ${
                    filled ? 'bg-indigo-700 scale-100' : 'bg-slate-300 scale-75'
                  }`}
                />
              </div>
            );
          })}
        </div>

        {error && (
          <p className="text-center text-xs font-semibold text-red-600" role="alert">
            {error}
          </p>
        )}

        {/* Keypad Angka Sentuh & Klik */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((num) => (
            <button
              key={num}
              type="button"
              disabled={submitting}
              onClick={() => appendDigit(num)}
              className="h-12 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-lg font-mono tabular-nums font-semibold text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={submitting || digits.length === 0}
            onClick={() => {
              setDigits('');
              setError(null);
            }}
            className="h-12 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 transition-colors cursor-pointer disabled:opacity-40"
          >
            Reset
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => appendDigit('0')}
            className="h-12 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 active:bg-slate-100 text-lg font-mono tabular-nums font-semibold text-slate-900 transition-colors cursor-pointer disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={submitting || digits.length === 0}
            onClick={removeDigit}
            aria-label="Hapus satu angka"
            className="h-12 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-center text-slate-700 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        <p className="text-center text-xs text-slate-400">
          {submitting ? 'Memverifikasi akses...' : 'Ketik angka di keyboard atau tekan tombol'}
        </p>
      </div>
    </div>
  );
}
