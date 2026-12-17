import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Database,
  Loader2,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CATEGORY_COLORS,
  EXPENSE_CATEGORIES,
  type BudgetAlert,
  type ExpenseCategory,
  type MonthlyBudget,
  type MonthlyInsight,
  type SupportedCurrency,
  type TransactionCategory,
  type TransactionRecord,
} from '../types/finance';
import { formatCurrency, getTodayDateStr } from '../lib/format';
import type { TransactionInput } from '../lib/firestoreService';

interface OverviewViewProps {
  monthKey: string;
  currency: SupportedCurrency;
  transactions: TransactionRecord[];
  txLoading: boolean;
  budget: MonthlyBudget | null;
  insight: MonthlyInsight | null;
  metrics: {
    totalIncome: number;
    totalExpenses: number;
    netSavings: number;
    savingsRate: number;
    categoryTotals: Record<ExpenseCategory, number>;
    alerts: BudgetAlert[];
    dailySeries: { day: string; expense: number; income: number }[];
    baselineProjectedSpend: number;
  };
  onOpenNewModal: () => void;
  onQuickAiCreate: (input: TransactionInput) => Promise<void>;
  onSeedSample: () => Promise<void>;
  onNavigate: (tab: 'overview' | 'transactions' | 'budgets' | 'insights') => void;
}

export function OverviewView({
  monthKey,
  currency,
  transactions,
  txLoading,
  budget,
  insight,
  metrics,
  onOpenNewModal,
  onQuickAiCreate,
  onSeedSample,
  onNavigate,
}: OverviewViewProps) {
  const [quickText, setQuickText] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [quickMsg, setQuickMsg] = useState('');
  const [quickErr, setQuickErr] = useState('');
  const [seeding, setSeeding] = useState(false);

  const projectedSpend = insight?.projectedMonthSpend ?? metrics.baselineProjectedSpend;
  const budgetLimit = budget?.totalLimit ?? 0;

  const categoryBreakdown = EXPENSE_CATEGORIES.map((cat) => ({
    name: cat,
    value: metrics.categoryTotals[cat],
    color: CATEGORY_COLORS[cat],
    pct: metrics.totalExpenses > 0 ? (metrics.categoryTotals[cat] / metrics.totalExpenses) * 100 : 0,
  }))
    .filter((c) => c.value > 0)
    .sort((a, b) => b.value - a.value);

  async function handleQuickSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quickText.trim()) return;
    setQuickBusy(true);
    setQuickErr('');
    setQuickMsg('');
    try {
      const res = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: quickText }),
      });
      const parsed = await res.json();
      if (!res.ok) {
        throw new Error(parsed.error || 'Could not parse transaction.');
      }
      const amt = Number(parsed.amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        throw new Error('Include an amount in your entry (e.g. "Uber ride ₹280").');
      }
      const today = getTodayDateStr();
      const targetDate = today.startsWith(monthKey) ? today : `${monthKey}-15`;

      await onQuickAiCreate({
        type: parsed.type === 'income' ? 'income' : 'expense',
        amount: amt,
        category: (parsed.category as TransactionCategory) || 'Other',
        merchant: String(parsed.merchant || quickText).slice(0, 100),
        description: String(parsed.description || '').slice(0, 300),
        date: targetDate,
        aiCategorized: true,
      });

      setQuickMsg(
        `Logged ${formatCurrency(amt, currency)} at ${parsed.merchant} under ${parsed.category}.`,
      );
      setQuickText('');
    } catch (err) {
      setQuickErr(err instanceof Error ? err.message : 'Quick entry failed.');
    } finally {
      setQuickBusy(false);
    }
  }

  async function handleLoadSample() {
    setSeeding(true);
    try {
      await onSeedSample();
    } finally {
      setSeeding(false);
    }
  }

  if (!txLoading && transactions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900">No transactions recorded for this month</h2>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Record your first expense or income entry to unlock spending charts, budget limit alerts,
            and AI-powered forecasting. You can also load a sample month of realistic transactions
            to explore the workspace right away.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onOpenNewModal}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Log First Transaction
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
              Load Sample Month
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section
        aria-label="Monthly Financial Summary"
        className="bg-white border border-slate-200 rounded-xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Income</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatCurrency(metrics.totalIncome, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {transactions.filter((t) => t.type === 'income').length} inflow entries
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Total Expenses</div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatCurrency(metrics.totalExpenses, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {budgetLimit > 0
              ? `${((metrics.totalExpenses / budgetLimit) * 100).toFixed(0)}% of ${formatCurrency(budgetLimit, currency)} limit`
              : `${transactions.filter((t) => t.type === 'expense').length} expense entries`}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Net Cashflow</div>
          <div
            className={`mt-1.5 text-2xl font-semibold font-mono tabular-nums ${
              metrics.netSavings >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {metrics.netSavings >= 0 ? '+' : ''}
            {formatCurrency(metrics.netSavings, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {metrics.totalIncome > 0
              ? `${metrics.savingsRate.toFixed(1)}% savings rate`
              : 'Add income to track rate'}
          </div>
        </div>

        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">
            {insight ? 'AI Projected Month-End' : 'Pace Projection'}
          </div>
          <div className="mt-1.5 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {formatCurrency(projectedSpend, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {insight ? 'AI pace & bill forecast' : 'Based on current daily spend'}
          </div>
        </div>
      </section>

      {/* Budget Alerts Banner */}
      {metrics.alerts.length > 0 && (
        <section
          aria-label="Budget Alerts"
          className="bg-white border border-slate-200 rounded-xl p-5 space-y-3"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Spending Limit Alerts ({metrics.alerts.length})</span>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
            >
              Adjust Budgets
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {metrics.alerts.map((alert) => (
              <div
                key={alert.id}
                className={`p-3.5 rounded-lg border text-sm flex items-start justify-between gap-3 ${
                  alert.severity === 'exceeded'
                    ? 'bg-rose-50/70 border-rose-200 text-rose-950'
                    : 'bg-amber-50/70 border-amber-200 text-amber-950'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold">
                    {alert.severity === 'exceeded' ? 'Exceeded Limit' : 'Approaching Limit'} ·{' '}
                    {alert.scope === 'overall' ? 'Overall Budget' : alert.scope}
                  </div>
                  <p className="text-xs opacity-90">{alert.message}</p>
                </div>
                <div className="text-right font-mono tabular-nums text-xs shrink-0">
                  <div className="font-semibold">{formatCurrency(alert.spent, currency)}</div>
                  <div className="opacity-75">of {formatCurrency(alert.limit, currency)}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Quick Natural-Language Entry */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <form onSubmit={handleQuickSubmit} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label htmlFor="overview-quick-ai" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
              Quick AI Log
            </label>
            <input
              id="overview-quick-ai"
              type="text"
              value={quickText}
              onChange={(e) => setQuickText(e.target.value)}
              placeholder='Type an expense naturally, e.g. "IRCTC train ticket ₹1,240" or "Freelance UPI payout ₹15,000"'
              className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            <button
              type="submit"
              disabled={quickBusy || !quickText.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {quickBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Categorize & Add
            </button>
          </div>
          {quickMsg && <p className="text-xs text-emerald-700 font-medium">{quickMsg}</p>}
          {quickErr && <p className="text-xs text-rose-700 font-medium">{quickErr}</p>}
        </form>
      </section>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Daily Expense Trend</h3>
              <p className="text-xs text-slate-500">Daily outflow across the selected month</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0F766E" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#0F766E" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={{ stroke: '#E2E8F0' }}
                  interval={4}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickLine={false}
                  axisLine={false}
                  width={56}
                  tickFormatter={(v) =>
                    currency === 'INR'
                      ? v >= 100000
                        ? `${(v / 100000).toFixed(1)}L`
                        : v >= 1000
                          ? `${(v / 1000).toFixed(0)}k`
                          : String(v)
                      : v >= 1000
                        ? `${(v / 1000).toFixed(1)}k`
                        : String(v)
                  }
                />
                <Tooltip
                  formatter={(value) => [formatCurrency(Number(value ?? 0), currency), 'Spent']}
                  labelFormatter={(label) => `Day ${label}`}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  stroke="#0F766E"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#expenseFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
          <div className="mb-4">
            <h3 className="text-sm font-semibold text-slate-900">Category Distribution</h3>
            <p className="text-xs text-slate-500">Share of total monthly spending</p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-slate-500 py-12">
              No expense transactions yet for this month.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={72}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => formatCurrency(Number(value ?? 0), currency)}
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {categoryBreakdown.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="text-slate-700 truncate">{item.name}</span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-900 shrink-0">
                      {formatCurrency(item.value, currency)}{' '}
                      <span className="text-slate-400">({item.pct.toFixed(0)}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions + AI Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Recent Transactions</h3>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
            >
              View All
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {transactions.slice(0, 6).map((tx) => (
              <div
                key={tx.id}
                className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{tx.merchant}</div>
                  <div className="text-xs text-slate-500 flex items-center gap-1.5">
                    <span>{tx.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{tx.date}</span>
                    {tx.aiCategorized && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>AI tagged</span>
                      </>
                    )}
                  </div>
                </div>
                <div
                  className={`text-sm font-mono tabular-nums font-medium shrink-0 ${
                    tx.type === 'income' ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {tx.type === 'income' ? '+' : '-'}
                  {formatCurrency(tx.amount, currency)}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">AI Financial Outlook</h3>
              <button
                type="button"
                onClick={() => onNavigate('insights')}
                className="text-xs font-medium text-teal-700 hover:text-teal-800 inline-flex items-center gap-1 whitespace-nowrap"
              >
                Open Full Analysis
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {insight ? (
              <div className="space-y-3">
                <p className="text-sm text-slate-600 leading-relaxed">{insight.summary}</p>
                {insight.suggestions.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-xs font-medium text-slate-500">Top Savings Opportunity</div>
                    <div className="text-sm font-medium text-slate-900">
                      {insight.suggestions[0].title}
                    </div>
                    <p className="text-xs text-slate-600">{insight.suggestions[0].detail}</p>
                    <div className="text-xs font-mono tabular-nums text-emerald-700 font-medium">
                      Est. savings: {formatCurrency(insight.suggestions[0].estimatedMonthlySavings, currency)}/mo
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-600 leading-relaxed">
                Generate an AI spending report to detect recurring habits, forecast end-of-month
                expenses, and receive personalized savings recommendations.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('insights')}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-slate-900 bg-slate-100 rounded-lg hover:bg-slate-200/80 transition-colors whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4 text-teal-700" />
            {insight ? 'Review Insights & Ask AI' : 'Generate AI Insights'}
          </button>
        </div>
      </div>
    </div>
  );
}
