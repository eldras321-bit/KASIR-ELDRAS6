import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  BedDouble,
  Calculator,
  Lock,
  Menu,
  MessageSquare,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import {
  checkAuthStatus,
  createTransaction,
  fetchSettings,
  fetchTransactions,
  importLegacyTransactions,
  logoutSession,
  removeTransaction,
  saveWorkspaceSettings,
  sendWhatsAppMessage,
  setStoredToken,
  updateTransaction,
} from './api/client';
import { CashierView } from './components/CashierView';
import { ConfirmModal } from './components/ConfirmModal';
import { EditTransactionModal } from './components/EditTransactionModal';
import { PinGate } from './components/PinGate';
import { ReportView } from './components/ReportView';
import { RoomMonitorView } from './components/RoomMonitorView';
import { DEFAULT_ELDRAS6_SHEET_URL, SettingsView } from './components/SettingsView';
import { ToastContainer } from './components/ToastContainer';
import { WhatsAppBillModal } from './components/WhatsAppBillModal';
import type {
  DurationType,
  NavTab,
  OccupancyType,
  RoomType,
  ToastMessage,
  Transaction,
  WorkspaceSettings,
} from './types';
import {
  DEFAULT_ADMIN_PHONE,
  buildWhatsAppBillMessage,
  buildWhatsAppCheckOutMessage,
  normalizeWhatsAppPhone,
  openExistingWhatsAppApp,
} from './utils/whatsapp';

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof Calculator }[] = [
  { id: 'kasir', label: 'Beranda · Kasir', icon: Calculator },
  { id: 'kamar', label: 'Pantau Kamar', icon: BedDouble },
  { id: 'laporan', label: 'Laporan Keuangan', icon: BarChart3 },
  { id: 'pengaturan', label: 'Pengaturan & PIN', icon: Settings },
];

function getLegacyLocalCount(): number {
  try {
    const raw = localStorage.getItem('eldras6_data');
    if (!raw) return 0;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('kasir');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loadingTx, setLoadingTx] = useState(true);
  const [settings, setSettings] = useState<WorkspaceSettings>({
    kosName: 'Eldras6',
    adminPhone: DEFAULT_ADMIN_PHONE,
    sheetWebAppUrl: DEFAULT_ELDRAS6_SHEET_URL,
    waGatewayUrl: '',
    hasWaGatewayToken: false,
    autoWaOnCheckIn: true,
    autoWaOnCheckOut: true,
  });

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [confirmTarget, setConfirmTarget] = useState<{
    mode: 'checkout' | 'delete';
    tx: Transaction;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [waModalState, setWaModalState] = useState<{
    tx: Transaction;
    purpose: 'checkin' | 'checkout';
  } | null>(null);

  const [legacyLocalCount, setLegacyLocalCount] = useState<number>(() => getLegacyLocalCount());
  const [migratingLegacy, setMigratingLegacy] = useState(false);

  const activeTabRef = useRef<NavTab>(activeTab);
  const hasOpenModalRef = useRef<boolean>(false);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    hasOpenModalRef.current = Boolean(confirmTarget || editingTx || waModalState || mobileMenuOpen);
  }, [confirmTarget, editingTx, waModalState, mobileMenuOpen]);

  const notify = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Load workspace data once authenticated
  const loadWorkspaceData = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingTx(true);
      try {
        const [txList, loadedSettings] = await Promise.all([fetchTransactions(), fetchSettings()]);
        setTransactions(txList);
        setSettings(loadedSettings);
      } catch (err) {
        const status = (err as Error & { status?: number })?.status;
        if (status === 401) {
          setStoredToken(null);
          setAuthenticated(false);
        } else if (!silent) {
          notify('error', 'Gagal memuat data kasir dari server.');
        }
      } finally {
        if (!silent) setLoadingTx(false);
      }
    },
    [notify]
  );

  // Ticker 20 detik untuk cek waktu check-out & sinkron status WA otomatis dari server
  useEffect(() => {
    if (!authenticated) return;
    const timer = setInterval(() => {
      setNowMs(Date.now());
      void loadWorkspaceData(true);
    }, 20000);
    return () => clearInterval(timer);
  }, [authenticated, loadWorkspaceData]);

  // Initial session check
  useEffect(() => {
    let cancelled = false;
    checkAuthStatus()
      .then((ok) => {
        if (cancelled) return;
        setAuthenticated(ok);
        setAuthReady(true);
        if (ok) {
          void loadWorkspaceData();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthenticated(false);
          setAuthReady(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadWorkspaceData]);

  // Mobile gesture / hardware back button -> return to Beranda ('kasir') or close open modal
  useEffect(() => {
    if (!authenticated) return;

    window.history.replaceState({ tab: 'kasir' }, '', '#beranda');

    const handlePopState = () => {
      if (hasOpenModalRef.current) {
        setConfirmTarget(null);
        setEditingTx(null);
        setWaModalState(null);
        setMobileMenuOpen(false);
        return;
      }
      if (activeTabRef.current !== 'kasir') {
        setActiveTab('kasir');
        window.history.replaceState({ tab: 'kasir' }, '', '#beranda');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [authenticated]);

  const navigateToTab = useCallback(
    (nextTab: NavTab) => {
      setMobileMenuOpen(false);
      if (nextTab === activeTab) return;
      if (nextTab === 'kasir') {
        setActiveTab('kasir');
        window.history.replaceState({ tab: 'kasir' }, '', '#beranda');
      } else {
        setActiveTab(nextTab);
        window.history.pushState({ tab: nextTab }, '', `#${nextTab}`);
      }
    },
    [activeTab]
  );

  const openWaModalWithHistory = useCallback(
    (tx: Transaction, purpose: 'checkin' | 'checkout' = 'checkin') => {
      window.history.pushState({ tab: activeTabRef.current, modal: true }, '');
      setWaModalState({ tx, purpose });
    },
    []
  );

  const openConfirmWithHistory = useCallback((mode: 'checkout' | 'delete', tx: Transaction) => {
    window.history.pushState({ tab: activeTabRef.current, modal: true }, '');
    setConfirmTarget({ mode, tx });
  }, []);

  const openEditWithHistory = useCallback((tx: Transaction) => {
    window.history.pushState({ tab: activeTabRef.current, modal: true }, '');
    setEditingTx(tx);
  }, []);

  const activeTransactions = useMemo(
    () => transactions.filter((tx) => !tx.checkedOutDone),
    [transactions]
  );

  const overdueTransactions = useMemo(
    () =>
      activeTransactions.filter(
        (tx) => Boolean(tx.checkOutTimestamp && nowMs >= tx.checkOutTimestamp)
      ),
    [activeTransactions, nowMs]
  );

  const overduePendingWa = useMemo(
    () =>
      overdueTransactions.filter(
        (tx) =>
          tx.checkOutWaStatus !== 'sent' &&
          normalizeWhatsAppPhone(tx.guestPhone || '').length >= 9
      ),
    [overdueTransactions]
  );

  const todayFormatted = useMemo(
    () =>
      new Date(nowMs).toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [nowMs]
  );

  const handleCreateTransaction = async (payload: {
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
  }): Promise<Transaction | null> => {
    try {
      const { transaction, sheetSynced, waAutoSent, hasGateway } = await createTransaction(payload);
      setTransactions((prev) => [transaction, ...prev]);

      const normalizedPhone = normalizeWhatsAppPhone(payload.guestPhone);
      if (payload.autoSendWa && normalizedPhone.length >= 9) {
        if (waAutoSent) {
          notify('success', `Tersimpan, masuk Sheets & harga terkirim otomatis ke WA +${normalizedPhone}.`);
        } else if (!hasGateway) {
          const msg = buildWhatsAppBillMessage({
            kosName: settings.kosName,
            adminPhone: settings.adminPhone,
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
          });
          await navigator.clipboard.writeText(msg).catch(() => {});
          openExistingWhatsAppApp(normalizedPhone, msg);
          void updateTransaction(transaction.id, { checkInWaStatus: 'sent' }).then((updated) => {
            setTransactions((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
          });
          notify(
            'success',
            `Tersimpan${sheetSynced ? ' & masuk Sheets' : ''}. Membuka aplikasi WA terpasang untuk +${normalizedPhone}.`
          );
        } else {
          notify('info', `Tersimpan, namun pengiriman otomatis gateway WA gagal. Anda bisa kirim ulang dari menu Kamar.`);
        }
      } else {
        notify(
          'success',
          sheetSynced
            ? `Tersimpan & masuk ke Google Sheets (${payload.roomNumber}).`
            : `Transaksi ${payload.roomNumber} (${payload.guestName}) berhasil disimpan.`
        );
      }

      return transaction;
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
      return null;
    }
  };

  const handleQuickSendCheckOutWa = async (tx: Transaction) => {
    const normalizedPhone = normalizeWhatsAppPhone(tx.guestPhone || '');
    if (!normalizedPhone || normalizedPhone.length < 9) {
      openWaModalWithHistory(tx, 'checkout');
      return;
    }

    const message = buildWhatsAppCheckOutMessage({
      kosName: settings.kosName,
      adminPhone: settings.adminPhone || DEFAULT_ADMIN_PHONE,
      guestName: tx.guestName,
      roomNumber: tx.roomNumber,
      checkOutText: tx.checkOutText,
    });

    const hasGateway = Boolean(settings.waGatewayUrl || settings.hasWaGatewayToken);
    if (hasGateway) {
      try {
        const res = await sendWhatsAppMessage({
          phone: normalizedPhone,
          message,
          txId: tx.id,
          purpose: 'checkout',
        });
        if (res.sent) {
          setTransactions((prev) =>
            prev.map((item) =>
              item.id === tx.id
                ? { ...item, checkOutWaStatus: 'sent', checkOutWaSentAtMs: Date.now() }
                : item
            )
          );
          notify('success', `Notifikasi selesai menginap terkirim ke +${normalizedPhone}.`);
          return;
        }
      } catch (err) {
        notify('error', err instanceof Error ? err.message : 'Gagal kirim via gateway.');
        return;
      }
    }

    // Gunakan aplikasi WA yang sudah ada pada perangkat
    await navigator.clipboard.writeText(message).catch(() => {});
    openExistingWhatsAppApp(normalizedPhone, message);
    try {
      const updated = await updateTransaction(tx.id, { checkOutWaStatus: 'sent' });
      setTransactions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch {
      // ignore
    }
    notify('success', `Membuka WA terpasang untuk ${tx.guestName} (+${normalizedPhone}).`);
  };

  const handleConfirmAction = async () => {
    if (!confirmTarget) return;
    setConfirmLoading(true);
    const { mode, tx } = confirmTarget;
    try {
      if (mode === 'checkout') {
        const updated = await updateTransaction(tx.id, { checkedOutDone: true });
        setTransactions((prev) => prev.map((item) => (item.id === tx.id ? updated : item)));
        notify('success', `${tx.roomNumber} (${tx.guestName}) ditandai sudah check-out.`);
      } else {
        await removeTransaction(tx.id);
        setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
        notify('info', `Transaksi ${tx.roomNumber} (${tx.guestName}) telah dihapus.`);
      }
      setConfirmTarget(null);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memproses permintaan.');
    } finally {
      setConfirmLoading(false);
    }
  };

  const handleSaveEdit = async (
    tx: Transaction,
    updates: {
      guestName: string;
      guestPhone: string;
      roomNumber: string;
      total: number;
      isNego: boolean;
      notes: string;
    }
  ) => {
    setSavingEdit(true);
    try {
      const updated = await updateTransaction(tx.id, updates);
      setTransactions((prev) => prev.map((item) => (item.id === tx.id ? updated : item)));
      setEditingTx(null);
      notify('success', `Data kamar ${updates.roomNumber} berhasil diperbarui.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal memperbarui transaksi.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUpdatePhoneOnly = async (txId: string, phone: string) => {
    if (txId === 'draft') return;
    try {
      const updated = await updateTransaction(txId, { guestPhone: phone });
      setTransactions((prev) => prev.map((item) => (item.id === txId ? updated : item)));
    } catch {
      // ignore
    }
  };

  const handleMarkWaSent = async (txId: string, purpose: 'checkin' | 'checkout') => {
    if (txId === 'draft') return;
    try {
      const updates =
        purpose === 'checkout' ? { checkOutWaStatus: 'sent' } : { checkInWaStatus: 'sent' };
      const updated = await updateTransaction(txId, updates);
      setTransactions((prev) => prev.map((item) => (item.id === txId ? updated : item)));
    } catch {
      // ignore
    }
  };

  const handleSaveSettings = async (updates: {
    kosName: string;
    adminPhone: string;
    sheetWebAppUrl: string;
    waGatewayUrl: string;
    waGatewayToken?: string;
    autoWaOnCheckIn: boolean;
    autoWaOnCheckOut: boolean;
  }) => {
    try {
      const saved = await saveWorkspaceSettings(updates);
      setSettings(saved);
      notify('success', 'Pengaturan aplikasi dan otomatisasi WhatsApp berhasil disimpan.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    }
  };

  const handleMigrateLegacyLocalData = async () => {
    setMigratingLegacy(true);
    try {
      const raw = localStorage.getItem('eldras6_data');
      if (!raw) {
        setLegacyLocalCount(0);
        return;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setLegacyLocalCount(0);
        return;
      }
      const imported = await importLegacyTransactions(parsed);
      localStorage.removeItem('eldras6_data');
      setLegacyLocalCount(0);
      await loadWorkspaceData();
      notify('success', `${imported} transaksi lama berhasil diimpor.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal mengimpor data lama.');
    } finally {
      setMigratingLegacy(false);
    }
  };

  const handleLockApp = async () => {
    await logoutSession();
    setAuthenticated(false);
    setTransactions([]);
    setActiveTab('kasir');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm font-medium text-slate-500">Memuat aplikasi Eldras6...</div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <PinGate
        onUnlocked={() => {
          setAuthenticated(true);
          void loadWorkspaceData();
        }}
      />
    );
  }

  const currentNavLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Beranda · Kasir';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 justify-between no-print">
        <div>
          <div className="h-16 px-6 flex items-center border-b border-slate-200">
            <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap truncate">
              {settings.kosName.toUpperCase()}
            </span>
          </div>

          <nav className="p-4 space-y-1" aria-label="Navigasi utama">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const showOverdueBadge = item.id === 'kamar' && overdueTransactions.length > 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateToTab(item.id)}
                  className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {showOverdueBadge && (
                    <span className="text-xs font-mono tabular-nums font-bold text-red-700">
                      {overdueTransactions.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="px-2">
            <p className="text-xs font-semibold text-slate-900">Kasir Kos {settings.kosName}</p>
            <p className="text-xs text-emerald-700 font-medium">Spreadsheet &amp; WA Siap</p>
          </div>
          <button
            type="button"
            onClick={() => void handleLockApp()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 shrink-0" />
            Kunci Aplikasi
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[80vw] bg-white h-full border-r border-slate-200 flex flex-col justify-between p-4">
            <div className="space-y-4">
              <div className="flex items-center justify-between px-2 pb-3 border-b border-slate-100">
                <span className="text-base font-bold tracking-tight text-slate-900">
                  {settings.kosName.toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Tutup menu"
                  className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigateToTab(item.id)}
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'kamar' && overdueTransactions.length > 0 && (
                        <span className="text-xs font-mono tabular-nums font-bold text-red-700">
                          {overdueTransactions.length}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-slate-200">
              <button
                type="button"
                onClick={() => void handleLockApp()}
                className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 rounded-lg cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Kunci Aplikasi
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            {activeTab !== 'kasir' ? (
              <button
                type="button"
                onClick={() => navigateToTab('kasir')}
                aria-label="Kembali ke Beranda"
                className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 -ml-1 text-xs font-semibold text-indigo-700 bg-indigo-50 rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                Beranda
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Buka menu navigasi"
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 font-medium hidden sm:inline whitespace-nowrap">
                {settings.kosName}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-bold text-slate-900 truncate">{currentNavLabel}</h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs text-slate-500 font-medium whitespace-nowrap">
              {todayFormatted}
            </span>

            {activeTab !== 'kasir' && (
              <button
                type="button"
                onClick={() => navigateToTab('kasir')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Beranda · Kasir
              </button>
            )}
          </div>
        </header>

        {/* Quick mobile tab strip */}
        <div className="lg:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-1.5 overflow-x-auto no-print">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToTab(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-indigo-50 text-indigo-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.label}
                {item.id === 'kamar' && overdueTransactions.length > 0
                  ? ` (${overdueTransactions.length})`
                  : ''}
              </button>
            );
          })}
        </div>

        {/* Workspace Content */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 space-y-6">
          {/* Peringatan Waktu Check-Out Otomatis */}
          {overdueTransactions.length > 0 && activeTab !== 'kamar' && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <h2 className="text-sm font-bold text-red-900">
                    Peringatan: {overdueTransactions.length} Kamar Waktunya Check-Out
                  </h2>
                  <p className="text-xs text-red-700 mt-0.5">
                    {overdueTransactions
                      .map((tx) => `${tx.roomNumber} (${tx.guestName})`)
                      .join(', ')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                {overduePendingWa.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleQuickSendCheckOutWa(overduePendingWa[0])}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Kirim WA Selesai ({overduePendingWa[0].roomNumber})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigateToTab('kamar')}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pantau &amp; Konfirmasi
                </button>
              </div>
            </div>
          )}

          {activeTab === 'kasir' && (
            <CashierView
              activeTransactions={activeTransactions}
              sheetConnected={Boolean(settings.sheetWebAppUrl)}
              autoWaOnCheckIn={settings.autoWaOnCheckIn}
              onCreateTransaction={handleCreateTransaction}
              onOpenWhatsAppDraft={(tx) => openWaModalWithHistory(tx, 'checkin')}
            />
          )}

          {activeTab === 'kamar' && (
            <RoomMonitorView
              transactions={transactions}
              nowMs={nowMs}
              loading={loadingTx}
              onConfirmCheckout={(tx) => openConfirmWithHistory('checkout', tx)}
              onEditTransaction={openEditWithHistory}
              onSendWhatsApp={(tx, purpose) => openWaModalWithHistory(tx, purpose)}
              onQuickSendCheckOutWa={(tx) => void handleQuickSendCheckOutWa(tx)}
              onDeleteTransaction={(tx) => openConfirmWithHistory('delete', tx)}
              onGoToCashier={() => navigateToTab('kasir')}
            />
          )}

          {activeTab === 'laporan' && (
            <ReportView
              transactions={transactions}
              nowMs={nowMs}
              loading={loadingTx}
              kosName={settings.kosName}
              onConfirmCheckout={(tx) => openConfirmWithHistory('checkout', tx)}
              onEditTransaction={openEditWithHistory}
              onSendWhatsApp={(tx) => openWaModalWithHistory(tx, 'checkin')}
              onDeleteTransaction={(tx) => openConfirmWithHistory('delete', tx)}
              onGoToCashier={() => navigateToTab('kasir')}
              onNotify={notify}
            />
          )}

          {activeTab === 'pengaturan' && (
            <SettingsView
              settings={settings}
              legacyLocalCount={legacyLocalCount}
              migratingLegacy={migratingLegacy}
              onSaveSettings={handleSaveSettings}
              onMigrateLegacyLocalData={handleMigrateLegacyLocalData}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Modals & Toasts */}
      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.mode === 'checkout'
            ? `Konfirmasi Check-Out ${confirmTarget.tx.roomNumber}?`
            : `Hapus Transaksi ${confirmTarget?.tx.roomNumber}?`
        }
        description={
          confirmTarget?.mode === 'checkout'
            ? `Penghuni ${confirmTarget.tx.guestName} akan ditandai sudah keluar dan peringatan waktu check-out akan dimatikan.`
            : `Data transaksi atas nama ${confirmTarget?.tx.guestName} akan dihapus permanen dari laporan.`
        }
        confirmLabel={confirmTarget?.mode === 'checkout' ? 'Ya, Konfirmasi Keluar' : 'Ya, Hapus Data'}
        variant={confirmTarget?.mode === 'delete' ? 'danger' : 'primary'}
        loading={confirmLoading}
        onConfirm={() => void handleConfirmAction()}
        onCancel={() => setConfirmTarget(null)}
      />

      <EditTransactionModal
        transaction={editingTx}
        saving={savingEdit}
        onClose={() => setEditingTx(null)}
        onSave={handleSaveEdit}
      />

      <WhatsAppBillModal
        transaction={waModalState?.tx || null}
        initialPurpose={waModalState?.purpose || 'checkin'}
        kosName={settings.kosName}
        adminPhone={settings.adminPhone || DEFAULT_ADMIN_PHONE}
        hasWaGateway={Boolean(settings.waGatewayUrl || settings.hasWaGatewayToken)}
        onClose={() => setWaModalState(null)}
        onUpdatePhone={handleUpdatePhoneOnly}
        onMarkWaSent={handleMarkWaSent}
        onNotify={notify}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
