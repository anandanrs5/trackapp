import type { AppSettings, BackupPayload, PaymentRecord, PaymentStatus } from '../types';

const RECORDS_STORAGE_KEY = 'h2h_payment_tracker_records_v1';
const SETTINGS_STORAGE_KEY = 'h2h_payment_tracker_settings_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  currency: '₹',
  reminderIntervalDays: 2,
  lastReminderCheck: null,
  notificationsEnabled: false,
};

export const CURRENCY_OPTIONS = [
  { symbol: '₹', label: 'INR (₹)' },
  { symbol: '$', label: 'USD ($)' },
  { symbol: '€', label: 'EUR (€)' },
  { symbol: '£', label: 'GBP (£)' },
  { symbol: 'AED ', label: 'AED' },
];

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getPaidAmount(record: PaymentRecord): number {
  const sum = record.payments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0);
  return Math.round(sum * 100) / 100;
}

export function getOutstandingAmount(record: PaymentRecord): number {
  const diff = record.totalAmount - getPaidAmount(record);
  return Math.max(0, Math.round(diff * 100) / 100);
}

export function getRecordStatus(record: PaymentRecord): PaymentStatus {
  const paid = getPaidAmount(record);
  if (record.totalAmount > 0 && paid >= record.totalAmount - 0.005) {
    return 'paid';
  }
  if (paid > 0) {
    return 'partial';
  }
  return 'unpaid';
}

export function getStatusLabel(status: PaymentStatus): string {
  switch (status) {
    case 'paid':
      return 'Paid';
    case 'partial':
      return 'Partially paid';
    case 'unpaid':
      return 'Unpaid';
  }
}

export function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === '₹' ? 'en-IN' : 'en-US';
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(safe);
  return `${currency}${formatted}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getDaysSince(isoDate: string): number {
  if (!isoDate) return 0;
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  const target = new Date(parts[0], parts[1] - 1, parts[2]);
  const today = new Date();
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diffMs = startOfToday.getTime() - target.getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

export function loadRecords(): PaymentRecord[] {
  try {
    const raw = localStorage.getItem(RECORDS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidRecord);
  } catch {
    return [];
  }
}

export function saveRecords(records: PaymentRecord[]): void {
  try {
    localStorage.setItem(RECORDS_STORAGE_KEY, JSON.stringify(records));
    // Sync unpaid count to Android native bridge if running inside Android WebView
    const unpaidCount = records.filter((r) => getRecordStatus(r) !== 'paid').length;
    const totalOutstanding = records.reduce((sum, r) => sum + getOutstandingAmount(r), 0);
    const bridge = (window as unknown as {
      AndroidBridge?: { syncUnpaidSummary?: (count: number, total: string) => void };
    }).AndroidBridge;
    bridge?.syncUnpaidSummary?.(unpaidCount, totalOutstanding.toFixed(2));
  } catch {
    // Storage quota exceeded or restricted context
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SETTINGS,
      ...(typeof parsed === 'object' && parsed !== null ? parsed : {}),
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function isValidRecord(item: unknown): item is PaymentRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    typeof r.company === 'string' &&
    typeof r.description === 'string' &&
    typeof r.totalAmount === 'number' &&
    Number.isFinite(r.totalAmount) &&
    typeof r.date === 'string' &&
    Array.isArray(r.payments)
  );
}

export function parseBackupJson(rawText: string): {
  records: PaymentRecord[];
  settings?: Partial<AppSettings>;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText);
    const candidateArray = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as BackupPayload).records)
        ? (parsed as BackupPayload).records
        : null;

    if (!candidateArray) {
      return { records: [], error: 'JSON file does not contain a valid payment records array.' };
    }

    const normalized: PaymentRecord[] = [];
    const nowIso = new Date().toISOString();

    for (const entry of candidateArray) {
      if (!entry || typeof entry !== 'object') continue;
      const obj = entry as Record<string, unknown>;
      const company = String(obj.company ?? obj.customer ?? obj.name ?? '').trim();
      const description = String(obj.description ?? obj.work ?? obj.notes ?? '').trim();
      const totalAmount = Number(obj.totalAmount ?? obj.amount ?? 0);
      const date = typeof obj.date === 'string' && obj.date ? obj.date : getTodayISO();

      if (!company || !Number.isFinite(totalAmount) || totalAmount < 0) continue;

      let payments: PaymentRecord['payments'] = [];
      if (Array.isArray(obj.payments)) {
        payments = obj.payments
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .map((p) => ({
            id: typeof p.id === 'string' ? p.id : generateId(),
            amount: Math.max(0, Number(p.amount) || 0),
            date: typeof p.date === 'string' && p.date ? p.date : date,
            note: typeof p.note === 'string' ? p.note : undefined,
          }))
          .filter((p) => p.amount > 0);
      } else if (typeof obj.paidAmount === 'number' && obj.paidAmount > 0) {
        payments = [
          {
            id: generateId(),
            amount: obj.paidAmount,
            date,
            note: 'Imported payment',
          },
        ];
      }

      normalized.push({
        id: typeof obj.id === 'string' && obj.id ? obj.id : generateId(),
        company,
        description: description || 'General work',
        totalAmount: Math.round(totalAmount * 100) / 100,
        date,
        payments,
        createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : nowIso,
        updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : nowIso,
      });
    }

    if (normalized.length === 0) {
      return { records: [], error: 'No valid payment records were found in this JSON file.' };
    }

    const settings =
      parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as BackupPayload).settings
        : undefined;

    return { records: normalized, settings };
  } catch {
    return { records: [], error: 'Could not read JSON file. Please check that it is valid JSON.' };
  }
}

export function createSampleRecords(): PaymentRecord[] {
  const today = new Date();
  const offsetDate = (daysAgo: number) => {
    const d = new Date(today);
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const nowIso = today.toISOString();

  return [
    {
      id: generateId(),
      company: 'Apex Fabrication Works',
      description: 'CNC bracket batch (40 units) + surface finishing',
      totalAmount: 28500,
      date: offsetDate(5),
      payments: [
        { id: generateId(), amount: 12000, date: offsetDate(4), note: 'Initial advance (NEFT)' },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId(),
      company: 'Metro Cold Storage',
      description: 'Compressor panel rewiring & preventive servicing',
      totalAmount: 16000,
      date: offsetDate(3),
      payments: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: generateId(),
      company: 'Greenline Logistics',
      description: 'Warehouse lighting retrofit (Bay 2 & Bay 3)',
      totalAmount: 42000,
      date: offsetDate(9),
      payments: [
        { id: generateId(), amount: 20000, date: offsetDate(8), note: 'Advance payment' },
        { id: generateId(), amount: 22000, date: offsetDate(2), note: 'Final settlement (UPI)' },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}
