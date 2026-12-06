import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { PaymentRecord, SortOption, StatusFilter } from '../types';
import {
  formatDisplayDate,
  formatMoney,
  getDaysSince,
  getOutstandingAmount,
  getPaidAmount,
  getRecordStatus,
  getStatusLabel,
} from '../lib/storage';

interface LedgerViewProps {
  records: PaymentRecord[];
  currency: string;
  onAddNew: () => void;
  onEdit: (record: PaymentRecord) => void;
  onRecordPayment: (record: PaymentRecord) => void;
  onDelete: (id: string) => void;
  onLoadSamples: () => void;
}

const FILTER_TABS: { id: StatusFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'unpaid', label: 'Unpaid' },
  { id: 'partial', label: 'Partial' },
  { id: 'paid', label: 'Paid' },
];

export const LedgerView: React.FC<LedgerViewProps> = ({
  records,
  currency,
  onAddNew,
  onEdit,
  onRecordPayment,
  onDelete,
  onLoadSamples,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('date-desc');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const summary = useMemo(() => {
    let totalBilled = 0;
    let totalReceived = 0;
    let totalOutstanding = 0;
    let openCount = 0;
    let paidCount = 0;

    for (const r of records) {
      const paid = getPaidAmount(r);
      const outstanding = getOutstandingAmount(r);
      totalBilled += r.totalAmount;
      totalReceived += paid;
      totalOutstanding += outstanding;
      if (getRecordStatus(r) === 'paid') {
        paidCount += 1;
      } else {
        openCount += 1;
      }
    }

    const collectionRate = totalBilled > 0 ? Math.round((totalReceived / totalBilled) * 100) : 0;

    return {
      totalBilled,
      totalReceived,
      totalOutstanding,
      openCount,
      paidCount,
      collectionRate,
    };
  }, [records]);

  const counts = useMemo(() => {
    const result: Record<StatusFilter, number> = {
      all: records.length,
      unpaid: 0,
      partial: 0,
      paid: 0,
    };
    for (const r of records) {
      result[getRecordStatus(r)] += 1;
    }
    return result;
  }, [records]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((r) => {
      if (statusFilter !== 'all' && getRecordStatus(r) !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        r.company.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.date.includes(q)
      );
    });

    return [...list].sort((a, b) => {
      switch (sortBy) {
        case 'outstanding-desc':
          return getOutstandingAmount(b) - getOutstandingAmount(a);
        case 'company-asc':
          return a.company.localeCompare(b.company);
        case 'amount-desc':
          return b.totalAmount - a.totalAmount;
        case 'date-desc':
        default:
          return b.date.localeCompare(a.date);
      }
    });
  }, [records, searchQuery, statusFilter, sortBy]);

  const statusTextColor = (record: PaymentRecord) => {
    const status = getRecordStatus(record);
    if (status === 'paid') return 'text-emerald-700';
    if (status === 'partial') return 'text-amber-700';
    return 'text-rose-700';
  };

  return (
    <div className="space-y-6">
      {/* 4-column summary strip (single-elevation, hairline dividers, tabular-nums) */}
      <section aria-label="Payment totals" className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x divide-slate-200">
          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Outstanding balance</p>
            <p className="mt-1.5 text-2xl sm:text-[26px] font-mono font-semibold tabular-nums tracking-tight text-rose-700">
              {formatMoney(summary.totalOutstanding, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {summary.openCount} open {summary.openCount === 1 ? 'account' : 'accounts'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Received total</p>
            <p className="mt-1.5 text-2xl sm:text-[26px] font-mono font-semibold tabular-nums tracking-tight text-emerald-700">
              {formatMoney(summary.totalReceived, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {summary.paidCount} settled in full
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Total billed</p>
            <p className="mt-1.5 text-2xl sm:text-[26px] font-mono font-semibold tabular-nums tracking-tight text-slate-900">
              {formatMoney(summary.totalBilled, currency)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {records.length} total {records.length === 1 ? 'record' : 'records'}
            </p>
          </div>

          <div className="p-5">
            <p className="text-xs font-medium text-slate-500">Collection progress</p>
            <p className="mt-1.5 text-2xl sm:text-[26px] font-mono font-semibold tabular-nums tracking-tight text-slate-900">
              {summary.collectionRate}%
            </p>
            <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-[#0F172A] transition-all duration-200"
                style={{ width: `${summary.collectionRate}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Search, filter tabs, and sort toolbar */}
      <section aria-label="Ledger controls" className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search company, customer, or work..."
            aria-label="Search payment records"
            className="w-full min-h-[44px] rounded-lg border border-slate-200 bg-white pl-10 pr-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div
            role="tablist"
            aria-label="Filter by payment status"
            className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
          >
            {FILTER_TABS.map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label} <span className="font-mono tabular-nums text-slate-400 ml-0.5">{counts[tab.id]}</span>
                </button>
              );
            })}
          </div>

          <select
            aria-label="Sort records"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#0284C7] focus:outline-none focus:ring-2 focus:ring-[#0284C7]/20 cursor-pointer"
          >
            <option value="date-desc">Newest date</option>
            <option value="outstanding-desc">Highest outstanding</option>
            <option value="amount-desc">Largest billed</option>
            <option value="company-asc">Company A–Z</option>
          </select>
        </div>
      </section>

      {/* Ledger table / mobile list */}
      {records.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-14 text-center">
          <h2 className="text-lg font-semibold text-slate-900">Your payment ledger is empty</h2>
          <p className="mt-2 text-sm text-slate-600 max-w-md mx-auto">
            Add your first company or customer job to track partial payments, automatic balances, and 2-day unpaid reminders offline.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 min-h-[44px] px-5 py-2.5 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add First Record</span>
            </button>
            <button
              type="button"
              onClick={onLoadSamples}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <span>Load Sample Entries</span>
            </button>
          </div>
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl px-6 py-12 text-center">
          <p className="text-base font-medium text-slate-900">No matching records found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search query or switching the status filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
            }}
            className="mt-4 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3.5 pl-5 pr-3">Company / Work</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Date</th>
                  <th className="py-3.5 px-3 whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Billed</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Received</th>
                  <th className="py-3.5 px-3 text-right whitespace-nowrap">Outstanding</th>
                  <th className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 text-sm">
                {filteredRecords.map((record) => {
                  const status = getRecordStatus(record);
                  const paid = getPaidAmount(record);
                  const outstanding = getOutstandingAmount(record);
                  const daysOld = getDaysSince(record.date);
                  const isDeleting = pendingDeleteId === record.id;

                  return (
                    <tr
                      key={record.id}
                      className="hover:bg-slate-50/80 transition-colors align-middle"
                    >
                      <td className="py-3.5 pl-5 pr-3 max-w-xs">
                        <div className="font-semibold text-slate-900 truncate">{record.company}</div>
                        <div className="mt-0.5 text-xs text-slate-500 truncate">
                          {record.description}
                          {record.payments.length > 0 && (
                            <>
                              <span className="mx-1.5 text-slate-300">·</span>
                              <span>
                                {record.payments.length} {record.payments.length === 1 ? 'payment' : 'payments'}
                              </span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs tabular-nums text-slate-600">
                        <div>{formatDisplayDate(record.date)}</div>
                        {status !== 'paid' && daysOld > 0 && (
                          <div className="text-[11px] text-slate-400">{daysOld}d ago</div>
                        )}
                      </td>
                      <td className={`py-3.5 px-3 whitespace-nowrap text-xs font-medium ${statusTextColor(record)}`}>
                        {getStatusLabel(status)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-mono tabular-nums text-slate-700">
                        {formatMoney(record.totalAmount, currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-mono tabular-nums text-emerald-700">
                        {formatMoney(paid, currency)}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap font-mono font-semibold tabular-nums text-slate-900">
                        {outstanding > 0 ? formatMoney(outstanding, currency) : '—'}
                      </td>
                      <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                        {isDeleting ? (
                          <div className="inline-flex items-center gap-2">
                            <span className="text-xs text-rose-700 font-medium">Delete?</span>
                            <button
                              type="button"
                              onClick={() => {
                                onDelete(record.id);
                                setPendingDeleteId(null);
                              }}
                              className="px-2.5 py-1.5 rounded-md bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 cursor-pointer"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {status !== 'paid' ? (
                              <button
                                type="button"
                                onClick={() => onRecordPayment(record)}
                                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#0F172A] text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
                              >
                                <Wallet className="w-3.5 h-3.5" />
                                <span>Pay</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 text-xs text-emerald-700">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Settled</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onEdit(record)}
                              aria-label={`Edit ${record.company}`}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(record.id)}
                              aria-label={`Delete ${record.company}`}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-700 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile touch list rows */}
          <div className="md:hidden divide-y divide-slate-200">
            {filteredRecords.map((record) => {
              const status = getRecordStatus(record);
              const paid = getPaidAmount(record);
              const outstanding = getOutstandingAmount(record);
              const isDeleting = pendingDeleteId === record.id;

              return (
                <div key={record.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 truncate">{record.company}</h3>
                      <p className="mt-0.5 text-sm text-slate-600 line-clamp-2">{record.description}</p>
                      <div className="mt-1.5 flex items-center gap-2 text-xs text-slate-500">
                        <span className={`font-medium ${statusTextColor(record)}`}>
                          {getStatusLabel(status)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDisplayDate(record.date)}</span>
                        {record.payments.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{record.payments.length} pmts</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs text-slate-500">
                        {outstanding > 0 ? 'Outstanding' : 'Total paid'}
                      </p>
                      <p
                        className={`mt-0.5 text-base font-mono font-semibold tabular-nums ${
                          outstanding > 0 ? 'text-rose-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatMoney(outstanding > 0 ? outstanding : record.totalAmount, currency)}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500">
                        {formatMoney(paid, currency)} / {formatMoney(record.totalAmount, currency)}
                      </p>
                    </div>
                  </div>

                  {isDeleting ? (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                      <span className="text-xs font-medium text-rose-700">Delete this record?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteId(null)}
                          className="min-h-[40px] px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDelete(record.id);
                            setPendingDeleteId(null);
                          }}
                          className="min-h-[40px] px-3 rounded-lg bg-rose-600 text-xs font-medium text-white cursor-pointer"
                        >
                          Confirm Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
                      {status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => onRecordPayment(record)}
                          className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Wallet className="w-4 h-4" />
                          <span>Record Payment</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(record)}
                        className={`${
                          status === 'paid' ? 'flex-1' : ''
                        } min-h-[44px] px-3.5 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer`}
                      >
                        <Pencil className="w-4 h-4" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDeleteId(record.id)}
                        aria-label={`Delete ${record.company}`}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-rose-700 hover:bg-rose-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
