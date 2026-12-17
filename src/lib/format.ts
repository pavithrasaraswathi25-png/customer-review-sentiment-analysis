import type { SupportedCurrency, TransactionRecord } from '../types/finance';

const CURRENCY_LOCALE: Record<SupportedCurrency, string> = {
  USD: 'en-US',
  EUR: 'de-DE',
  GBP: 'en-GB',
  INR: 'en-IN',
  CAD: 'en-CA',
  AUD: 'en-AU',
  JPY: 'ja-JP',
};

export function formatCurrency(amount: number, currency: SupportedCurrency = 'INR'): string {
  const locale = CURRENCY_LOCALE[currency] || 'en-IN';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'JPY' || currency === 'INR' ? 0 : 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getTodayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  return new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1),
  );
}

export function shiftMonthKey(monthKey: string, delta: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return getCurrentMonthKey();
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getDaysInMonth(monthKey: string): number {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return 30;
  return new Date(y, m, 0).getDate();
}

export function exportTransactionsCsv(
  transactions: TransactionRecord[],
  monthKey: string,
): void {
  const headers = ['Date', 'Type', 'Category', 'Merchant', 'Description', 'Amount', 'AI Categorized'];
  const escape = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = transactions.map((t) =>
    [
      escape(t.date),
      escape(t.type),
      escape(t.category),
      escape(t.merchant),
      escape(t.description),
      escape(t.amount.toFixed(2)),
      escape(t.aiCategorized ? 'Yes' : 'No'),
    ].join(','),
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `clearledger-${monthKey}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
