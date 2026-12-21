import React, { useState } from 'react';
import { AlertCircle, Calculator } from 'lucide-react';
import type { Language } from '../types';
import { t } from '../i18n/translations';
import {
  calculateCropProfit,
  calculateFertilizerNpk,
  calculateLoanEmi,
  calculateSeedRate,
  CROP_SEED_SPECS,
  formatINR,
} from '../lib/calculators';

interface CalculatorsViewProps {
  language: Language;
}

type CalcMode = 'seed' | 'npk' | 'profit' | 'loan';

export const CalculatorsView: React.FC<CalculatorsViewProps> = ({ language }) => {
  const [mode, setMode] = useState<CalcMode>('seed');

  // Seed Rate state
  const [seedCrop, setSeedCrop] = useState('paddy');
  const [seedAcres, setSeedAcres] = useState('2');
  const [seedGuntas, setSeedGuntas] = useState('20');
  const [seedResult, setSeedResult] = useState<ReturnType<typeof calculateSeedRate> | null>(() =>
    calculateSeedRate({ cropId: 'paddy', acres: 2, guntas: 20 }),
  );

  // NPK state
  const [npkAcres, setNpkAcres] = useState('2');
  const [npkN, setNpkN] = useState('40');
  const [npkP, setNpkP] = useState('20');
  const [npkK, setNpkK] = useState('20');
  const [npkResult, setNpkResult] = useState<ReturnType<typeof calculateFertilizerNpk> | null>(() =>
    calculateFertilizerNpk({ acres: 2, targetN: 40, targetP: 20, targetK: 20 }),
  );

  // Profit state
  const [profitCost, setProfitCost] = useState('28000');
  const [profitYield, setProfitYield] = useState('22');
  const [profitPrice, setProfitPrice] = useState('2510');
  const [profitResult, setProfitResult] = useState<ReturnType<typeof calculateCropProfit> | null>(() =>
    calculateCropProfit({ totalCost: 28000, expectedYieldQuintals: 22, sellingPricePerQuintal: 2510 }),
  );

  // Loan EMI state
  const [loanPrincipal, setLoanPrincipal] = useState('100000');
  const [loanRate, setLoanRate] = useState('4');
  const [loanMonths, setLoanMonths] = useState('12');
  const [loanResult, setLoanResult] = useState<ReturnType<typeof calculateLoanEmi> | null>(() =>
    calculateLoanEmi({ principal: 100000, annualInterestRate: 4, tenureMonths: 12 }),
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-2.5">
        <Calculator className="w-6 h-6 text-[#1B5E20]" />
        <h2 className="text-xl font-extrabold text-[#111827]">{t(language, 'calculatorsTitle')}</h2>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1 bg-[#EBF1EC] rounded-2xl">
        {(
          [
            { id: 'seed', key: 'calcSeed' },
            { id: 'npk', key: 'calcNpk' },
            { id: 'profit', key: 'calcProfit' },
            { id: 'loan', key: 'calcLoan' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setMode(item.id)}
            className={`min-h-[44px] px-3 py-2 rounded-xl text-sm font-bold whitespace-nowrap transition-colors ${
              mode === item.id ? 'bg-white text-[#1B5E20] shadow-xs' : 'text-[#4B5563]'
            }`}
          >
            {t(language, item.key)}
          </button>
        ))}
      </div>

      {/* 1. Seed Rate Calculator */}
      {mode === 'seed' && (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5 sm:p-6 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setSeedResult(calculateSeedRate({ cropId: seedCrop, acres: seedAcres, guntas: seedGuntas }));
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="calc-seed-crop" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {t(language, 'cropLabel')}
                </label>
                <select
                  id="calc-seed-crop"
                  value={seedCrop}
                  onChange={(e) => setSeedCrop(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] bg-white text-base"
                >
                  {CROP_SEED_SPECS.map((c) => (
                    <option key={c.id} value={c.id}>
                      {language === 'kn' ? c.nameKn : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="calc-seed-acres" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಎಕರೆ (Acres)' : 'Acres'}
                </label>
                <input
                  id="calc-seed-acres"
                  type="number"
                  step="any"
                  value={seedAcres}
                  onChange={(e) => setSeedAcres(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] text-base font-mono-nums"
                />
              </div>
              <div>
                <label htmlFor="calc-seed-guntas" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಗುಂಟೆ (0–39)' : 'Guntas (0–39)'}
                </label>
                <input
                  id="calc-seed-guntas"
                  type="number"
                  step="any"
                  value={seedGuntas}
                  onChange={(e) => setSeedGuntas(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] text-base font-mono-nums"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
            >
              {t(language, 'calculateBtn')}
            </button>
          </form>

          {seedResult && !seedResult.ok && (
            <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm font-medium text-[#991B1B] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t(language, seedResult.errorKey)}</span>
            </div>
          )}

          {seedResult && seedResult.ok && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EEF3EF]">
              <div className="bg-[#F2F7F2] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">
                  {language === 'kn' ? 'ಒಟ್ಟು ವಿಸ್ತೀರ್ಣ' : 'Total Land Area'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {seedResult.data.totalAcres} {language === 'kn' ? 'ಎಕರೆ' : 'Acres'}
                </div>
              </div>
              <div className="bg-[#ECFDF3] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#166534]">
                  {language === 'kn' ? 'ಅಗತ್ಯವಿರುವ ಬೀಜ' : 'Required Seed'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#1B5E20] mt-1">
                  {seedResult.data.totalSeedKg} kg
                </div>
              </div>
              <div className="bg-[#F8FAF8] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">
                  {language === 'kn' ? '+5% ಮೀಸಲು ಸಹಿತ' : 'With +5% Germination Buffer'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {seedResult.data.recommendedWithBufferKg} kg
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. Fertilizer NPK Calculator */}
      {mode === 'npk' && (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5 sm:p-6 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setNpkResult(
                calculateFertilizerNpk({
                  acres: npkAcres,
                  targetN: npkN,
                  targetP: npkP,
                  targetK: npkK,
                }),
              );
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="npk-acres" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಎಕರೆ' : 'Acres'}
                </label>
                <input
                  id="npk-acres"
                  type="number"
                  step="any"
                  value={npkAcres}
                  onChange={(e) => setNpkAcres(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="npk-n" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  N (kg/acre)
                </label>
                <input
                  id="npk-n"
                  type="number"
                  step="any"
                  value={npkN}
                  onChange={(e) => setNpkN(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="npk-p" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  P (kg/acre)
                </label>
                <input
                  id="npk-p"
                  type="number"
                  step="any"
                  value={npkP}
                  onChange={(e) => setNpkP(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="npk-k" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  K (kg/acre)
                </label>
                <input
                  id="npk-k"
                  type="number"
                  step="any"
                  value={npkK}
                  onChange={(e) => setNpkK(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
            >
              {t(language, 'calculateBtn')}
            </button>
          </form>

          {npkResult && !npkResult.ok && (
            <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm font-medium text-[#991B1B] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t(language, npkResult.errorKey)}</span>
            </div>
          )}

          {npkResult && npkResult.ok && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EEF3EF]">
              <div className="bg-[#ECFDF3] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#166534]">Urea (46% N)</div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#1B5E20] mt-1">
                  {npkResult.data.ureaKg} kg
                </div>
                <div className="text-xs text-[#4B5563] mt-0.5 font-mono-nums">
                  ≈ {npkResult.data.ureaBags45Kg} {language === 'kn' ? 'ಚೀಲ (45 kg)' : 'bags (45 kg)'}
                </div>
              </div>
              <div className="bg-[#F2F7F2] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">DAP (18-46-0)</div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {npkResult.data.dapKg} kg
                </div>
                <div className="text-xs text-[#4B5563] mt-0.5 font-mono-nums">
                  ≈ {npkResult.data.dapBags50Kg} {language === 'kn' ? 'ಚೀಲ (50 kg)' : 'bags (50 kg)'}
                </div>
              </div>
              <div className="bg-[#F8FAF8] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">MOP (60% K)</div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {npkResult.data.mopKg} kg
                </div>
                <div className="text-xs text-[#4B5563] mt-0.5 font-mono-nums">
                  ≈ {npkResult.data.mopBags50Kg} {language === 'kn' ? 'ಚೀಲ (50 kg)' : 'bags (50 kg)'}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Crop Profit & Break-Even Calculator */}
      {mode === 'profit' && (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5 sm:p-6 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setProfitResult(
                calculateCropProfit({
                  totalCost: profitCost,
                  expectedYieldQuintals: profitYield,
                  sellingPricePerQuintal: profitPrice,
                }),
              );
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="profit-cost" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಒಟ್ಟು ಕೃಷಿ ವೆಚ್ಚ (₹)' : 'Total Cultivation Cost (₹)'}
                </label>
                <input
                  id="profit-cost"
                  type="number"
                  step="any"
                  value={profitCost}
                  onChange={(e) => setProfitCost(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="profit-yield" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ನಿರೀಕ್ಷಿತ ಇಳುವರಿ (ಕ್ವಿಂಟಾಲ್)' : 'Expected Yield (Quintals)'}
                </label>
                <input
                  id="profit-yield"
                  type="number"
                  step="any"
                  value={profitYield}
                  onChange={(e) => setProfitYield(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="profit-price" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಮಾರಾಟ ದರ (₹ / ಕ್ವಿಂಟಾಲ್)' : 'Selling Price (₹ / Quintal)'}
                </label>
                <input
                  id="profit-price"
                  type="number"
                  step="any"
                  value={profitPrice}
                  onChange={(e) => setProfitPrice(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
            >
              {t(language, 'calculateBtn')}
            </button>
          </form>

          {profitResult && !profitResult.ok && (
            <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm font-medium text-[#991B1B] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t(language, profitResult.errorKey)}</span>
            </div>
          )}

          {profitResult && profitResult.ok && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EEF3EF]">
              <div className="bg-[#F8FAF8] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">
                  {language === 'kn' ? 'ಒಟ್ಟು ಆದಾಯ' : 'Gross Revenue'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {formatINR(profitResult.data.grossRevenue)}
                </div>
              </div>
              <div
                className={`rounded-xl p-4 ${
                  profitResult.data.netProfit >= 0 ? 'bg-[#ECFDF3]' : 'bg-[#FEF2F2]'
                }`}
              >
                <div className="text-xs font-semibold text-[#374151]">
                  {profitResult.data.netProfit >= 0 ? t(language, 'netProfit') : t(language, 'netLoss')}
                </div>
                <div
                  className={`text-2xl font-extrabold font-mono-nums mt-1 ${
                    profitResult.data.netProfit >= 0 ? 'text-[#1B5E20]' : 'text-[#991B1B]'
                  }`}
                >
                  {formatINR(profitResult.data.netProfit)}
                </div>
              </div>
              <div className="bg-[#FEF3C7] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#92400E]">
                  {language === 'kn' ? 'ಸಮತೋಲನ ದರ (Break-Even)' : 'Break-Even Price'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#78350F] mt-1">
                  {formatINR(profitResult.data.breakEvenPricePerQuintal)}
                  <span className="text-xs font-sans ml-1">/ Qtl</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Agricultural Loan / EMI Calculator */}
      {mode === 'loan' && (
        <div className="bg-white border border-[#DDE5DE] rounded-2xl p-5 sm:p-6 space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setLoanResult(
                calculateLoanEmi({
                  principal: loanPrincipal,
                  annualInterestRate: loanRate,
                  tenureMonths: loanMonths,
                }),
              );
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="loan-principal" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಸಾಲದ ಮೊತ್ತ (₹)' : 'Loan Principal (₹)'}
                </label>
                <input
                  id="loan-principal"
                  type="number"
                  step="any"
                  value={loanPrincipal}
                  onChange={(e) => setLoanPrincipal(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="loan-rate" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ವಾರ್ಷಿಕ ಬಡ್ಡಿ (%)' : 'Annual Interest (%)'}
                </label>
                <input
                  id="loan-rate"
                  type="number"
                  step="any"
                  value={loanRate}
                  onChange={(e) => setLoanRate(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
              <div>
                <label htmlFor="loan-months" className="block text-sm font-semibold text-[#1F2937] mb-1">
                  {language === 'kn' ? 'ಅವಧಿ (ತಿಂಗಳುಗಳು)' : 'Tenure (Months)'}
                </label>
                <input
                  id="loan-months"
                  type="number"
                  step="1"
                  value={loanMonths}
                  onChange={(e) => setLoanMonths(e.target.value)}
                  className="w-full min-h-[48px] px-3.5 rounded-xl border border-[#CBD5CD] font-mono-nums text-base"
                />
              </div>
            </div>

            <button
              type="submit"
              className="min-h-[48px] px-6 rounded-xl bg-[#1B5E20] hover:bg-[#144818] text-white font-bold text-base"
            >
              {t(language, 'calculateBtn')}
            </button>
          </form>

          {loanResult && !loanResult.ok && (
            <div role="alert" className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 text-sm font-medium text-[#991B1B] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t(language, loanResult.errorKey)}</span>
            </div>
          )}

          {loanResult && loanResult.ok && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#EEF3EF]">
              <div className="bg-[#ECFDF3] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#166534]">
                  {language === 'kn' ? 'ತಿಂಗಳ EMI' : 'Monthly EMI'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#1B5E20] mt-1">
                  {formatINR(loanResult.data.monthlyEmi)}
                </div>
              </div>
              <div className="bg-[#F8FAF8] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">
                  {language === 'kn' ? 'ಒಟ್ಟು ಬಡ್ಡಿ' : 'Total Interest'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {formatINR(loanResult.data.totalInterest)}
                </div>
              </div>
              <div className="bg-[#F2F7F2] rounded-xl p-4">
                <div className="text-xs font-semibold text-[#526058]">
                  {language === 'kn' ? 'ಒಟ್ಟು ಮರುಪಾವತಿ' : 'Total Payable'}
                </div>
                <div className="text-2xl font-extrabold font-mono-nums text-[#111827] mt-1">
                  {formatINR(loanResult.data.totalPayment)}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
