import React, { useState } from 'react';
import { Loader2, Send, Sparkles, TrendingUp } from 'lucide-react';
import type {
  ExpenseCategory,
  MonthlyBudget,
  MonthlyInsight,
  SupportedCurrency,
  TransactionRecord,
} from '../types/finance';
import { formatCurrency } from '../lib/format';

interface AiInsightsViewProps {
  monthKey: string;
  currency: SupportedCurrency;
  transactions: TransactionRecord[];
  budget: MonthlyBudget | null;
  insight: MonthlyInsight | null;
  metrics: {
    totalIncome: number;
    totalExpenses: number;
    categoryTotals: Record<ExpenseCategory, number>;
    elapsedDays: number;
    daysInMonth: number;
  };
  onSaveInsight: (
    payload: Omit<MonthlyInsight, 'userId' | 'monthKey' | 'updatedAt'>,
  ) => Promise<void>;
}

export function AiInsightsView({
  monthKey,
  currency,
  transactions,
  budget,
  insight,
  metrics,
  onSaveInsight,
}: AiInsightsViewProps) {
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');

  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<{ q: string; a: string }[]>([]);
  const [askError, setAskError] = useState('');

  async function handleRunAnalysis() {
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const res = await fetch('/api/ai/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey,
          currency,
          currentDayOfMonth: metrics.elapsedDays,
          daysInMonth: metrics.daysInMonth,
          totalIncome: metrics.totalIncome,
          totalSpend: metrics.totalExpenses,
          budget: budget
            ? {
                totalLimit: budget.totalLimit,
                categoryLimits: budget.categoryLimits,
                alertThresholdPct: budget.alertThresholdPct,
              }
            : null,
          categoryTotals: metrics.categoryTotals,
          recentTransactions: transactions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate AI spending analysis.');
      }
      await onSaveInsight({
        projectedMonthSpend: Number(data.projectedMonthSpend || 0),
        summary: String(data.summary || ''),
        patterns: Array.isArray(data.patterns) ? data.patterns : [],
        suggestions: Array.isArray(data.suggestions) ? data.suggestions : [],
      });
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'Unable to analyze transactions.');
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!question.trim()) return;
    const currentQ = question.trim();
    setAsking(true);
    setAskError('');
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: currentQ,
          monthKey,
          currency,
          totalIncome: metrics.totalIncome,
          totalSpend: metrics.totalExpenses,
          categoryTotals: metrics.categoryTotals,
          budget: budget
            ? { totalLimit: budget.totalLimit, categoryLimits: budget.categoryLimits }
            : null,
          transactions,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to answer question.');
      }
      setQaHistory((prev) => [{ q: currentQ, a: String(data.answer || '') }, ...prev]);
      setQuestion('');
    } catch (err) {
      setAskError(err instanceof Error ? err.message : 'Unable to reach AI advisor.');
    } finally {
      setAsking(false);
    }
  }

  const totalPotentialSavings = insight
    ? insight.suggestions.reduce((sum, s) => sum + (Number(s.estimatedMonthlySavings) || 0), 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Header Action Strip */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <h3 className="text-base font-semibold text-slate-900">
            AI Spending Analysis & Forecast
          </h3>
          <p className="text-xs text-slate-500">
            Analyzes {transactions.length} transactions in {monthKey} to forecast end-of-month
            expenses and identify savings opportunities.
          </p>
        </div>
        <button
          type="button"
          disabled={analyzing || transactions.length === 0}
          onClick={handleRunAnalysis}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          {analyzing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          {insight ? 'Refresh AI Analysis' : 'Run AI Analysis'}
        </button>
      </section>

      {analysisError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-4 text-xs text-rose-800 font-medium">
          {analysisError}
        </div>
      )}

      {!insight ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-3">
          <h4 className="text-sm font-semibold text-slate-900">No AI report generated for {monthKey} yet</h4>
          <p className="text-sm text-slate-600 max-w-xl leading-relaxed">
            {transactions.length === 0
              ? 'Log at least one transaction in this month before running an AI spending analysis.'
              : 'Click "Run AI Analysis" above to inspect spending patterns, predict your month-end total, and get tailored savings recommendations.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Forecast + Patterns */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">Projected Month-End Spend</span>
                <TrendingUp className="w-4 h-4 text-teal-700" />
              </div>
              <div className="text-3xl font-semibold font-mono tabular-nums text-slate-900">
                {formatCurrency(insight.projectedMonthSpend, currency)}
              </div>
              {budget && budget.totalLimit > 0 && (
                <div className="text-xs font-mono tabular-nums">
                  {insight.projectedMonthSpend > budget.totalLimit ? (
                    <span className="text-rose-700 font-medium">
                      Projected {formatCurrency(insight.projectedMonthSpend - budget.totalLimit, currency)} over{' '}
                      {formatCurrency(budget.totalLimit, currency)} budget
                    </span>
                  ) : (
                    <span className="text-emerald-700 font-medium">
                      Projected {formatCurrency(budget.totalLimit - insight.projectedMonthSpend, currency)} under{' '}
                      {formatCurrency(budget.totalLimit, currency)} budget
                    </span>
                  )}
                </div>
              )}
              <p className="text-sm text-slate-600 leading-relaxed pt-2 border-t border-slate-100">
                {insight.summary}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h4 className="text-sm font-semibold text-slate-900">Detected Spending Patterns</h4>
              <ul className="space-y-2.5">
                {insight.patterns.map((pattern, idx) => (
                  <li key={idx} className="text-sm text-slate-700 flex items-start gap-2.5">
                    <span className="font-mono text-xs text-slate-400 mt-0.5 tabular-nums">
                      0{idx + 1}.
                    </span>
                    <span className="leading-relaxed">{pattern}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Personalized Savings Recommendations */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Personalized Savings Recommendations
                </h4>
                <p className="text-xs text-slate-500">Tailored to your actual category activity</p>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-xs text-slate-500">Potential Monthly Savings</div>
                <div className="text-sm font-semibold text-emerald-700">
                  {formatCurrency(totalPotentialSavings, currency)}
                </div>
              </div>
            </div>
            <div className="divide-y divide-slate-100">
              {insight.suggestions.map((sug, idx) => (
                <div key={idx} className="p-6 space-y-1.5">
                  <div className="flex items-start justify-between gap-4">
                    <h5 className="text-sm font-semibold text-slate-900">{sug.title}</h5>
                    <span className="font-mono tabular-nums text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                      Save {formatCurrency(sug.estimatedMonthlySavings, currency)}/mo
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">Category: {sug.category}</div>
                  <p className="text-sm text-slate-600 leading-relaxed pt-1">{sug.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Ask Financial Advisor */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Ask About Your Spending</h4>
          <p className="text-xs text-slate-500">
            Ask a specific question grounded in your {monthKey} transactions and budget limits.
          </p>
        </div>

        <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder='e.g. "Which category is growing fastest?" or "How can I save ₹5,000 next month?"'
            className="flex-1 min-w-0 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
          />
          <button
            type="submit"
            disabled={asking || !question.trim() || transactions.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Ask Advisor
          </button>
        </form>

        {askError && <p className="text-xs text-rose-700 font-medium">{askError}</p>}

        {qaHistory.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-4">
            {qaHistory.map((item, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-900">{item.q}</div>
                <p className="text-sm text-slate-600 leading-relaxed">{item.a}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
