export type PaymentStatus = 'paid' | 'partial' | 'unpaid';

export interface PaymentEntry {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  note?: string;
}

export interface PaymentRecord {
  id: string;
  company: string;
  description: string;
  totalAmount: number;
  date: string; // YYYY-MM-DD
  payments: PaymentEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface AppSettings {
  currency: string;
  reminderIntervalDays: number;
  lastReminderCheck: string | null;
  notificationsEnabled: boolean;
}

export interface BackupPayload {
  app: 'H2HPaymentTracker';
  version: number;
  exportedAt: string;
  settings?: Partial<AppSettings>;
  records: PaymentRecord[];
}

export type ActiveTab = 'ledger' | 'reminders' | 'backup' | 'apk';

export type StatusFilter = 'all' | PaymentStatus;

export type SortOption = 'date-desc' | 'outstanding-desc' | 'company-asc' | 'amount-desc';
