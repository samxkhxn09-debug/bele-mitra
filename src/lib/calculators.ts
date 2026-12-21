export interface CropSeedSpec {
  id: string;
  nameEn: string;
  nameKn: string;
  kgPerAcre: number;
  spacingNoteEn: string;
  spacingNoteKn: string;
}

export const CROP_SEED_SPECS: CropSeedSpec[] = [
  {
    id: 'paddy',
    nameEn: 'Paddy (Transplanted)',
    nameKn: 'ಭತ್ತ (ನಾಟಿ)',
    kgPerAcre: 25,
    spacingNoteEn: '20 × 10 cm nursery transplant spacing',
    spacingNoteKn: '20 × 10 ಸೆಂ.ಮೀ ಸಸಿ ನಾಟಿ ಅಂತರ',
  },
  {
    id: 'ragi',
    nameEn: 'Ragi (Finger Millet)',
    nameKn: 'ರಾಗಿ',
    kgPerAcre: 4,
    spacingNoteEn: '22.5 × 10 cm drill sowing',
    spacingNoteKn: '22.5 × 10 ಸೆಂ.ಮೀ ಸಾಲು ಬಿತ್ತನೆ',
  },
  {
    id: 'maize',
    nameEn: 'Maize (Hybrid)',
    nameKn: 'ಮೆಕ್ಕೆಜೋಳ (ಹೈಬ್ರಿಡ್)',
    kgPerAcre: 8,
    spacingNoteEn: '60 × 20 cm ridge & furrow',
    spacingNoteKn: '60 × 20 ಸೆಂ.ಮೀ ಬದು ಮತ್ತು ಸಾಲು',
  },
  {
    id: 'tur',
    nameEn: 'Tur / Red Gram',
    nameKn: 'ತೊಗರಿ',
    kgPerAcre: 6,
    spacingNoteEn: '90 × 30 cm line sowing',
    spacingNoteKn: '90 × 30 ಸೆಂ.ಮೀ ಸಾಲು ಬಿತ್ತನೆ',
  },
  {
    id: 'groundnut',
    nameEn: 'Groundnut (Kernel)',
    nameKn: 'ಶೇಂಗಾ (ಬೀಜ)',
    kgPerAcre: 45,
    spacingNoteEn: '30 × 10 cm shelling kernel rate',
    spacingNoteKn: '30 × 10 ಸೆಂ.ಮೀ ಬೀಜದ ಅಂತರ',
  },
  {
    id: 'cotton',
    nameEn: 'Cotton (Hybrid)',
    nameKn: 'ಹತ್ತಿ (ಹೈಬ್ರಿಡ್)',
    kgPerAcre: 1.0,
    spacingNoteEn: '90 × 60 cm dibbling',
    spacingNoteKn: '90 × 60 ಸೆಂ.ಮೀ ಊರುವ ಅಂತರ',
  },
  {
    id: 'wheat',
    nameEn: 'Wheat',
    nameKn: 'ಗೋಧಿ',
    kgPerAcre: 40,
    spacingNoteEn: '22.5 cm line spacing',
    spacingNoteKn: '22.5 ಸೆಂ.ಮೀ ಸಾಲು ಅಂತರ',
  },
  {
    id: 'onion',
    nameEn: 'Onion',
    nameKn: 'ಈರುಳ್ಳಿ',
    kgPerAcre: 3.5,
    spacingNoteEn: '15 × 10 cm raised bed transplant',
    spacingNoteKn: '15 × 10 ಸೆಂ.ಮೀ ಮಡಿ ನಾಟಿ',
  },
];

export type CalcResult<T> = { ok: true; data: T } | { ok: false; errorKey: string };

/**
 * 1. Seed Rate Calculator (1 Acre = 40 Guntas in Karnataka & South/West India)
 */
export function calculateSeedRate(params: {
  cropId: string;
  acres: string | number;
  guntas: string | number;
}): CalcResult<{
  totalAcres: number;
  totalSeedKg: number;
  recommendedWithBufferKg: number;
  spec: CropSeedSpec;
}> {
  const spec = CROP_SEED_SPECS.find((c) => c.id === params.cropId);
  if (!spec) return { ok: false, errorKey: 'calc_err_crop' };

  const acresNum = Number(params.acres === '' ? 0 : params.acres);
  const guntasNum = Number(params.guntas === '' ? 0 : params.guntas);

  if (!Number.isFinite(acresNum) || !Number.isFinite(guntasNum)) {
    return { ok: false, errorKey: 'calc_err_number' };
  }
  if (acresNum < 0 || guntasNum < 0) {
    return { ok: false, errorKey: 'calc_err_negative' };
  }
  if (guntasNum >= 40) {
    return { ok: false, errorKey: 'calc_err_guntas' };
  }

  const totalAcres = acresNum + guntasNum / 40;
  if (totalAcres <= 0) {
    return { ok: false, errorKey: 'calc_err_positive_area' };
  }

  const totalSeedKg = round2(totalAcres * spec.kgPerAcre);
  const recommendedWithBufferKg = round2(totalSeedKg * 1.05);

  return {
    ok: true,
    data: {
      totalAcres: round2(totalAcres),
      totalSeedKg,
      recommendedWithBufferKg,
      spec,
    },
  };
}

/**
 * 2. Fertilizer NPK Ratio Calculator
 * Standard nutrient contents:
 * - DAP (18-46-0): 18% N, 46% P2O5 (50 kg bag)
 * - Urea (46-0-0): 46% N (45 kg bag in India, standard bag weight 45 kg or 50 kg; we show exact kg & 50 kg/45 kg bags)
 * - MOP (0-0-60): 60% K2O (50 kg bag)
 */
export function calculateFertilizerNpk(params: {
  acres: string | number;
  targetN: string | number;
  targetP: string | number;
  targetK: string | number;
}): CalcResult<{
  totalN: number;
  totalP: number;
  totalK: number;
  dapKg: number;
  dapBags50Kg: number;
  ureaKg: number;
  ureaBags45Kg: number;
  mopKg: number;
  mopBags50Kg: number;
}> {
  if (
    String(params.acres).trim() === '' ||
    String(params.targetN).trim() === '' ||
    String(params.targetP).trim() === '' ||
    String(params.targetK).trim() === ''
  ) {
    return { ok: false, errorKey: 'calc_err_blank' };
  }

  const acres = Number(params.acres);
  const nPerAcre = Number(params.targetN);
  const pPerAcre = Number(params.targetP);
  const kPerAcre = Number(params.targetK);

  if (![acres, nPerAcre, pPerAcre, kPerAcre].every(Number.isFinite)) {
    return { ok: false, errorKey: 'calc_err_number' };
  }
  if (acres <= 0) {
    return { ok: false, errorKey: 'calc_err_positive_area' };
  }
  if (nPerAcre < 0 || pPerAcre < 0 || kPerAcre < 0) {
    return { ok: false, errorKey: 'calc_err_negative' };
  }
  if (nPerAcre === 0 && pPerAcre === 0 && kPerAcre === 0) {
    return { ok: false, errorKey: 'calc_err_zero_npk' };
  }

  const totalN = round2(nPerAcre * acres);
  const totalP = round2(pPerAcre * acres);
  const totalK = round2(kPerAcre * acres);

  // Supply P via DAP (46% P2O5)
  const dapKg = round2(totalP / 0.46);
  const nitrogenFromDap = dapKg * 0.18;
  const remainingN = Math.max(0, totalN - nitrogenFromDap);
  // Supply remaining N via Urea (46% N)
  const ureaKg = round2(remainingN / 0.46);
  // Supply K via MOP (60% K2O)
  const mopKg = round2(totalK / 0.6);

  return {
    ok: true,
    data: {
      totalN,
      totalP,
      totalK,
      dapKg,
      dapBags50Kg: round2(dapKg / 50),
      ureaKg,
      ureaBags45Kg: round2(ureaKg / 45),
      mopKg,
      mopBags50Kg: round2(mopKg / 50),
    },
  };
}

/**
 * 3. Crop Profit & Break-Even Calculator
 */
export function calculateCropProfit(params: {
  totalCost: string | number;
  expectedYieldQuintals: string | number;
  sellingPricePerQuintal: string | number;
}): CalcResult<{
  grossRevenue: number;
  netProfit: number;
  breakEvenPricePerQuintal: number;
  roiPercent: number;
}> {
  if (
    String(params.totalCost).trim() === '' ||
    String(params.expectedYieldQuintals).trim() === '' ||
    String(params.sellingPricePerQuintal).trim() === ''
  ) {
    return { ok: false, errorKey: 'calc_err_blank' };
  }

  const cost = Number(params.totalCost);
  const yieldQ = Number(params.expectedYieldQuintals);
  const pricePerQ = Number(params.sellingPricePerQuintal);

  if (![cost, yieldQ, pricePerQ].every(Number.isFinite)) {
    return { ok: false, errorKey: 'calc_err_number' };
  }
  if (cost <= 0 || yieldQ <= 0 || pricePerQ <= 0) {
    return { ok: false, errorKey: 'calc_err_positive_all' };
  }

  const grossRevenue = round2(yieldQ * pricePerQ);
  const netProfit = round2(grossRevenue - cost);
  const breakEvenPricePerQuintal = round2(cost / yieldQ);
  const roiPercent = round2((netProfit / cost) * 100);

  return {
    ok: true,
    data: {
      grossRevenue,
      netProfit,
      breakEvenPricePerQuintal,
      roiPercent,
    },
  };
}

/**
 * 4. Agricultural Loan / EMI Calculator
 */
export function calculateLoanEmi(params: {
  principal: string | number;
  annualInterestRate: string | number;
  tenureMonths: string | number;
}): CalcResult<{
  monthlyEmi: number;
  totalPayment: number;
  totalInterest: number;
}> {
  if (
    String(params.principal).trim() === '' ||
    String(params.annualInterestRate).trim() === '' ||
    String(params.tenureMonths).trim() === ''
  ) {
    return { ok: false, errorKey: 'calc_err_blank' };
  }

  const principal = Number(params.principal);
  const annualRate = Number(params.annualInterestRate);
  const months = Number(params.tenureMonths);

  if (![principal, annualRate, months].every(Number.isFinite)) {
    return { ok: false, errorKey: 'calc_err_number' };
  }
  if (principal <= 0 || months <= 0) {
    return { ok: false, errorKey: 'calc_err_positive_loan' };
  }
  if (annualRate < 0 || annualRate > 60) {
    return { ok: false, errorKey: 'calc_err_interest_range' };
  }
  if (!Number.isInteger(months)) {
    return { ok: false, errorKey: 'calc_err_whole_months' };
  }

  let monthlyEmi: number;
  if (annualRate === 0) {
    monthlyEmi = principal / months;
  } else {
    const r = annualRate / 12 / 100;
    const factor = Math.pow(1 + r, months);
    monthlyEmi = (principal * r * factor) / (factor - 1);
  }

  const totalPayment = monthlyEmi * months;
  const totalInterest = totalPayment - principal;

  return {
    ok: true,
    data: {
      monthlyEmi: round2(monthlyEmi),
      totalPayment: round2(totalPayment),
      totalInterest: round2(totalInterest),
    },
  };
}

export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
