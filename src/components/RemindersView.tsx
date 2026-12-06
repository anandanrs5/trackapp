import React, { useMemo, useState } from 'react';
import { Bell, Check, Copy, Wallet } from 'lucide-react';
import type { AppSettings, PaymentRecord } from '../types';
import {
  formatDisplayDate,
  formatMoney,
  getDaysSince,
  getOutstandingAmount,
  getRecordStatus,
  getStatusLabel,
} from '../lib/storage';

interface RemindersViewProps {
  records: PaymentRecord[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRecordPayment: (record: PaymentRecord) => void;
}

export const RemindersView: React.FC<RemindersViewProps> = ({
  records,
  settings,
  onUpdateSettings,
  onRecordPayment,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string>('');

  const openRecords = useMemo(() => {
    return records
      .filter((r) => getRecordStatus(r) !== 'paid')
      .sort((a, b) => getDaysSince(b.date) - getDaysSince(a.date));
  }, [records]);

  const dueForFollowUp = useMemo(() => {
    return openRecords.filter((r) => getDaysSince(r.date) >= settings.reminderIntervalDays);
  }, [openRecords, settings.reminderIntervalDays]);

  const totalOutstanding = useMemo(() => {
    return openRecords.reduce((sum, r) => sum + getOutstandingAmount(r), 0);
  }, [openRecords]);

  const notificationSupported = typeof window !== 'undefined' && 'Notification' in window;
  const permissionState = notificationSupported ? Notification.permission : 'unsupported';

  const handleEnableNotifications = async () => {
    if (!notificationSupported) {
      setNoticeMessage('Browser notifications are not available in this browser view. In-app reminders remain active.');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      if (result === 'granted') {
        onUpdateSettings({ notificationsEnabled: true });
        setNoticeMessage('Reminder notifications enabled on this device.');
      } else {
        onUpdateSettings({ notificationsEnabled: false });
        setNoticeMessage('Notification permission was not granted. You can enable it in browser site settings.');
      }
    } catch {
      setNoticeMessage('Could not request notification permission in this context.');
    }
  };

  const handleSendTestReminder = () => {
    const summaryText =
      openRecords.length === 0
        ? 'All customer accounts are settled with zero unpaid balance.'
        : `${openRecords.length} unpaid ${openRecords.length === 1 ? 'account' : 'accounts'} totaling ${formatMoney(totalOutstanding, settings.currency)}.`;

    if (notificationSupported && Notification.permission === 'granted') {
      new Notification('H2H Payment Reminder', {
        body: summaryText,
        icon: '/pwa-192x192.png',
      });
      setNoticeMessage(`Sent notification: ${summaryText}`);
    } else {
      setNoticeMessage(`Reminder preview: ${summaryText}`);
    }
    onUpdateSettings({ lastReminderCheck: new Date().toISOString() });
  };

  const handleCopyFollowUp = async (record: PaymentRecord) => {
    const remaining = formatMoney(getOutstandingAmount(record), settings.currency);
    const message = `Hello ${record.company}, friendly reminder regarding "${record.description}" (${formatDisplayDate(record.date)}). Remaining balance: ${remaining}. Please share an update when convenient. Thank you.`;
    try {
      await navigator.clipboard.writeText(message);
      setCopiedId(record.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setNoticeMessage(message);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Unpaid Balance Reminders</h1>
            <p className="mt-1 text-sm text-slate-600 max-w-2xl">
              Follow up on open balances every {settings.reminderIntervalDays} days. In the Android Studio wrapper, native WorkManager schedules this check automatically every 2 days even when the app is closed.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {permissionState !== 'granted' && (
              <button
                type="button"
                onClick={() => void handleEnableNotifications()}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                <span>Enable Alerts</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleSendTestReminder}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-sm font-medium hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span>Check Now</span>
            </button>
          </div>
        </div>

        <div className="mt-5 pt-5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-sm">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
            <span>
              Cadence: <strong className="text-slate-900 font-medium">Every {settings.reminderIntervalDays} days</strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Due for follow-up:{' '}
              <strong className="font-mono tabular-nums text-rose-700">
                {dueForFollowUp.length} {dueForFollowUp.length === 1 ? 'account' : 'accounts'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span>
              Open total:{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {formatMoney(totalOutstanding, settings.currency)}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="reminder-days" className="text-xs font-medium text-slate-500">
              Interval
            </label>
            <select
              id="reminder-days"
              value={settings.reminderIntervalDays}
              onChange={(e) => onUpdateSettings({ reminderIntervalDays: Number(e.target.value) })}
              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 cursor-pointer"
            >
              <option value={1}>Every 1 day</option>
              <option value={2}>Every 2 days (default)</option>
              <option value={3}>Every 3 days</option>
              <option value={7}>Every 7 days</option>
            </select>
          </div>
        </div>

        {noticeMessage && (
          <p className="mt-4 text-sm text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2.5">
            {noticeMessage}
          </p>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Follow-up Queue</h2>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {openRecords.length} open
          </span>
        </div>

        {openRecords.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-base font-medium text-slate-900">No unpaid balances right now</p>
            <p className="mt-1 text-sm text-slate-500">
              All logged accounts are paid in full. New unpaid or partially paid jobs will appear here automatically.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {openRecords.map((record) => {
              const days = getDaysSince(record.date);
              const isOverdue = days >= settings.reminderIntervalDays;
              const status = getRecordStatus(record);
              const remaining = getOutstandingAmount(record);
              const isCopied = copiedId === record.id;

              return (
                <li
                  key={record.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900">{record.company}</h3>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={`text-xs font-medium ${
                          status === 'partial' ? 'text-amber-700' : 'text-rose-700'
                        }`}
                      >
                        {getStatusLabel(status)}
                      </span>
                      {isOverdue && (
                        <>
                          <span className="text-slate-300" aria-hidden="true">·</span>
                          <span className="text-xs font-medium text-rose-700 font-mono tabular-nums">
                            {days}d pending
                          </span>
                        </>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{record.description}</p>
                    <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                      Work date {formatDisplayDate(record.date)} · Balance {formatMoney(remaining, settings.currency)}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyFollowUp(record)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      {isCopied ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                      <span>{isCopied ? 'Copied' : 'Copy Message'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onRecordPayment(record)}
                      className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-lg bg-[#0F172A] text-white text-xs font-medium hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>Record Payment</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};
