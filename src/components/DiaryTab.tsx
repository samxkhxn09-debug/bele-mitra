import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Edit3,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  DiaryCategory,
  DiaryEntry,
  DiaryEntryType,
  Language,
} from '../types';
import { t } from '../i18n/translations';
import { computeDiarySummary, validateDiaryInput } from '../lib/diaryMath';
import { formatINR } from '../lib/calculators';
import { PRIMARY_CROP_OPTIONS } from '../data/seedData';

interface DiaryTabProps {
  ownerKey: string;
  language: Language;
  entries: DiaryEntry[];
  onSaveEntries: (nextEntries: DiaryEntry[]) => void;
}

const CATEGORIES: DiaryCategory[] = [
  'Seeds',
  'Fertilizer',
  'Labor',
  'Pesticides',
  'Equipment',
  'Sale',
  'Other',
];

const ENTRY_TYPES: DiaryEntryType[] = ['Expense', 'Income', 'Harvest'];

export const DiaryTab: React.FC<DiaryTabProps> = ({
  ownerKey,
  language,
  entries,
  onSaveEntries,
}) => {
  const [filter, setFilter] = useState<'All' | 'Expense' | 'Income'>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [type, setType] = useState<DiaryEntryType>('Expense');
  const [crop, setCrop] = useState('Paddy');
  const [category, setCategory] = useState<DiaryCategory>('Seeds');
  const [amount, setAmount] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('Kg');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const summary = useMemo(() => computeDiarySummary(entries), [entries]);

  const filteredEntries = useMemo(() => {
    const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
    if (filter === 'All') return sorted;
    return sorted.filter((e) => e.type === filter);
  }, [entries, filter]);

  const openNewModal = () => {
    setEditingId(null);
    setType('Expense');
    setCrop('Paddy');
    setCategory('Seeds');
    setAmount('');
    setQuantity('');
    setUnit('Kg');
    setDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (entry: DiaryEntry) => {
    setEditingId(entry.id);
    setType(entry.type);
    setCrop(entry.crop);
    setCategory(entry.category);
    setAmount(String(entry.amount));
    setQuantity(entry.quantity ? String(entry.quantity) : '');
    setUnit(entry.unit);
    setDate(entry.date);
    setNotes(entry.notes);
    setError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const result = validateDiaryInput({
      type,
      crop,
      category,
      amount,
      quantity,
      unit,
      date,
      notes,
    });
    if (!result.ok) {
      setError(t(language, result.errorKey));
      return;
    }

    const nowIso = new Date().toISOString();
    if (editingId) {
      const updated = entries.map((item) =>
        item.id === editingId
          ? {
              ...item,
              type,
              crop: result.value.crop,
              category,
              amount: result.value.amount,
              quantity: result.value.quantity,
              unit: result.value.unit,
              date: result.value.date,
              notes: result.value.notes,
              syncStatus: 'synced' as const,
              updatedAt: nowIso,
            }
          : item,
      );
      onSaveEntries(updated);
    } else {
      const created: DiaryEntry = {
        id: `diary-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ownerKey,
        type,
        crop: result.value.crop,
        category,
        amount: result.value.amount,
        quantity: result.value.quantity,
        unit: result.value.unit,
        date: result.value.date,
        notes: result.value.notes,
        syncStatus: 'synced',
        updatedAt: nowIso,
      };
      onSaveEntries([created, ...entries]);
    }
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    onSaveEntries(entries.filter((e) => e.id !== id));
  };

  return (
    <div className="space-y-6">
      {/* Header + Add Entry */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#111827]">{t(language, 'diaryTitle')}</h1>
          <p className="text-sm text-[#4B5563]">{t(language, 'diarySubtitle')}</p>
        </div>

        <button
          type="button"
          onClick={openNewModal}
          className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-5 h-5" />
          <span>{t(language, 'addEntryBtn')}</span>
        </button>
      </div>

      {/* Live Deterministic Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5">
          <div className="text-xs font-semibold text-[#526058] flex items-center justify-between">
            <span>{t(language, 'totalIncome')}</span>
            <TrendingUp className="w-4 h-4 text-[#166534]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-nums text-[#166534] mt-2">
            {formatINR(summary.totalIncome)}
          </div>
        </div>

        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5">
          <div className="text-xs font-semibold text-[#526058] flex items-center justify-between">
            <span>{t(language, 'totalExpense')}</span>
            <TrendingDown className="w-4 h-4 text-[#991B1B]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-nums text-[#991B1B] mt-2">
            {formatINR(summary.totalExpense)}
          </div>
        </div>

        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5">
          <div className="text-xs font-semibold text-[#526058]">
            {summary.netProfitLoss >= 0 ? t(language, 'netProfit') : t(language, 'netLoss')}
          </div>
          <div
            className={`text-2xl font-extrabold font-mono-nums mt-2 ${
              summary.netProfitLoss >= 0 ? 'text-[#1B5E20]' : 'text-[#991B1B]'
            }`}
          >
            {summary.netProfitLoss < 0 ? '-' : ''}
            {formatINR(Math.abs(summary.netProfitLoss))}
          </div>
        </div>
      </section>

      {/* Filter Segmented Controls */}
      <div className="inline-flex p-1 bg-[#EBF1EC] rounded-xl">
        {(['All', 'Expense', 'Income'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`min-h-[40px] px-4 py-1.5 rounded-lg text-sm font-bold whitespace-nowrap transition-colors ${
              filter === tab ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
            }`}
          >
            {t(language, `filter${tab}`)}
          </button>
        ))}
      </div>

      {/* Entries List */}
      {filteredEntries.length === 0 ? (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-8 text-center text-base text-[#4B5563]">
          {t(language, 'diaryEmpty')}
        </div>
      ) : (
        <ul className="space-y-3">
          {filteredEntries.map((entry) => (
            <li
              key={entry.id}
              className="bg-white border border-[#DDE5DE] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-extrabold text-[#111827]">{entry.crop}</span>
                  <span className="text-xs text-[#526058]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-sm font-semibold text-[#374151]">{entry.category}</span>
                  <span className="text-xs text-[#526058]" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`text-xs font-bold ${
                      entry.type === 'Income'
                        ? 'text-[#166534]'
                        : entry.type === 'Expense'
                          ? 'text-[#991B1B]'
                          : 'text-[#92400E]'
                    }`}
                  >
                    {entry.type}
                  </span>
                </div>

                <div className="text-xs text-[#526058] flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono-nums">
                  <span>{entry.date}</span>
                  {entry.quantity > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {entry.quantity} {entry.unit}
                      </span>
                    </>
                  )}
                </div>

                {entry.notes && (
                  <p className="text-sm text-[#4B5563] pt-0.5">{entry.notes}</p>
                )}
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <span
                  className={`text-lg font-extrabold font-mono-nums ${
                    entry.type === 'Income'
                      ? 'text-[#166534]'
                      : entry.type === 'Expense'
                        ? 'text-[#991B1B]'
                        : 'text-[#111827]'
                  }`}
                >
                  {entry.type === 'Income' ? '+' : entry.type === 'Expense' ? '-' : ''}
                  {formatINR(entry.amount)}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(entry)}
                    aria-label={`${t(language, 'editBtn')} ${entry.crop} ${entry.category}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#DDE5DE] hover:bg-[#F2F7F2] text-[#374151]"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(entry.id)}
                    aria-label={`${t(language, 'deleteBtn')} ${entry.crop} ${entry.category}`}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#FECACA] hover:bg-[#FEF2F2] text-[#991B1B]"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Add / Edit Entry Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? t(language, 'editEntryTitle') : t(language, 'newEntryTitle')}
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-[#DDE5DE] max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E5ECE6]">
              <h2 className="text-lg font-bold text-[#111827]">
                {editingId ? t(language, 'editEntryTitle') : t(language, 'newEntryTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close diary form"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-[#F2F7F2]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-sm font-medium text-[#991B1B]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <span className="block text-sm font-semibold text-[#1F2937] mb-1.5">
                  {t(language, 'entryTypeLabel')}
                </span>
                <div className="grid grid-cols-3 gap-2 p-1 bg-[#EBF1EC] rounded-xl">
                  {ENTRY_TYPES.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => {
                        setType(tp);
                        if (tp === 'Income') setCategory('Sale');
                      }}
                      className={`min-h-[42px] rounded-lg text-sm font-bold transition-colors ${
                        type === tp ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
                      }`}
                    >
                      {tp}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="diary-crop" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'cropLabel')}
                  </label>
                  <input
                    id="diary-crop"
                    list="crop-suggestions"
                    type="text"
                    value={crop}
                    onChange={(e) => setCrop(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] text-base"
                  />
                  <datalist id="crop-suggestions">
                    {PRIMARY_CROP_OPTIONS.map((c) => (
                      <option key={c.id} value={c.en} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="diary-category" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'categoryLabel')}
                  </label>
                  <select
                    id="diary-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as DiaryCategory)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] bg-white text-base"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="diary-amount" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'amountLabel')}
                  </label>
                  <input
                    id="diary-amount"
                    type="number"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="e.g. 2500"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] text-base font-mono-nums font-bold"
                  />
                </div>

                <div>
                  <label htmlFor="diary-date" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'dateLabel')}
                  </label>
                  <input
                    id="diary-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] text-base font-mono-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="diary-qty" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'quantityLabel')}
                  </label>
                  <input
                    id="diary-qty"
                    type="number"
                    step="any"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="0"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] text-base font-mono-nums"
                  />
                </div>

                <div>
                  <label htmlFor="diary-unit" className="block text-sm font-semibold text-[#1F2937] mb-1">
                    {t(language, 'unitLabel')}
                  </label>
                  <select
                    id="diary-unit"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-[#CBD5CD] bg-white text-base"
                  >
                    <option value="Kg">Kg</option>
                    <option value="Quintal">Quintal</option>
                    <option value="Bags">Bags</option>
                    <option value="Liters">Liters</option>
                    <option value="Acres">Acres</option>
                    <option value="Days">Days</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="diary-notes" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {t(language, 'notesLabel')}
                </label>
                <textarea
                  id="diary-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#CBD5CD] text-base"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[48px] px-5 rounded-xl border border-[#CBD5CD] font-semibold text-sm text-[#374151]"
                >
                  {t(language, 'cancelBtn')}
                </button>
                <button
                  type="submit"
                  className="flex-1 min-h-[48px] px-5 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
                >
                  {t(language, 'saveEntryBtn')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
