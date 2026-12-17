import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Travel',
  'Education',
  'Bills',
  'Entertainment',
  'Other',
] as const;

const ALL_CATEGORIES = [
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
] as const;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getFriendlyAiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 503,
      message: 'AI key is not configured. Please verify GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403') || raw.includes('401')) {
    return {
      status: 403,
      message: 'Gemini API key permission denied or invalid. Please check your key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI request quota reached. Please retry shortly or check your quota in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to complete AI analysis.',
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Auto-categorize a transaction from natural language or merchant/description
  app.post('/api/ai/categorize', async (req: Request, res: Response) => {
    try {
      const { text, merchant, description, amount, typeHint } = req.body ?? {};
      const inputSummary = [
        text ? `Raw input: "${String(text).slice(0, 300)}"` : '',
        merchant ? `Merchant: "${String(merchant).slice(0, 100)}"` : '',
        description ? `Description: "${String(description).slice(0, 300)}"` : '',
        amount ? `Amount: ${Number(amount)}` : '',
        typeHint ? `Type hint: ${String(typeHint)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      if (!inputSummary.trim()) {
        res.status(400).json({ error: 'Provide text, merchant, or description to categorize.' });
        return;
      }

      const ai = getAiClient();
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You are an accurate personal finance transaction parser and categorizer tailored for Indian users (INR / ₹, UPI, NEFT, IMPS, RuPay). ' +
          'Classify transactions into exactly one category from: Food (e.g. Swiggy, Zomato, BigBasket, Blinkit, Zepto, DMart, chai/tiffin), ' +
          'Shopping (e.g. Amazon India, Flipkart, Myntra, Ajio, Reliance Digital), ' +
          'Travel (e.g. IRCTC, Uber, Ola, Rapido, Metro, IndiGo, petrol/FASTag), ' +
          'Education (e.g. NPTEL, UpGrad, Udemy, books, coaching/tuition), ' +
          'Bills (e.g. BESCOM, MSEDCL, Jio, Airtel, rent, LPG, broadband, electricity), ' +
          'Entertainment (e.g. PVR, INOX, BookMyShow, Hotstar, Netflix, Spotify), ' +
          'Salary, Freelance, Investment (e.g. SIP, mutual funds, dividends), or Other. ' +
          'Set type to "income" for Salary, Freelance, Investment returns, refunds, or received payments, and "expense" otherwise. ' +
          'Extract a clean merchant name (max 60 chars), a concise description (max 120 chars), and numeric amount in INR if present in text (0 if not stated).',
        input: `Parse and categorize this transaction:\n${inputSummary}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['expense', 'income'] },
              category: { type: 'string', enum: [...ALL_CATEGORIES] },
              merchant: { type: 'string' },
              description: { type: 'string' },
              amount: { type: 'number' },
              rationale: { type: 'string' },
            },
            required: ['type', 'category', 'merchant', 'description', 'amount', 'rationale'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      const { status, message } = getFriendlyAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Analyze monthly spending patterns, forecast end-of-month total, and generate savings suggestions
  app.post('/api/ai/insights', async (req: Request, res: Response) => {
    try {
      const {
        monthKey,
        currency,
        currentDayOfMonth,
        daysInMonth,
        totalIncome,
        totalSpend,
        budget,
        categoryTotals,
        recentTransactions,
      } = req.body ?? {};

      if (!monthKey || !Array.isArray(recentTransactions)) {
        res.status(400).json({ error: 'monthKey and recentTransactions are required.' });
        return;
      }

      const ai = getAiClient();
      const compactTx = recentTransactions.slice(0, 60).map((tx: Record<string, unknown>) => ({
        date: String(tx.date ?? ''),
        type: String(tx.type ?? 'expense'),
        category: String(tx.category ?? 'Other'),
        merchant: String(tx.merchant ?? '').slice(0, 50),
        amount: Number(tx.amount ?? 0),
        description: String(tx.description ?? '').slice(0, 80),
      }));

      const payloadPrompt = JSON.stringify({
        monthKey,
        currency: currency || 'INR',
        currentDayOfMonth: Number(currentDayOfMonth || 15),
        daysInMonth: Number(daysInMonth || 30),
        totalIncome: Number(totalIncome || 0),
        totalSpend: Number(totalSpend || 0),
        budget: budget || null,
        categoryTotals: categoryTotals || {},
        transactions: compactTx,
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You are a sharp personal financial analyst for Indian households and professionals. Analyze the user ledger JSON for the month. ' +
          'Use the provided currency (typically INR / ₹ with Indian numbering where helpful). ' +
          '1) Estimate realistic projectedMonthSpend taking into account current daily run rate, fixed monthly bills (rent, electricity, broadband, EMI) vs discretionary daily spend (food delivery, UPI micro-spends, shopping), and days remaining. ' +
          '2) Write a clear, concise 2-3 sentence executive summary citing concrete figures and categories. ' +
          '3) Identify 3 to 5 specific spending patterns observed in the data (each under 140 chars). ' +
          '4) Provide 3 to 5 personalized, actionable savings suggestions grounded in actual merchants/categories from the ledger, each with an estimatedMonthlySavings number and target category.',
        input: `Analyze this monthly financial snapshot:\n${payloadPrompt}`,
        generation_config: { thinking_level: 'medium' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              projectedMonthSpend: { type: 'number' },
              summary: { type: 'string' },
              patterns: {
                type: 'array',
                items: { type: 'string' },
              },
              suggestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    detail: { type: 'string' },
                    category: { type: 'string', enum: [...EXPENSE_CATEGORIES] },
                    estimatedMonthlySavings: { type: 'number' },
                  },
                  required: ['title', 'detail', 'category', 'estimatedMonthlySavings'],
                },
              },
            },
            required: ['projectedMonthSpend', 'summary', 'patterns', 'suggestions'],
          },
        },
      });

      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        projectedMonthSpend: Math.max(0, Number(parsed.projectedMonthSpend || 0)),
        summary: String(parsed.summary || '').slice(0, 1450),
        patterns: Array.isArray(parsed.patterns) ? parsed.patterns.slice(0, 6).map(String) : [],
        suggestions: Array.isArray(parsed.suggestions)
          ? parsed.suggestions.slice(0, 6).map((s: Record<string, unknown>) => ({
              title: String(s.title ?? '').slice(0, 100),
              detail: String(s.detail ?? '').slice(0, 260),
              category: EXPENSE_CATEGORIES.includes(String(s.category) as (typeof EXPENSE_CATEGORIES)[number])
                ? String(s.category)
                : 'Other',
              estimatedMonthlySavings: Math.max(0, Number(s.estimatedMonthlySavings || 0)),
            }))
          : [],
      });
    } catch (err) {
      const { status, message } = getFriendlyAiError(err);
      res.status(status).json({ error: message });
    }
  });

  // Answer a focused user question about their ledger
  app.post('/api/ai/ask', async (req: Request, res: Response) => {
    try {
      const { question, monthKey, currency, totalIncome, totalSpend, categoryTotals, budget, transactions } =
        req.body ?? {};

      if (!question || typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Question is required.' });
        return;
      }

      const ai = getAiClient();
      const context = {
        monthKey,
        currency: currency || 'INR',
        totalIncome: Number(totalIncome || 0),
        totalSpend: Number(totalSpend || 0),
        categoryTotals: categoryTotals || {},
        budget: budget || null,
        recentTransactions: Array.isArray(transactions)
          ? transactions.slice(0, 40).map((t: Record<string, unknown>) => ({
              date: t.date,
              type: t.type,
              category: t.category,
              merchant: t.merchant,
              amount: t.amount,
            }))
          : [],
      };

      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You are a concise personal finance advisor. Answer the user question directly using the exact figures in their ledger context. Keep answers practical, specific, and under 140 words. Do not use markdown headers or code blocks.',
        input: `Ledger context:\n${JSON.stringify(context)}\n\nUser question: ${question.slice(0, 500)}`,
        generation_config: { thinking_level: 'low' },
      });

      res.json({ answer: interaction.output_text?.trim() || 'No answer generated.' });
    } catch (err) {
      const { status, message } = getFriendlyAiError(err);
      res.status(status).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ClearLedger server listening on http://0.0.0.0:${port}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
