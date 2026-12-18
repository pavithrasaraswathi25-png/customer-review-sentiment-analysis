import React, { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  ListOrdered,
  Loader2,
  LogOut,
  Menu,
  PiggyBank,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { auth, googleProvider } from './lib/firebase';
import {
  createTransaction,
  deleteTransaction,
  saveMonthlyBudget,
  saveMonthlyInsight,
  seedSampleMonth,
  updateTransaction,
  updateUserCurrency,
  type TransactionInput,
} from './lib/firestoreService';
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
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  const { user, authReady, profile, profileReady, transactions, txLoading, budget, insight, metrics } =
    useFinanceData(selectedMonth);

  const currency: SupportedCurrency = profile?.currency || 'INR';

  async function handleGoogleSignIn() {
    setAuthBusy(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `Domain "${host}" is not authorized for Firebase sign-in. Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, or sign in from the authorized preview URL.`,
        );
      } else if (msg.includes('auth/popup-blocked')) {
        setAuthError('Sign-in popup was blocked by your browser. Allow popups for this site and try again.');
      } else if (msg.includes('auth/popup-closed-by-user')) {
        setAuthError('Sign-in was canceled before completion.');
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSaveTransaction(input: TransactionInput, editId?: string) {
    if (!user) return;
    if (editId) {
      await updateTransaction(user.uid, editId, input);
    } else {
      await createTransaction(user.uid, input);
    }
  }

  if (!authReady || (user && !profileReady)) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-slate-900" />
          <span>Loading ledger workspace...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between p-6 md:p-12">
        <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-8">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            ClearLedger
          </span>
          <button
            type="button"
            disabled={authBusy}
            onClick={handleGoogleSignIn}
            className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            {authBusy ? 'Signing in...' : 'Sign In'}
          </button>
        </header>

        <main className="max-w-5xl w-full mx-auto my-auto py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Track daily expenses with clarity, budget discipline, and AI forecasting.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-xl">
              Record income and everyday spending across Food, Shopping, Travel, Education, Bills,
              and Entertainment. ClearLedger automatically categorizes entries, monitors monthly
              budget limits, and surfaces personalized ways to save.
            </p>
            <div className="pt-2 space-y-3">
              <button
                type="button"
                disabled={authBusy}
                onClick={handleGoogleSignIn}
                className="inline-flex items-center gap-2.5 px-5 py-2.5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                {authBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                Continue with Google
              </button>
              {authError && (
                <p className="text-xs text-rose-700 font-medium leading-relaxed max-w-lg" role="alert">
                  {authError}
                </p>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            <div className="p-5">
              <div className="text-xs font-semibold text-slate-900">01. Automatic Categorization</div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Enter receipts or natural phrases like "BigBasket groceries ₹1,450" and classify
                them into expense categories instantly.
              </p>
            </div>
            <div className="p-5">
              <div className="text-xs font-semibold text-slate-900">02. Monthly Budget Alerts</div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Set overall and per-category caps with early warnings before overspending occurs.
              </p>
            </div>
            <div className="p-5">
              <div className="text-xs font-semibold text-slate-900">03. Predictive Insights</div>
              <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                Forecast month-end spend and uncover tailored adjustments to improve monthly savings.
              </p>
            </div>
          </div>
        </main>

        <footer className="max-w-5xl w-full mx-auto text-xs text-slate-400">
          ClearLedger Personal Expense & Budget Workspace
        </footer>
      </div>
    );
  }

  const navItems: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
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
              onChange={(e) => updateUserCurrency(user.uid, e.target.value as SupportedCurrency)}
              className="bg-slate-50 border border-slate-200 rounded-md px-2 py-1 text-xs font-mono text-slate-800 focus:outline-none focus:border-slate-900"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-900 truncate">
                {profile?.displayName || user.displayName || 'Account'}
              </div>
              <div className="text-xs text-slate-500 truncate">{user.email}</div>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors shrink-0"
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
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
              <span className="text-xs text-slate-600 truncate">{user.email}</span>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="p-1.5 text-slate-500 hover:text-slate-900"
                aria-label="Sign out"
              >
                <LogOut className="w-4 h-4" />
              </button>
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
                await createTransaction(user.uid, input);
              }}
              onSeedSample={async () => {
                await seedSampleMonth(user.uid, selectedMonth);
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
                await deleteTransaction(user.uid, id);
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
                  user.uid,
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
                await saveMonthlyInsight(user.uid, selectedMonth, payload);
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
