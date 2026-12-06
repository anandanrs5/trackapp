import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { PaymentRecord } from '../types';
import {
  formatDisplayDate,
  formatMoney,
  generateId,
  getOutstandingAmount,
  getPaidAmount,
  getTodayISO,
} from '../lib/storage';

interface PartialPaymentModalProps {
  record: PaymentRecord | null;
  currency: string;
  onClose: () => void;
  onRecordPayment: (recordId: string, amount: number, date: string, note: string, entryId: string) => void;
}

export const PartialPaymentModal: React.FC<PartialPaymentModalProps> = ({
  record,
  currency,
  onClose,
  onRecordPayment,
}) => {
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!record) return;
    const remaining = getOutstandingAmount(record);
    setAmount(remaining > 0 ? String(remaining) : '');
    setDate(getTodayISO());
    setNote('');
    setError('');
  }, [record]);

  if (!record) return null;

  const paid = getPaidAmount(record);
  const outstanding = getOutstandingAmount(record);

  const applyPreset = (ratio: number) => {
    const val = Math.round(outstanding * ratio * 100) / 100;
    setAmount(String(val));
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a payment amount greater than zero.');
      return;
    }
    if (parsed > outstanding + 0.005) {
      setError(`Payment exceeds remaining balance (${formatMoney(outstanding, currency)}).`);
      return;
    }

    onRecordPayment(
      record.id,
      Math.round(parsed * 100) / 100,
      date || getTodayISO(),
      note.trim(),
      generateId()
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white border border-slate-200 p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1.5 bg-slate-300 rounded-full mx-auto mb-4" />
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-slate-900">Record Payment</h2>
            <p className="mt-1 text-sm text-slate-600 truncate">
              {record.company} · {record.description}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-3 border border-slate-200 rounded-xl divide-x divide-slate-200 bg-slate-50/70">
          <div className="p-3">
            <p className="text-xs text-slate-500">Billed</p>
            <p className="mt-1 text-sm font-mono font-semibold tabular-nums text-slate-900">
              {formatMoney(record.totalAmount, currency)}
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-slate-500">Received</p>
            <p className="mt-1 text-sm font-mono font-semibold tabular-nums text-emerald-700">
              {formatMoney(paid, currency)}
            </p>
          </div>
          <div className="p-3">
            <p className="text-xs text-slate-500">Remaining</p>
            <p className="mt-1 text-sm font-mono font-semibold tabular-nums text-rose-700">
              {formatMoney(outstanding, currency)}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="h2h-pay-amount" className="text-sm font-medium text-slate-700">
                Payment received ({currency.trim()})
              </label>
              {outstanding > 0 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset(0.25)}
                    className="px-2 py-1 rounded text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    25%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset(0.5)}
                    className="px-2 py-1 rounded text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
                  >
                    50%
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset(1)}
                    className="px-2 py-1 rounded text-xs font-medium text-slate-900 bg-slate-200 hover:bg-slate-300 transition-colors cursor-pointer"
                  >
                    Full balance
                  </button>
                </div>
              )}
            </div>
            <input
              id="h2h-pay-amount"
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-base font-mono tabular-nums text-slate-900 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              autoFocus
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="h2h-pay-date" className="block text-sm font-medium text-slate-700 mb-1.5">
                Payment date
              </label>
              <input
                id="h2h-pay-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              />
            </div>
            <div>
              <label htmlFor="h2h-pay-note" className="block text-sm font-medium text-slate-700 mb-1.5">
                Reference or note
              </label>
              <input
                id="h2h-pay-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="UPI, Cash, Cheque"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              />
            </div>
          </div>

          {record.payments.length > 0 && (
            <div className="pt-3 border-t border-slate-200">
              <p className="text-xs font-medium text-slate-500 mb-2">Previous payments</p>
              <ul className="space-y-1.5 max-h-32 overflow-y-auto">
                {record.payments.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex items-center justify-between text-xs text-slate-600"
                  >
                    <span className="truncate">
                      {formatDisplayDate(entry.date)}
                      {entry.note ? ` · ${entry.note}` : ''}
                    </span>
                    <span className="font-mono font-medium tabular-nums text-slate-900 shrink-0 ml-2">
                      {formatMoney(entry.amount, currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-lg bg-[#0F172A] text-sm font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Save Payment
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
