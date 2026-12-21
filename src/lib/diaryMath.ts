import type { DiaryCategory, DiaryEntry, DiaryEntryType } from '../types';

export interface DiaryValidationInput {
  type: DiaryEntryType;
  crop: string;
  category: DiaryCategory;
  amount: string | number;
  quantity: string | number;
  unit: string;
  date: string;
  notes?: string;
}

export type DiaryValidationResult =
  | { ok: true; value: { amount: number; quantity: number; crop: string; unit: string; date: string; notes: string } }
  | { ok: false; errorKey: string };

export function validateDiaryInput(input: DiaryValidationInput): DiaryValidationResult {
  const crop = input.crop.trim();
  if (!crop) return { ok: false, errorKey: 'diary_err_crop' };

  const amountStr = String(input.amount).trim();
  if (!amountStr) return { ok: false, errorKey: 'diary_err_amount_empty' };

  const amount = Number(amountStr);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, errorKey: 'diary_err_amount_positive' };
  }

  const qtyStr = String(input.quantity).trim();
  const quantity = qtyStr === '' ? 0 : Number(qtyStr);
  if (!Number.isFinite(quantity) || quantity < 0) {
    return { ok: false, errorKey: 'diary_err_qty_negative' };
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date.trim())) {
    return { ok: false, errorKey: 'diary_err_date' };
  }

  return {
    ok: true,
    value: {
      amount: Math.round(amount * 100) / 100,
      quantity: Math.round(quantity * 100) / 100,
      crop,
      unit: input.unit.trim() || 'Quintal',
      date: input.date.trim(),
      notes: (input.notes ?? '').trim(),
    },
  };
}

export interface DiarySummary {
  totalIncome: number;
  totalExpense: number;
  netProfitLoss: number;
  harvestCount: number;
}

export function computeDiarySummary(entries: DiaryEntry[]): DiarySummary {
  let totalIncome = 0;
  let totalExpense = 0;
  let harvestCount = 0;

  for (const entry of entries) {
    if (entry.type === 'Income') {
      totalIncome += entry.amount;
    } else if (entry.type === 'Expense') {
      totalExpense += entry.amount;
    } else if (entry.type === 'Harvest') {
      harvestCount += 1;
      // Harvest estimated value counts towards income only when logged as Income; keep Harvest distinct from Expense/Income
    }
  }

  totalIncome = Math.round(totalIncome * 100) / 100;
  totalExpense = Math.round(totalExpense * 100) / 100;
  const netProfitLoss = Math.round((totalIncome - totalExpense) * 100) / 100;

  return { totalIncome, totalExpense, netProfitLoss, harvestCount };
}
