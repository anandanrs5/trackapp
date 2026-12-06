import React, { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Trash2, Upload } from 'lucide-react';
import type { AppSettings, BackupPayload, PaymentRecord } from '../types';
import {
  CURRENCY_OPTIONS,
  formatMoney,
  getOutstandingAmount,
  getPaidAmount,
  getRecordStatus,
  getTodayISO,
  parseBackupJson,
} from '../lib/storage';

interface BackupViewProps {
  records: PaymentRecord[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreRecords: (incoming: PaymentRecord[], mode: 'replace' | 'merge', incomingSettings?: Partial<AppSettings>) => void;
  onClearAll: () => void;
}

export const BackupView: React.FC<BackupViewProps> = ({
  records,
  settings,
  onUpdateSettings,
  onRestoreRecords,
  onClearAll,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    records: PaymentRecord[];
    settings?: Partial<AppSettings>;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleDownloadJson = () => {
    const payload: BackupPayload = {
      app: 'H2HPaymentTracker',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings,
      records,
    };
    const json = JSON.stringify(payload, null, 2);
    const fileName = `h2h-payment-backup-${getTodayISO()}.json`;

    const bridge = (window as unknown as {
      AndroidBridge?: { exportBackupJson?: (name: string, content: string) => boolean };
    }).AndroidBridge;
    if (bridge?.exportBackupJson) {
      const ok = bridge.exportBackupJson(fileName, json);
      setFeedback({
        type: ok ? 'success' : 'error',
        message: ok
          ? `Saved ${fileName} to your device Downloads folder.`
          : 'Could not save backup file through Android storage.',
      });
      return;
    }

    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback({
      type: 'success',
      message: `Downloaded ${fileName} (${records.length} ${records.length === 1 ? 'record' : 'records'}).`,
    });
  };

  const handleDownloadCsv = () => {
    const headers = ['Company', 'Work Description', 'Date', 'Status', 'Total Amount', 'Received', 'Outstanding'];
    const csvEscape = (value: string | number) => `"${String(value).replace(/"/g, '""')}"`;
    const rows = records.map((r) => [
      csvEscape(r.company),
      csvEscape(r.description),
      csvEscape(r.date),
      csvEscape(getRecordStatus(r)),
      r.totalAmount.toFixed(2),
      getPaidAmount(r).toFixed(2),
      getOutstandingAmount(r).toFixed(2),
    ]);
    const csvContent = [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `h2h-payment-ledger-${getTodayISO()}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback({ type: 'success', message: 'Exported CSV spreadsheet.' });
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const result = parseBackupJson(String(reader.result ?? ''));
      if (result.error) {
        setPendingRestore(null);
        setFeedback({ type: 'error', message: result.error });
        return;
      }
      setFeedback(null);
      setPendingRestore({
        fileName: file.name,
        records: result.records,
        settings: result.settings,
      });
    };
    reader.readAsText(file);
  };

  const applyRestore = (mode: 'merge' | 'replace') => {
    if (!pendingRestore) return;
    onRestoreRecords(pendingRestore.records, mode, pendingRestore.settings);
    setFeedback({
      type: 'success',
      message:
        mode === 'replace'
          ? `Restored ${pendingRestore.records.length} records from ${pendingRestore.fileName}.`
          : `Merged ${pendingRestore.records.length} records from ${pendingRestore.fileName}.`,
    });
    setPendingRestore(null);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Backup & Export */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">JSON Backup &amp; Export</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              All records are stored locally on this device. Clearing browser/app data or uninstalling can erase records, so keep a JSON backup file saved regularly.
            </p>
            <div className="mt-4 pt-4 border-t border-slate-200 flex items-center gap-3 text-xs text-slate-500">
              <span className="font-mono tabular-nums text-slate-900 font-medium">
                {records.length} local {records.length === 1 ? 'record' : 'records'}
              </span>
              <span aria-hidden="true">·</span>
              <span>Compatible with H2H Android Studio app</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download JSON Backup</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={records.length === 0}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </section>

        {/* Restore from JSON */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col justify-between gap-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Restore from JSON</h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Import a previously saved H2H Payment Tracker JSON backup file. You can inspect the record count before merging or replacing current data.
            </p>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelected}
              className="hidden"
            />
            {!pendingRestore ? (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-900 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Choose JSON File</span>
              </button>
            ) : (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <p className="text-sm text-slate-700">
                  Ready to import <strong className="font-mono">{pendingRestore.records.length}</strong> records from{' '}
                  <span className="font-medium">{pendingRestore.fileName}</span> (
                  <span className="font-mono tabular-nums">
                    {formatMoney(
                      pendingRestore.records.reduce((s, r) => s + getOutstandingAmount(r), 0),
                      settings.currency
                    )}
                  </span>{' '}
                  outstanding).
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyRestore('merge')}
                    className="min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    Merge Records
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRestore('replace')}
                    className="min-h-[44px] px-4 py-2 rounded-lg border border-rose-300 bg-rose-50 text-rose-800 text-sm font-medium hover:bg-rose-100 transition-colors cursor-pointer"
                  >
                    Replace All
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingRestore(null)}
                    className="min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* Display preferences & data reset */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Currency Format</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Choose the currency symbol displayed across ledger totals and exported Android assets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {CURRENCY_OPTIONS.map((opt) => {
              const active = settings.currency === opt.symbol;
              return (
                <button
                  key={opt.symbol}
                  type="button"
                  onClick={() => onUpdateSettings({ currency: opt.symbol })}
                  className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Clear Local Data</h2>
            <p className="mt-0.5 text-sm text-slate-500">
              Permanently remove all payment records saved on this device. Download a JSON backup first.
            </p>
          </div>

          {!confirmClear ? (
            <button
              type="button"
              disabled={records.length === 0}
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-rose-200 text-rose-700 text-sm font-medium hover:bg-rose-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Clear All Records</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setConfirmClear(false);
                  setFeedback({ type: 'success', message: 'Cleared all local payment records.' });
                }}
                className="min-h-[44px] px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-medium hover:bg-rose-700 cursor-pointer"
              >
                Confirm Erase
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
