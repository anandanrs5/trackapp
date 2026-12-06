import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BookOpen,
  DatabaseBackup,
  Plus,
  Smartphone,
} from 'lucide-react';
import type { ActiveTab, AppSettings, PaymentRecord } from './types';
import {
  createSampleRecords,
  getDaysSince,
  getRecordStatus,
  loadRecords,
  loadSettings,
  saveRecords,
  saveSettings,
} from './lib/storage';
import { LedgerView } from './components/LedgerView';
import { RemindersView } from './components/RemindersView';
import { BackupView } from './components/BackupView';
import { AndroidApkView } from './components/AndroidApkView';
import { RecordFormModal } from './components/RecordFormModal';
import { PartialPaymentModal } from './components/PartialPaymentModal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: { id: ActiveTab; label: string; mobileLabel: string }[] = [
  { id: 'ledger', label: 'Ledger', mobileLabel: 'Ledger' },
  { id: 'reminders', label: 'Reminders', mobileLabel: 'Reminders' },
  { id: 'backup', label: 'Backup', mobileLabel: 'Backup' },
  { id: 'apk', label: 'Android APK', mobileLabel: 'APK' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('ledger');
  const [records, setRecords] = useState<PaymentRecord[]>(() => loadRecords());
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());

  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<PaymentRecord | null>(null);
  const [payingRecord, setPayingRecord] = useState<PaymentRecord | null>(null);
  const [apkBannerDismissed, setApkBannerDismissed] = useState(false);

  useEffect(() => {
    saveRecords(records);
  }, [records]);

  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  const overdueCount = useMemo(() => {
    return records.filter(
      (r) => getRecordStatus(r) !== 'paid' && getDaysSince(r.date) >= settings.reminderIntervalDays
    ).length;
  }, [records, settings.reminderIntervalDays]);

  const handleSaveRecord = (saved: PaymentRecord) => {
    setRecords((prev) => {
      const exists = prev.some((r) => r.id === saved.id);
      if (exists) {
        return prev.map((r) => (r.id === saved.id ? saved : r));
      }
      return [saved, ...prev];
    });
  };

  const handleRecordPayment = (
    recordId: string,
    amount: number,
    date: string,
    note: string,
    entryId: string
  ) => {
    const nowIso = new Date().toISOString();
    setRecords((prev) =>
      prev.map((r) => {
        if (r.id !== recordId) return r;
        return {
          ...r,
          payments: [
            ...r.payments,
            {
              id: entryId,
              amount,
              date,
              note: note || undefined,
            },
          ],
          updatedAt: nowIso,
        };
      })
    );
  };

  const handleDeleteRecord = (id: string) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleRestoreRecords = (
    incoming: PaymentRecord[],
    mode: 'replace' | 'merge',
    incomingSettings?: Partial<AppSettings>
  ) => {
    if (mode === 'replace') {
      setRecords(incoming);
    } else {
      setRecords((prev) => {
        const byId = new Map(prev.map((r) => [r.id, r]));
        for (const item of incoming) {
          byId.set(item.id, item);
        }
        return Array.from(byId.values());
      });
    }
    if (incomingSettings) {
      setSettings((prev) => ({ ...prev, ...incomingSettings }));
    }
  };

  const handleLoadSamples = () => {
    setRecords(createSampleRecords());
  };

  const openNewRecord = () => {
    setEditingRecord(null);
    setIsRecordModalOpen(true);
  };

  const openEditRecord = (record: PaymentRecord) => {
    setEditingRecord(record);
    setIsRecordModalOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col">
      {/* Desktop Top Bar (Strict 3-zone contract: wordmark — 4 nav links — 1 primary CTA) */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            H2H Payment Tracker
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-7 text-sm font-medium">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#0F172A] text-slate-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={openNewRecord}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Record</span>
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top App Bar (52px) */}
      <header className="md:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 flex items-center justify-between gap-3">
        <span className="text-base font-bold tracking-tight text-slate-900 truncate">
          H2H Payment Tracker
        </span>
        <button
          type="button"
          onClick={openNewRecord}
          className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-12 space-y-6">
        {/* Contextual Android & PWA workspace strip on Ledger view */}
        {activeTab === 'ledger' && !apkBannerDismissed && (
          <div className="bg-white border border-slate-200 rounded-2xl px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900">
                Ready for your Android phone
              </p>
              <p className="mt-0.5 text-sm text-slate-600">
                Install H2H Pay directly offline on Android Chrome, or download the complete Android Studio project ZIP with 2-day WorkManager reminders and GitHub Actions APK build.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <PWAInstallButton variant="secondary" showFallbackTrigger />
              <button
                type="button"
                onClick={() => setActiveTab('apk')}
                className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>Android APK &amp; ZIP</span>
              </button>
              <button
                type="button"
                onClick={() => setApkBannerDismissed(true)}
                className="min-h-[44px] px-2.5 text-xs font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Quiet inline unpaid follow-up notice when accounts exceed reminder interval */}
        {activeTab === 'ledger' && overdueCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200/80 text-sm text-amber-950">
            <span>
              <strong className="font-mono tabular-nums">{overdueCount}</strong>{' '}
              unpaid {overdueCount === 1 ? 'account has' : 'accounts have'} been open for at least{' '}
              {settings.reminderIntervalDays} days.
            </span>
            <button
              type="button"
              onClick={() => setActiveTab('reminders')}
              className="text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Review reminders
            </button>
          </div>
        )}

        {activeTab === 'ledger' && (
          <LedgerView
            records={records}
            currency={settings.currency}
            onAddNew={openNewRecord}
            onEdit={openEditRecord}
            onRecordPayment={(record) => setPayingRecord(record)}
            onDelete={handleDeleteRecord}
            onLoadSamples={handleLoadSamples}
          />
        )}

        {activeTab === 'reminders' && (
          <RemindersView
            records={records}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onRecordPayment={(record) => setPayingRecord(record)}
          />
        )}

        {activeTab === 'backup' && (
          <BackupView
            records={records}
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onRestoreRecords={handleRestoreRecords}
            onClearAll={() => setRecords([])}
          />
        )}

        {activeTab === 'apk' && (
          <AndroidApkView records={records} currency={settings.currency} />
        )}
      </main>

      {/* Quiet Desktop Footer */}
      <footer className="hidden md:block border-t border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between text-xs text-slate-500">
          <span>H2H Payment Tracker · Offline local storage</span>
          <button
            type="button"
            onClick={() => setActiveTab('backup')}
            className="text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
          >
            Back up records regularly
          </button>
        </div>
      </footer>

      {/* Mobile Fixed Bottom Tab Bar (58px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe"
      >
        <div className="grid grid-cols-4 h-[58px]">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const Icon =
              item.id === 'ledger'
                ? BookOpen
                : item.id === 'reminders'
                  ? Bell
                  : item.id === 'backup'
                    ? DatabaseBackup
                    : Smartphone;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  active ? 'text-[#0F172A]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
                <span>{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <RecordFormModal
        isOpen={isRecordModalOpen}
        currency={settings.currency}
        editingRecord={editingRecord}
        onClose={() => {
          setIsRecordModalOpen(false);
          setEditingRecord(null);
        }}
        onSave={handleSaveRecord}
      />

      <PartialPaymentModal
        record={payingRecord}
        currency={settings.currency}
        onClose={() => setPayingRecord(null)}
        onRecordPayment={handleRecordPayment}
      />

      <OfflineIndicator />
    </div>
  );
}
