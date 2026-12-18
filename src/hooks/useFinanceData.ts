import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getMonthBudget,
  getMonthInsight,
  getMonthTransactions,
  getStoredCurrency,
  LEDGER_CHANGE_EVENT,
} from '../lib/ledgerStorage';
import { getCurrentMonthKey, getDaysInMonth } from '../lib/format';
import {
  DEFAULT_CATEGORY_LIMITS,
  EXPENSE_CATEGORIES,
  type BudgetAlert,
  type ExpenseCategory,
  type MonthlyBudget,
  type MonthlyInsight,
  type SupportedCurrency,
  type TransactionRecord,
} from '../types/finance';

export function useFinanceData(selectedMonth: string) {
  const [currency, setCurrency] = useState<SupportedCurrency>(() => getStoredCurrency());
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    getMonthTransactions(selectedMonth),
  );
  const [budget, setBudget] = useState<MonthlyBudget | null>(() => getMonthBudget(selectedMonth));
  const [insight, setInsight] = useState<MonthlyInsight | null>(() => getMonthInsight(selectedMonth));

  const reload = useCallback(() => {
    setCurrency(getStoredCurrency());
    setTransactions(getMonthTransactions(selectedMonth));
    setBudget(getMonthBudget(selectedMonth));
    setInsight(getMonthInsight(selectedMonth));
  }, [selectedMonth]);

  useEffect(() => {
    reload();
    window.addEventListener(LEDGER_CHANGE_EVENT, reload);
    window.addEventListener('storage', reload);
    return () => {
      window.removeEventListener(LEDGER_CHANGE_EVENT, reload);
      window.removeEventListener('storage', reload);
    };
  }, [reload]);

  const metrics = useMemo(() => {
    let totalIncome = 0;
    let totalExpenses = 0;
    const categoryTotals: Record<ExpenseCategory, number> = {
      Food: 0,
      Shopping: 0,
      Travel: 0,
      Education: 0,
      Bills: 0,
      Entertainment: 0,
      Other: 0,
    };

    const daysInMonth = getDaysInMonth(selectedMonth);
    const dailyMap = new Map<string, { day: string; expense: number; income: number }>();
    for (let d = 1; d <= daysInMonth; d++) {
      const dayKey = String(d).padStart(2, '0');
      dailyMap.set(dayKey, { day: String(d), expense: 0, income: 0 });
    }

    for (const tx of transactions) {
      const amt = Number(tx.amount) || 0;
      const dayPart = tx.date.slice(8, 10);
      const dayEntry = dailyMap.get(dayPart);

      if (tx.type === 'income') {
        totalIncome += amt;
        if (dayEntry) dayEntry.income += amt;
      } else {
        totalExpenses += amt;
        const cat = EXPENSE_CATEGORIES.includes(tx.category as ExpenseCategory)
          ? (tx.category as ExpenseCategory)
          : 'Other';
        categoryTotals[cat] += amt;
        if (dayEntry) dayEntry.expense += amt;
      }
    }

    const activeLimits = budget?.categoryLimits ?? DEFAULT_CATEGORY_LIMITS;
    const overallLimit = budget?.totalLimit ?? 0;
    const thresholdPct = budget?.alertThresholdPct ?? 80;

    const alerts: BudgetAlert[] = [];
    if (overallLimit > 0) {
      const pct = (totalExpenses / overallLimit) * 100;
      if (pct >= 100) {
        alerts.push({
          id: 'overall-exceeded',
          scope: 'overall',
          severity: 'exceeded',
          spent: totalExpenses,
          limit: overallLimit,
          percent: pct,
          message: `Monthly spending has exceeded your overall limit (${pct.toFixed(0)}%).`,
        });
      } else if (pct >= thresholdPct) {
        alerts.push({
          id: 'overall-warning',
          scope: 'overall',
          severity: 'warning',
          spent: totalExpenses,
          limit: overallLimit,
          percent: pct,
          message: `Monthly spending is at ${pct.toFixed(0)}% of your overall budget limit.`,
        });
      }
    }

    for (const cat of EXPENSE_CATEGORIES) {
      const lim = activeLimits[cat] ?? 0;
      const spent = categoryTotals[cat];
      if (lim > 0 && spent > 0) {
        const pct = (spent / lim) * 100;
        if (pct >= 100) {
          alerts.push({
            id: `${cat}-exceeded`,
            scope: cat,
            severity: 'exceeded',
            spent,
            limit: lim,
            percent: pct,
            message: `${cat} spending exceeded its monthly budget (${pct.toFixed(0)}%).`,
          });
        } else if (pct >= thresholdPct) {
          alerts.push({
            id: `${cat}-warning`,
            scope: cat,
            severity: 'warning',
            spent,
            limit: lim,
            percent: pct,
            message: `${cat} is approaching its monthly limit (${pct.toFixed(0)}% used).`,
          });
        }
      }
    }

    const now = new Date();
    const isCurrentMonth = selectedMonth === getCurrentMonthKey();
    const elapsedDays = isCurrentMonth ? Math.max(1, now.getDate()) : daysInMonth;
    const baselineProjectedSpend =
      totalExpenses > 0 ? Math.round((totalExpenses / elapsedDays) * daysInMonth) : 0;

    return {
      totalIncome,
      totalExpenses,
      netSavings: totalIncome - totalExpenses,
      savingsRate: totalIncome > 0 ? ((totalIncome - totalExpenses) / totalIncome) * 100 : 0,
      categoryTotals,
      alerts,
      dailySeries: Array.from(dailyMap.values()),
      elapsedDays,
      daysInMonth,
      baselineProjectedSpend,
    };
  }, [transactions, budget, selectedMonth]);

  return {
    currency,
    transactions,
    txLoading: false,
    budget,
    insight,
    metrics,
  };
}
