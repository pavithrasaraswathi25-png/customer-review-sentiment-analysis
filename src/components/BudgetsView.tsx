import React, { useEffect, useState } from 'react';
import { Check, Loader2, Save } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DEFAULT_CATEGORY_LIMITS,
  EXPENSE_CATEGORIES,
  type CategoryLimitsMap,
  type ExpenseCategory,
  type MonthlyBudget,
  type SupportedCurrency,
} from '../types/finance';
import { formatCurrency } from '../lib/format';

interface BudgetsViewProps {
  monthKey: string;
  currency: SupportedCurrency;
  budget: MonthlyBudget | null;
  totalExpenses: number;
  categoryTotals: Record<ExpenseCategory, number>;
  onSaveBudget: (
    totalLimit: number,
    categoryLimits: CategoryLimitsMap,
    alertThresholdPct: number,
  ) => Promise<void>;
}

export function BudgetsView({
  monthKey,
  currency,
  budget,
  totalExpenses,
  categoryTotals,
  onSaveBudget,
}: BudgetsViewProps) {
  const [totalLimit, setTotalLimit] = useState<string>('55000');
  const [alertThresholdPct, setAlertThresholdPct] = useState<string>('80');
  const [categoryLimits, setCategoryLimits] = useState<CategoryLimitsMap>({
    ...DEFAULT_CATEGORY_LIMITS,
  });
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (budget) {
      setTotalLimit(String(budget.totalLimit));
      setAlertThresholdPct(String(budget.alertThresholdPct));
      setCategoryLimits({ ...DEFAULT_CATEGORY_LIMITS, ...budget.categoryLimits });
    } else {
      setTotalLimit('55000');
      setAlertThresholdPct('80');
      setCategoryLimits({ ...DEFAULT_CATEGORY_LIMITS });
    }
    setSavedNotice(false);
    setError('');
  }, [budget, monthKey]);

  const parsedTotal = Math.max(0, Number(totalLimit) || 0);
  const parsedThreshold = Math.max(50, Math.min(100, Number(alertThresholdPct) || 80));

  const chartData = EXPENSE_CATEGORIES.map((cat) => ({
    category: cat,
    Budget: Number(categoryLimits[cat]) || 0,
    Actual: Number(categoryTotals[cat].toFixed(2)),
  }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedNotice(false);
    try {
      await onSaveBudget(parsedTotal, categoryLimits, parsedThreshold);
      setSavedNotice(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save budget.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Budget Editor Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Monthly Budget Plan</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Set monthly spending caps and warning thresholds for {monthKey}.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="budget-total" className="block text-xs font-medium text-slate-700 mb-1.5">
                Overall Monthly Limit
              </label>
              <input
                id="budget-total"
                type="number"
                min="0"
                step="500"
                value={totalLimit}
                onChange={(e) => setTotalLimit(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="budget-threshold" className="block text-xs font-medium text-slate-700 mb-1.5">
                Alert Threshold (%)
              </label>
              <input
                id="budget-threshold"
                type="number"
                min="50"
                max="100"
                value={alertThresholdPct}
                onChange={(e) => setAlertThresholdPct(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between text-xs font-medium text-slate-700">
              <span>Category Limits</span>
              <span className="font-mono tabular-nums text-slate-500">
                Sum:{' '}
                {formatCurrency(
                  EXPENSE_CATEGORIES.reduce((s, c) => s + (Number(categoryLimits[c]) || 0), 0),
                  currency,
                )}
              </span>
            </div>
            <div className="space-y-2.5">
              {EXPENSE_CATEGORIES.map((cat) => (
                <div key={cat} className="flex items-center justify-between gap-3">
                  <label htmlFor={`cat-limit-${cat}`} className="text-xs text-slate-700 w-28">
                    {cat}
                  </label>
                  <input
                    id={`cat-limit-${cat}`}
                    type="number"
                    min="0"
                    step="100"
                    value={categoryLimits[cat]}
                    onChange={(e) =>
                      setCategoryLimits((prev) => ({
                        ...prev,
                        [cat]: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm font-mono tabular-nums text-slate-900 text-right focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                  />
                </div>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-rose-700 font-medium">{error}</p>}

          <div className="flex items-center justify-between gap-3 pt-2">
            {savedNotice ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <Check className="w-3.5 h-3.5" />
                Budget plan saved
              </span>
            ) : (
              <span className="text-xs text-slate-400">Alerts trigger at {parsedThreshold}%</span>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Budget Plan
            </button>
          </div>
        </form>

        {/* Budget vs Actual Chart + Progress Breakdown */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4 mb-4">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Budget vs. Actual Spend</h3>
                <p className="text-xs text-slate-500">
                  Comparison across tracked expense categories
                </p>
              </div>
              <div className="text-right font-mono tabular-nums text-xs">
                <div className="font-semibold text-slate-900">
                  {formatCurrency(totalExpenses, currency)} spent
                </div>
                <div className="text-slate-500">
                  of {formatCurrency(parsedTotal, currency)} total limit
                </div>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={{ stroke: '#E2E8F0' }}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickLine={false}
                    axisLine={false}
                    width={52}
                  />
                  <Tooltip
                    formatter={(val) => formatCurrency(Number(val ?? 0), currency)}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #E2E8F0',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="Budget" fill="#CBD5E1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Actual" fill="#0F766E" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="px-6 py-4">
              <h3 className="text-sm font-semibold text-slate-900">Category Utilization</h3>
            </div>
            {EXPENSE_CATEGORIES.map((cat) => {
              const limit = Number(categoryLimits[cat]) || 0;
              const spent = categoryTotals[cat];
              const pct = limit > 0 ? (spent / limit) * 100 : 0;
              const status =
                limit <= 0
                  ? 'No limit'
                  : pct >= 100
                    ? 'Exceeded'
                    : pct >= parsedThreshold
                      ? 'Near limit'
                      : 'Nominal';

              const barColor =
                pct >= 100 ? 'bg-rose-600' : pct >= parsedThreshold ? 'bg-amber-500' : 'bg-teal-700';

              const statusColor =
                pct >= 100
                  ? 'text-rose-700'
                  : pct >= parsedThreshold
                    ? 'text-amber-700'
                    : 'text-emerald-700';

              return (
                <div key={cat} className="px-6 py-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-900">{cat}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className={`font-medium ${limit > 0 ? statusColor : 'text-slate-400'}`}>
                        {status}
                      </span>
                    </div>
                    <div className="font-mono tabular-nums text-slate-700">
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(spent, currency)}
                      </span>{' '}
                      / {formatCurrency(limit, currency)}
                    </div>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
