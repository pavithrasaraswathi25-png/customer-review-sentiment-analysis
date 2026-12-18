import {
  ALL_CATEGORIES,
  DEFAULT_CATEGORY_LIMITS,
  type CategoryLimitsMap,
  type MonthlyBudget,
  type MonthlyInsight,
  type SupportedCurrency,
  type TransactionCategory,
  type TransactionRecord,
  type TransactionType,
} from '../types/finance';

export interface TransactionInput {
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  merchant: string;
  description: string;
  date: string;
  aiCategorized: boolean;
}

const KEYS = {
  currency: 'clearledger_currency_v1',
  transactions: 'clearledger_transactions_v1',
  budgets: 'clearledger_budgets_v1',
  insights: 'clearledger_insights_v1',
};

export const LEDGER_CHANGE_EVENT = 'clearledger:change';

function notifyChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LEDGER_CHANGE_EVENT));
  }
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(key, JSON.stringify(value));
  notifyChange();
}

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function normalizeCategory(cat: string): TransactionCategory {
  return ALL_CATEGORIES.includes(cat as TransactionCategory)
    ? (cat as TransactionCategory)
    : 'Other';
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `tx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getStoredCurrency(): SupportedCurrency {
  const saved = readJson<string>(KEYS.currency, 'INR');
  const allowed: SupportedCurrency[] = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY'];
  return allowed.includes(saved as SupportedCurrency) ? (saved as SupportedCurrency) : 'INR';
}

export function setStoredCurrency(currency: SupportedCurrency): void {
  writeJson(KEYS.currency, currency);
}

export function getMonthTransactions(monthKey: string): TransactionRecord[] {
  const all = readJson<TransactionRecord[]>(KEYS.transactions, []);
  return all
    .filter((tx) => tx.monthKey === monthKey)
    .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
}

export async function createTransaction(input: TransactionInput): Promise<void> {
  const all = readJson<TransactionRecord[]>(KEYS.transactions, []);
  const cleanAmount = Math.min(10000000, Math.max(0.01, Number(input.amount) || 0));
  const cleanDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const next: TransactionRecord = {
    id: makeId(),
    userId: 'local',
    type: input.type === 'income' ? 'income' : 'expense',
    amount: Number(cleanAmount.toFixed(2)),
    category: normalizeCategory(input.category),
    merchant: clampString(input.merchant || 'General Merchant', 100) || 'General Merchant',
    description: clampString(input.description || '', 300),
    date: cleanDate,
    monthKey: cleanDate.slice(0, 7),
    aiCategorized: Boolean(input.aiCategorized),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  writeJson(KEYS.transactions, [next, ...all]);
}

export async function updateTransaction(
  transactionId: string,
  input: TransactionInput,
): Promise<void> {
  const all = readJson<TransactionRecord[]>(KEYS.transactions, []);
  const cleanAmount = Math.min(10000000, Math.max(0.01, Number(input.amount) || 0));
  const cleanDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const updated = all.map((tx) =>
    tx.id === transactionId
      ? {
          ...tx,
          type: (input.type === 'income' ? 'income' : 'expense') as TransactionType,
          amount: Number(cleanAmount.toFixed(2)),
          category: normalizeCategory(input.category),
          merchant: clampString(input.merchant || 'General Merchant', 100) || 'General Merchant',
          description: clampString(input.description || '', 300),
          date: cleanDate,
          monthKey: cleanDate.slice(0, 7),
          aiCategorized: Boolean(input.aiCategorized),
          updatedAt: nowIso,
        }
      : tx,
  );
  writeJson(KEYS.transactions, updated);
}

export async function deleteTransaction(transactionId: string): Promise<void> {
  const all = readJson<TransactionRecord[]>(KEYS.transactions, []);
  writeJson(
    KEYS.transactions,
    all.filter((tx) => tx.id !== transactionId),
  );
}

export function getMonthBudget(monthKey: string): MonthlyBudget | null {
  const map = readJson<Record<string, MonthlyBudget>>(KEYS.budgets, {});
  return map[monthKey] ?? null;
}

export async function saveMonthlyBudget(
  monthKey: string,
  totalLimit: number,
  categoryLimits: CategoryLimitsMap,
  alertThresholdPct: number,
): Promise<void> {
  const map = readJson<Record<string, MonthlyBudget>>(KEYS.budgets, {});
  const existing = map[monthKey];
  const nowIso = new Date().toISOString();

  const cleanLimits: CategoryLimitsMap = {
    Food: Math.max(0, Math.min(10000000, Number(categoryLimits.Food) || 0)),
    Shopping: Math.max(0, Math.min(10000000, Number(categoryLimits.Shopping) || 0)),
    Travel: Math.max(0, Math.min(10000000, Number(categoryLimits.Travel) || 0)),
    Education: Math.max(0, Math.min(10000000, Number(categoryLimits.Education) || 0)),
    Bills: Math.max(0, Math.min(10000000, Number(categoryLimits.Bills) || 0)),
    Entertainment: Math.max(0, Math.min(10000000, Number(categoryLimits.Entertainment) || 0)),
    Other: Math.max(0, Math.min(10000000, Number(categoryLimits.Other) || 0)),
  };

  map[monthKey] = {
    userId: 'local',
    monthKey,
    totalLimit: Math.max(0, Math.min(10000000, Number(totalLimit) || 0)),
    categoryLimits: cleanLimits,
    alertThresholdPct: Math.max(50, Math.min(100, Math.round(Number(alertThresholdPct) || 80))),
    createdAt: existing?.createdAt || nowIso,
    updatedAt: nowIso,
  };
  writeJson(KEYS.budgets, map);
}

export function getMonthInsight(monthKey: string): MonthlyInsight | null {
  const map = readJson<Record<string, MonthlyInsight>>(KEYS.insights, {});
  return map[monthKey] ?? null;
}

export async function saveMonthlyInsight(
  monthKey: string,
  insight: Omit<MonthlyInsight, 'userId' | 'monthKey' | 'updatedAt'>,
): Promise<void> {
  const map = readJson<Record<string, MonthlyInsight>>(KEYS.insights, {});
  map[monthKey] = {
    userId: 'local',
    monthKey,
    projectedMonthSpend: Math.max(0, Number(insight.projectedMonthSpend) || 0),
    summary: clampString(insight.summary || 'Analysis completed.', 1500),
    patterns: insight.patterns.slice(0, 6).map((p) => clampString(p, 200)),
    suggestions: insight.suggestions.slice(0, 6).map((s) => ({
      title: clampString(s.title, 100),
      detail: clampString(s.detail, 260),
      category: s.category,
      estimatedMonthlySavings: Math.max(0, Number(s.estimatedMonthlySavings) || 0),
    })),
    updatedAt: new Date().toISOString(),
  };
  writeJson(KEYS.insights, map);
}

export async function seedSampleMonth(monthKey: string): Promise<void> {
  const existing = readJson<TransactionRecord[]>(KEYS.transactions, []);
  const nowIso = new Date().toISOString();

  const samples: TransactionInput[] = [
    {
      type: 'income',
      amount: 95000,
      category: 'Salary',
      merchant: 'Bengaluru Tech Payroll',
      description: 'Monthly salary credit via NEFT',
      date: `${monthKey}-01`,
      aiCategorized: false,
    },
    {
      type: 'expense',
      amount: 14850,
      category: 'Bills',
      merchant: 'BESCOM & Airtel Fiber',
      description: 'House electricity, water & broadband bill',
      date: `${monthKey}-02`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 4650,
      category: 'Food',
      merchant: 'BigBasket & Blinkit',
      description: 'Weekly groceries, dairy and fresh produce',
      date: `${monthKey}-04`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 6500,
      category: 'Education',
      merchant: 'NPTEL & UpGrad Lab',
      description: 'Cloud engineering certification fee',
      date: `${monthKey}-06`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 5490,
      category: 'Shopping',
      merchant: 'Myntra & Flipkart',
      description: 'Formal wear and running shoes',
      date: `${monthKey}-09`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 3820,
      category: 'Travel',
      merchant: 'IRCTC & Uber India',
      description: 'Vande Bharat express ticket and metro rides',
      date: `${monthKey}-11`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 1650,
      category: 'Entertainment',
      merchant: 'PVR INOX & Hotstar',
      description: 'Weekend movie tickets and OTT bundle',
      date: `${monthKey}-13`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 2840,
      category: 'Food',
      merchant: 'Swiggy & Third Wave Coffee',
      description: 'Weekday lunches and filter coffee',
      date: `${monthKey}-15`,
      aiCategorized: true,
    },
    {
      type: 'expense',
      amount: 3290,
      category: 'Shopping',
      merchant: 'Amazon India',
      description: 'Desk accessories and home essentials',
      date: `${monthKey}-16`,
      aiCategorized: true,
    },
  ];

  const newRecords: TransactionRecord[] = samples.map((item) => ({
    id: makeId(),
    userId: 'local',
    type: item.type,
    amount: item.amount,
    category: item.category,
    merchant: item.merchant,
    description: item.description,
    date: item.date,
    monthKey,
    aiCategorized: item.aiCategorized,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  writeJson(KEYS.transactions, [...newRecords, ...existing]);

  const budgets = readJson<Record<string, MonthlyBudget>>(KEYS.budgets, {});
  if (!budgets[monthKey]) {
    budgets[monthKey] = {
      userId: 'local',
      monthKey,
      totalLimit: 55000,
      categoryLimits: { ...DEFAULT_CATEGORY_LIMITS },
      alertThresholdPct: 80,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    writeJson(KEYS.budgets, budgets);
  }
}
