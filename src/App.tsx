import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ListOrdered,
  Menu,
  PiggyBank,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import {
  createTransaction,
  deleteTransaction,
  saveMonthlyBudget,
  saveMonthlyInsight,
  seedSampleMonth,
  setStoredCurrency,
  updateTransaction,
  type TransactionInput,
} from './lib/ledgerStorage';
import { formatMonthLabel, getCurrentMonthKey, shiftMonthKey } from './lib/format';
import { useFinanceData } from './hooks/useFinanceData';
import type { SupportedCurrency, TransactionRecord } from './types/finance';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView } from './components/OverviewView';
import { TransactionsView } from './components/TransactionsView';
import { BudgetsView } from './components/BudgetsView';
import { AiInsightsView } from './components/AiInsightsView';
import { TransactionModal } from './components/TransactionModal';

type WorkspaceTab = 'overview' | 'transactions' | 'budgets' | 'insights';

const CURRENCIES: SupportedCurrency[] = ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY'];

function DashboardShell() {
  const [selectedMonth, setSelectedMonth] = useState<string>(getCurrentMonthKey);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionRecord | null>(null);

  const { currency, transactions, txLoading, budget, insight, metrics } =
    useFinanceData(selectedMonth);

  async function handleSaveTransaction(input: TransactionInput, editId?: string) {
    if (editId) {
      await updateTransaction(editId, input);
    } else {
      await createTransaction(input);
    }
  }

  const navItems: {
    id: WorkspaceTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'transactions', label: 'Transactions', icon: ListOrdered },
    { id: 'budgets', label: 'Budgets & Alerts', icon: PiggyBank },
    { id: 'insights', label: 'AI Insights', icon: Sparkles },
  ];

  const tabTitles: Record<WorkspaceTab, string> = {
    overview: 'Monthly Overview',
    transactions: 'Transactions Ledger',
    budgets: 'Budgets & Alerts',
    insights: 'AI Insights & Forecast',
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ClearLedger
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1" aria-label="Workspace Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="currency-select" className="text-xs font-medium text-slate-500">
              Currency
            </label>
            <select
              id="currency-select"
              value={currency}
              onChange={(e) => setStoredCurrency(e.target.value as SupportedCurrency)}
              className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-slate-900"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <p className="text-xs text-slate-400">Saved locally in this browser</p>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-white border-r border-slate-200 flex flex-col z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="text-base font-bold text-slate-900">ClearLedger</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <label htmlFor="mobile-currency-select" className="text-xs font-medium text-slate-500">
                Currency
              </label>
              <select
                id="mobile-currency-select"
                value={currency}
                onChange={(e) => setStoredCurrency(e.target.value as SupportedCurrency)}
                className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs font-mono text-slate-800"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">ClearLedger</span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">{tabTitles[activeTab]}</h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center border border-slate-200 rounded-lg bg-slate-50">
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, -1))}
                className="p-1.5 text-slate-600 hover:text-slate-900 transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 text-xs font-medium text-slate-800 whitespace-nowrap tabular-nums">
                {formatMonthLabel(selectedMonth)}
              </span>
              <button
                type="button"
                onClick={() => setSelectedMonth((m) => shiftMonthKey(m, 1))}
                className="p-1.5 text-slate-600 hover:text-slate-900 transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Log Transaction</span>
              <span className="sm:hidden">Log</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              monthKey={selectedMonth}
              currency={currency}
              transactions={transactions}
              txLoading={txLoading}
              budget={budget}
              insight={insight}
              metrics={metrics}
              onOpenNewModal={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              onQuickAiCreate={async (input) => {
                await createTransaction(input);
              }}
              onSeedSample={async () => {
                await seedSampleMonth(selectedMonth);
              }}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'transactions' && (
            <TransactionsView
              monthKey={selectedMonth}
              currency={currency}
              transactions={transactions}
              txLoading={txLoading}
              onOpenNewModal={() => {
                setEditingTx(null);
                setModalOpen(true);
              }}
              onEditTransaction={(tx) => {
                setEditingTx(tx);
                setModalOpen(true);
              }}
              onDeleteTransaction={async (id) => {
                await deleteTransaction(id);
              }}
            />
          )}

          {activeTab === 'budgets' && (
            <BudgetsView
              monthKey={selectedMonth}
              currency={currency}
              budget={budget}
              totalExpenses={metrics.totalExpenses}
              categoryTotals={metrics.categoryTotals}
              onSaveBudget={async (totalLimit, categoryLimits, alertThresholdPct) => {
                await saveMonthlyBudget(
                  selectedMonth,
                  totalLimit,
                  categoryLimits,
                  alertThresholdPct,
                );
              }}
            />
          )}

          {activeTab === 'insights' && (
            <AiInsightsView
              monthKey={selectedMonth}
              currency={currency}
              transactions={transactions}
              budget={budget}
              insight={insight}
              metrics={metrics}
              onSaveInsight={async (payload) => {
                await saveMonthlyInsight(selectedMonth, payload);
              }}
            />
          )}
        </main>
      </div>

      <TransactionModal
        open={modalOpen}
        editingTx={editingTx}
        defaultMonth={selectedMonth}
        onClose={() => {
          setModalOpen(false);
          setEditingTx(null);
        }}
        onSave={handleSaveTransaction}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardShell />
    </ErrorBoundary>
  );
}
