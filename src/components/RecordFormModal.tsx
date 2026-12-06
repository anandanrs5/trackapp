import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import type { PaymentEntry, PaymentRecord } from '../types';
import { formatDisplayDate, formatMoney, generateId, getTodayISO } from '../lib/storage';

interface RecordFormModalProps {
  isOpen: boolean;
  currency: string;
  editingRecord: PaymentRecord | null;
  onClose: () => void;
  onSave: (record: PaymentRecord) => void;
}

export const RecordFormModal: React.FC<RecordFormModalProps> = ({
  isOpen,
  currency,
  editingRecord,
  onClose,
  onSave,
}) => {
  const [company, setCompany] = useState('');
  const [description, setDescription] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [initialPayment, setInitialPayment] = useState('');
  const [initialNote, setInitialNote] = useState('');
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    if (editingRecord) {
      setCompany(editingRecord.company);
      setDescription(editingRecord.description);
      setTotalAmount(String(editingRecord.totalAmount));
      setDate(editingRecord.date);
      setPayments(editingRecord.payments);
      setInitialPayment('');
      setInitialNote('');
    } else {
      setCompany('');
      setDescription('');
      setTotalAmount('');
      setDate(getTodayISO());
      setInitialPayment('');
      setInitialNote('');
      setPayments([]);
    }
    setError('');
  }, [isOpen, editingRecord]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedCompany = company.trim();
    const trimmedDesc = description.trim();
    const parsedTotal = Number(totalAmount);

    if (!trimmedCompany) {
      setError('Enter a company or customer name.');
      return;
    }
    if (!trimmedDesc) {
      setError('Enter a short work description.');
      return;
    }
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      setError('Enter a total amount greater than zero.');
      return;
    }

    const nowIso = new Date().toISOString();
    let finalPayments = [...payments];

    if (!editingRecord && initialPayment.trim() !== '') {
      const parsedInitial = Number(initialPayment);
      if (!Number.isFinite(parsedInitial) || parsedInitial < 0) {
        setError('Initial payment must be a valid positive number.');
        return;
      }
      if (parsedInitial > parsedTotal) {
        setError('Initial payment cannot exceed the total amount.');
        return;
      }
      if (parsedInitial > 0) {
        finalPayments = [
          {
            id: generateId(),
            amount: Math.round(parsedInitial * 100) / 100,
            date: date || getTodayISO(),
            note: initialNote.trim() || 'Initial payment',
          },
        ];
      }
    }

    const saved: PaymentRecord = {
      id: editingRecord ? editingRecord.id : generateId(),
      company: trimmedCompany,
      description: trimmedDesc,
      totalAmount: Math.round(parsedTotal * 100) / 100,
      date: date || getTodayISO(),
      payments: finalPayments,
      createdAt: editingRecord ? editingRecord.createdAt : nowIso,
      updatedAt: nowIso,
    };

    onSave(saved);
    onClose();
  };

  const handleRemovePayment = (paymentId: string) => {
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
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
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {editingRecord ? 'Edit Payment Record' : 'New Payment Record'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {editingRecord
                ? 'Update customer details, total billed amount, or recorded installments.'
                : 'Log customer work, total amount, and any initial payment received.'}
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

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="h2h-company" className="block text-sm font-medium text-slate-700 mb-1.5">
              Company or customer name
            </label>
            <input
              id="h2h-company"
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="e.g. Apex Fabrication Works"
              className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              autoFocus
            />
          </div>

          <div>
            <label htmlFor="h2h-desc" className="block text-sm font-medium text-slate-700 mb-1.5">
              Work description
            </label>
            <textarea
              id="h2h-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Motor rewinding and panel testing"
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="h2h-total" className="block text-sm font-medium text-slate-700 mb-1.5">
                Total amount ({currency.trim()})
              </label>
              <input
                id="h2h-total"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                placeholder="0.00"
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              />
            </div>

            <div>
              <label htmlFor="h2h-date" className="block text-sm font-medium text-slate-700 mb-1.5">
                Work date
              </label>
              <input
                id="h2h-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
              />
            </div>
          </div>

          {!editingRecord ? (
            <div className="pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="h2h-initial" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Initial payment (optional)
                </label>
                <input
                  id="h2h-initial"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={initialPayment}
                  onChange={(e) => setInitialPayment(e.target.value)}
                  placeholder="0.00"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                />
              </div>
              <div>
                <label htmlFor="h2h-note" className="block text-sm font-medium text-slate-700 mb-1.5">
                  Payment note (optional)
                </label>
                <input
                  id="h2h-note"
                  type="text"
                  value={initialNote}
                  onChange={(e) => setInitialNote(e.target.value)}
                  placeholder="Cash, UPI, NEFT"
                  className="w-full min-h-[44px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
                />
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-700">Recorded payments</span>
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {payments.length} {payments.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              {payments.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  No payments recorded yet. Use &ldquo;Record Payment&rdquo; from the ledger to log installments.
                </p>
              ) : (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                  {payments.map((entry) => (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-medium tabular-nums text-slate-900">
                          {formatMoney(entry.amount, currency)}
                        </span>
                        <span className="mx-2 text-slate-300">·</span>
                        <span className="text-xs text-slate-500">{formatDisplayDate(entry.date)}</span>
                        {entry.note && (
                          <p className="text-xs text-slate-500 truncate">{entry.note}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemovePayment(entry.id)}
                        aria-label="Remove payment entry"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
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
              {editingRecord ? 'Save Changes' : 'Save Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
