import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import { ensureUserProfile } from '../lib/firestoreService';
import { getCurrentMonthKey, getDaysInMonth } from '../lib/format';
import {
  DEFAULT_CATEGORY_LIMITS,
  EXPENSE_CATEGORIES,
  type BudgetAlert,
  type ExpenseCategory,
  type MonthlyBudget,
  type MonthlyInsight,
  type TransactionRecord,
  type UserProfile,
} from '../types/finance';

export function useFinanceData(selectedMonth: string) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);

  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [txLoading, setTxLoading] = useState(false);

  const [budget, setBudget] = useState<MonthlyBudget | null>(null);
  const [insight, setInsight] = useState<MonthlyInsight | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setProfileReady(false);
      setProfile(null);
      setTransactions([]);
      setBudget(null);
      setInsight(null);

      if (nextUser) {
        try {
          const loadedProfile = await ensureUserProfile(nextUser);
          const migratedKey = `clearledger_in_currency_${nextUser.uid}`;
          if (loadedProfile.currency === 'USD' && !localStorage.getItem(migratedKey)) {
            const { updateUserCurrency } = await import('../lib/firestoreService');
            await updateUserCurrency(nextUser.uid, 'INR');
            localStorage.setItem(migratedKey, '1');
            setProfile({ ...loadedProfile, currency: 'INR' });
          } else {
            localStorage.setItem(migratedKey, '1');
            setProfile(loadedProfile);
          }
          setProfileReady(true);
        } catch (err) {
          console.error('Failed to load user profile:', err);
        }
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;

  // Listen to user profile updates (e.g. currency change)
  useEffect(() => {
    if (!authReady || !profileReady || !uid) return;
    const path = `users/${uid}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsubscribe;
  }, [authReady, profileReady, uid]);

  // Listen to transactions for the selected month
  useEffect(() => {
    if (!authReady || !profileReady || !uid) return;
    setTxLoading(true);
    const path = `users/${uid}/transactions`;
    const q = query(
      collection(db, 'users', uid, 'transactions'),
      where('userId', '==', uid),
      where('monthKey', '==', selectedMonth),
      limit(250),
    );
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: TransactionRecord[] = snapshot.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TransactionRecord, 'id'>),
        }));
        list.sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
        setTransactions(list);
        setTxLoading(false);
      },
      (error) => {
        setTxLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      },
    );
    return unsubscribe;
  }, [authReady, profileReady, uid, selectedMonth]);

  // Listen to monthly budget
  useEffect(() => {
    if (!authReady || !profileReady || !uid) return;
    const path = `users/${uid}/budgets/${selectedMonth}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', uid, 'budgets', selectedMonth),
      (snap) => {
        if (snap.exists()) {
          setBudget(snap.data() as MonthlyBudget);
        } else {
          setBudget(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsubscribe;
  }, [authReady, profileReady, uid, selectedMonth]);

  // Listen to saved AI insights for the selected month
  useEffect(() => {
    if (!authReady || !profileReady || !uid) return;
    const path = `users/${uid}/insights/${selectedMonth}`;
    const unsubscribe = onSnapshot(
      doc(db, 'users', uid, 'insights', selectedMonth),
      (snap) => {
        if (snap.exists()) {
          setInsight(snap.data() as MonthlyInsight);
        } else {
          setInsight(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      },
    );
    return unsubscribe;
  }, [authReady, profileReady, uid, selectedMonth]);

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

    // Simple baseline pace forecast if no AI forecast is saved yet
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
    user,
    authReady,
    profile,
    profileReady,
    transactions,
    txLoading,
    budget,
    insight,
    metrics,
  };
}
