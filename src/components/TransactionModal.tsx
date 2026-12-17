import React, { useEffect, useState } from 'react';
import { Loader2, Sparkles, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type TransactionCategory,
  type TransactionRecord,
  type TransactionType,
} from '../types/finance';
import { getTodayDateStr } from '../lib/format';
import type { TransactionInput } from '../lib/firestoreService';

interface TransactionModalProps {
  open: boolean;
  editingTx: TransactionRecord | null;
  defaultMonth: string;
  onClose: () => void;
  onSave: (input: TransactionInput, editId?: string) => Promise<void>;
}

export function TransactionModal({
  open,
  editingTx,
  defaultMonth,
  onClose,
  onSave,
}: TransactionModalProps) {
  const [quickPrompt, setQuickPrompt] = useState('');
  const [aiParsing, setAiParsing] = useState(false);
  const [aiRationale, setAiRationale] = useState('');
  const [aiError, setAiError] = useState('');

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<TransactionCategory>('Food');
  const [merchant, setMerchant] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayDateStr());
  const [aiCategorized, setAiCategorized] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!open) return;
    setQuickPrompt('');
    setAiRationale('');
    setAiError('');
    setFormError('');

    if (editingTx) {
      setType(editingTx.type);
      setAmount(String(editingTx.amount));
      setCategory(editingTx.category);
      setMerchant(editingTx.merchant);
      setDescription(editingTx.description);
      setDate(editingTx.date);
      setAiCategorized(editingTx.aiCategorized);
    } else {
      const today = getTodayDateStr();
      const defaultDate = today.startsWith(defaultMonth) ? today : `${defaultMonth}-15`;
      setType('expense');
      setAmount('');
      setCategory('Food');
      setMerchant('');
      setDescription('');
      setDate(defaultDate);
      setAiCategorized(false);
    }
  }, [open, editingTx, defaultMonth]);

  if (!open) return null;

  const availableCategories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  async function handleAiParse(mode: 'quick' | 'fields') {
    setAiError('');
    setAiRationale('');
    setAiParsing(true);
    try {
      const payload =
        mode === 'quick'
          ? { text: quickPrompt }
          : {
              merchant,
              description,
              amount: Number(amount) || 0,
              typeHint: type,
            };

      const res = await fetch('/api/ai/categorize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Unable to categorize transaction.');
      }

      if (data.type === 'income' || data.type === 'expense') {
        setType(data.type);
      }
      if (data.category) {
        setCategory(data.category as TransactionCategory);
      }
      if (data.merchant && (mode === 'quick' || !merchant.trim())) {
        setMerchant(String(data.merchant).slice(0, 100));
      }
      if (data.description && (mode === 'quick' || !description.trim())) {
        setDescription(String(data.description).slice(0, 300));
      }
      if (Number(data.amount) > 0 && (!amount || mode === 'quick')) {
        setAmount(String(data.amount));
      }
      setAiCategorized(true);
      if (data.rationale) {
        setAiRationale(String(data.rationale));
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'AI categorization failed.');
    } finally {
      setAiParsing(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');
    const numAmount = Number(amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }
    if (!merchant.trim()) {
      setFormError('Enter a merchant or income source.');
      return;
    }
    if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)) {
      setFormError('Select a valid date.');
      return;
    }

    setSaving(true);
    try {
      await onSave(
        {
          type,
          amount: numAmount,
          category,
          merchant: merchant.trim(),
          description: description.trim(),
          date,
          aiCategorized,
        },
        editingTx?.id,
      );
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save transaction.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/45 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <h2 id="tx-modal-title" className="text-base font-semibold text-slate-900">
            {editingTx ? 'Edit Transaction' : 'Log Transaction'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {!editingTx && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 space-y-2.5">
              <label htmlFor="quick-ai-input" className="block text-xs font-medium text-slate-700">
                Smart Natural-Language Entry
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="quick-ai-input"
                  type="text"
                  value={quickPrompt}
                  onChange={(e) => setQuickPrompt(e.target.value)}
                  placeholder="e.g. BigBasket groceries ₹1,450"
                  className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
                <button
                  type="button"
                  disabled={aiParsing || !quickPrompt.trim()}
                  onClick={() => handleAiParse('quick')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {aiParsing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  Auto-Fill
                </button>
              </div>
              {aiRationale && (
                <p className="text-xs text-teal-800">
                  Categorized as {category} · {aiRationale}
                </p>
              )}
              {aiError && <p className="text-xs text-rose-700">{aiError}</p>}
            </div>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setType('expense');
                if (!EXPENSE_CATEGORIES.includes(category as (typeof EXPENSE_CATEGORIES)[number])) {
                  setCategory('Food');
                }
              }}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                type === 'expense'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Expense
            </button>
            <button
              type="button"
              onClick={() => {
                setType('income');
                if (!INCOME_CATEGORIES.includes(category as (typeof INCOME_CATEGORIES)[number])) {
                  setCategory('Salary');
                }
              }}
              className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                type === 'income'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Income
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-amount" className="block text-xs font-medium text-slate-700 mb-1.5">
                Amount
              </label>
              <input
                id="tx-amount"
                type="number"
                step="0.01"
                min="0.01"
                max="10000000"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div>
              <label htmlFor="tx-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Date
              </label>
              <input
                id="tx-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="tx-merchant" className="block text-xs font-medium text-slate-700 mb-1.5">
                {type === 'income' ? 'Source' : 'Merchant'}
              </label>
              <input
                id="tx-merchant"
                type="text"
                maxLength={100}
                required
                value={merchant}
                onChange={(e) => setMerchant(e.target.value)}
                placeholder={type === 'income' ? 'e.g. Infosys Payroll' : 'e.g. Swiggy / Third Wave Coffee'}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="tx-category" className="block text-xs font-medium text-slate-700">
                  Category
                </label>
                <button
                  type="button"
                  disabled={aiParsing || (!merchant.trim() && !description.trim())}
                  onClick={() => handleAiParse('fields')}
                  className="text-xs font-medium text-teal-700 hover:text-teal-800 disabled:opacity-40 whitespace-nowrap"
                >
                  {aiParsing ? 'Detecting...' : 'Detect with AI'}
                </button>
              </div>
              <select
                id="tx-category"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value as TransactionCategory);
                  setAiCategorized(false);
                }}
                className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tx-description" className="block text-xs font-medium text-slate-700 mb-1.5">
              Note (Optional)
            </label>
            <input
              id="tx-description"
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add UPI ref or spending context"
              className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
            />
          </div>

          {formError && (
            <p className="text-xs text-rose-700 font-medium" role="alert">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingTx ? 'Save Changes' : 'Save Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
