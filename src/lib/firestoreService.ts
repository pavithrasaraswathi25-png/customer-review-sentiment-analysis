import type { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  ALL_CATEGORIES,
  DEFAULT_CATEGORY_LIMITS,
  type CategoryLimitsMap,
  type MonthlyInsight,
  type SupportedCurrency,
  type TransactionCategory,
  type TransactionType,
  type UserProfile,
} from '../types/finance';

function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function normalizeCategory(cat: string): TransactionCategory {
  return ALL_CATEGORIES.includes(cat as TransactionCategory)
    ? (cat as TransactionCategory)
    : 'Other';
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const profilePayload = {
      userId: user.uid,
      displayName: clampString(user.displayName || user.email?.split('@')[0] || 'Account Owner', 100),
      email: clampString(user.email || 'user@example.com', 254),
      currency: 'INR' as SupportedCurrency,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profilePayload);
    const createdSnap = await getDoc(ref);
    return (createdSnap.data() as UserProfile) || (profilePayload as unknown as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserCurrency(uid: string, currency: SupportedCurrency): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      currency,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface TransactionInput {
  type: TransactionType;
  amount: number;
  category: TransactionCategory;
  merchant: string;
  description: string;
  date: string;
  aiCategorized: boolean;
}

export async function createTransaction(uid: string, input: TransactionInput): Promise<void> {
  const path = `users/${uid}/transactions`;
  const cleanAmount = Math.min(10000000, Math.max(0.01, Number(input.amount) || 0));
  const cleanDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const monthKey = cleanDate.slice(0, 7);

  try {
    await addDoc(collection(db, 'users', uid, 'transactions'), {
      userId: uid,
      type: input.type === 'income' ? 'income' : 'expense',
      amount: Number(cleanAmount.toFixed(2)),
      category: normalizeCategory(input.category),
      merchant: clampString(input.merchant || 'General Merchant', 100) || 'General Merchant',
      description: clampString(input.description || '', 300),
      date: cleanDate,
      monthKey,
      aiCategorized: Boolean(input.aiCategorized),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  uid: string,
  transactionId: string,
  input: TransactionInput,
): Promise<void> {
  const path = `users/${uid}/transactions/${transactionId}`;
  const cleanAmount = Math.min(10000000, Math.max(0.01, Number(input.amount) || 0));
  const cleanDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(input.date)
    ? input.date
    : new Date().toISOString().slice(0, 10);
  const monthKey = cleanDate.slice(0, 7);

  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', transactionId), {
      type: input.type === 'income' ? 'income' : 'expense',
      amount: Number(cleanAmount.toFixed(2)),
      category: normalizeCategory(input.category),
      merchant: clampString(input.merchant || 'General Merchant', 100) || 'General Merchant',
      description: clampString(input.description || '', 300),
      date: cleanDate,
      monthKey,
      aiCategorized: Boolean(input.aiCategorized),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, transactionId: string): Promise<void> {
  const path = `users/${uid}/transactions/${transactionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', transactionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveMonthlyBudget(
  uid: string,
  monthKey: string,
  totalLimit: number,
  categoryLimits: CategoryLimitsMap,
  alertThresholdPct: number,
): Promise<void> {
  const path = `users/${uid}/budgets/${monthKey}`;
  const ref = doc(db, 'users', uid, 'budgets', monthKey);
  const cleanLimits: CategoryLimitsMap = {
    Food: Math.max(0, Math.min(10000000, Number(categoryLimits.Food) || 0)),
    Shopping: Math.max(0, Math.min(10000000, Number(categoryLimits.Shopping) || 0)),
    Travel: Math.max(0, Math.min(10000000, Number(categoryLimits.Travel) || 0)),
    Education: Math.max(0, Math.min(10000000, Number(categoryLimits.Education) || 0)),
    Bills: Math.max(0, Math.min(10000000, Number(categoryLimits.Bills) || 0)),
    Entertainment: Math.max(0, Math.min(10000000, Number(categoryLimits.Entertainment) || 0)),
    Other: Math.max(0, Math.min(10000000, Number(categoryLimits.Other) || 0)),
  };
  const cleanTotal = Math.max(0, Math.min(10000000, Number(totalLimit) || 0));
  const cleanThreshold = Math.max(50, Math.min(100, Math.round(Number(alertThresholdPct) || 80)));

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        totalLimit: cleanTotal,
        categoryLimits: cleanLimits,
        alertThresholdPct: cleanThreshold,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        userId: uid,
        monthKey,
        totalLimit: cleanTotal,
        categoryLimits: cleanLimits,
        alertThresholdPct: cleanThreshold,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveMonthlyInsight(
  uid: string,
  monthKey: string,
  insight: Omit<MonthlyInsight, 'userId' | 'monthKey' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}/insights/${monthKey}`;
  const ref = doc(db, 'users', uid, 'insights', monthKey);
  const payload = {
    projectedMonthSpend: Math.max(0, Number(insight.projectedMonthSpend) || 0),
    summary: clampString(insight.summary || 'Analysis completed.', 1500),
    patterns: insight.patterns.slice(0, 6).map((p) => clampString(p, 200)),
    suggestions: insight.suggestions.slice(0, 6).map((s) => ({
      title: clampString(s.title, 100),
      detail: clampString(s.detail, 260),
      category: s.category,
      estimatedMonthlySavings: Math.max(0, Number(s.estimatedMonthlySavings) || 0),
    })),
    updatedAt: serverTimestamp(),
  };
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        userId: uid,
        monthKey,
        ...payload,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedSampleMonth(uid: string, monthKey: string): Promise<void> {
  const path = `users/${uid}/transactions`;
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

  try {
    const batch = writeBatch(db);
    for (const item of samples) {
      const txRef = doc(collection(db, 'users', uid, 'transactions'));
      batch.set(txRef, {
        userId: uid,
        type: item.type,
        amount: item.amount,
        category: item.category,
        merchant: item.merchant,
        description: item.description,
        date: item.date,
        monthKey,
        aiCategorized: item.aiCategorized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const budgetRef = doc(db, 'users', uid, 'budgets', monthKey);
    const budgetSnap = await getDoc(budgetRef);
    if (!budgetSnap.exists()) {
      batch.set(budgetRef, {
        userId: uid,
        monthKey,
        totalLimit: 55000,
        categoryLimits: { ...DEFAULT_CATEGORY_LIMITS },
        alertThresholdPct: 80,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
