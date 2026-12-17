export type TransactionType = 'expense' | 'income';

export type ExpenseCategory =
  | 'Food'
  | 'Shopping'
  | 'Travel'
  | 'Education'
  | 'Bills'
  | 'Entertainment'
  | 'Other';

export type IncomeCategory = 'Salary' | 'Freelance' | 'Investment' | 'Other';

export type TransactionCategory = ExpenseCategory | IncomeCategory;

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Shopping',
  'Travel',
  'Education',
  'Bills',
  'Entertainment',
  'Other',
];

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Salary',
  'Freelance',
  'Investment',
  'Other',
];

export const ALL_CATEGORIES: TransactionCategory[] = [
  'Food',
  'Shopping',
  'Travel',
  'Education',
  'Bills',
  'Entertainment',
  'Salary',
  'Freelance',
  'Investment',
  'Other',
];

export type SupportedCurrency = 'USD' | 'EUR' | 'GBP' | 'INR' | 'CAD' | 'AUD' | 'JPY';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  currency: SupportedCurrency;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  merchant: string;
  description: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  aiCategorized: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export type CategoryLimitsMap = Record<ExpenseCategory, number>;

export interface MonthlyBudget {
  userId: string;
  monthKey: string;
  totalLimit: number;
  categoryLimits: CategoryLimitsMap;
  alertThresholdPct: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface SavingsSuggestion {
  title: string;
  detail: string;
  category: ExpenseCategory;
  estimatedMonthlySavings: number;
}

export interface MonthlyInsight {
  userId: string;
  monthKey: string;
  projectedMonthSpend: number;
  summary: string;
  patterns: string[];
  suggestions: SavingsSuggestion[];
  updatedAt: unknown;
}

export interface BudgetAlert {
  id: string;
  scope: 'overall' | ExpenseCategory;
  severity: 'exceeded' | 'warning';
  spent: number;
  limit: number;
  percent: number;
  message: string;
}

export const CATEGORY_COLORS: Record<TransactionCategory, string> = {
  Food: '#0F766E',
  Shopping: '#2563EB',
  Travel: '#0284C7',
  Education: '#7C3AED',
  Bills: '#D97706',
  Entertainment: '#DB2777',
  Salary: '#16A34A',
  Freelance: '#059669',
  Investment: '#0D9488',
  Other: '#64748B',
};

export const DEFAULT_CATEGORY_LIMITS: CategoryLimitsMap = {
  Food: 12000,
  Shopping: 8000,
  Travel: 6000,
  Education: 5000,
  Bills: 18000,
  Entertainment: 4000,
  Other: 4000,
};
