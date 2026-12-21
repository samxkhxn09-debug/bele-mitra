import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decryptBytesWithAesGcm,
  encryptBytesWithAesGcm,
  hashPin,
  hashSecurityAnswer,
  normalizeSecurityAnswer,
  verifyPin,
  verifySecurityAnswer,
} from './crypto';
import {
  getRemainingLockSeconds,
  isLockedOut,
  isValidFourDigitPin,
  isValidIndianPhone,
  recordFailedAttempt,
  resetLockout,
} from './authLogic';
import {
  calculateCropProfit,
  calculateFertilizerNpk,
  calculateLoanEmi,
  calculateSeedRate,
} from './calculators';
import { buildWeatherAdvisories, evaluateAlerts } from './advisories';
import { computeDiarySummary, validateDiaryInput } from './diaryMath';
import { buildFallbackWeather, CACHED_MARKET_PRICES, DEFAULT_LOCATION, GOVERNMENT_SCHEMES } from '../data/seedData';
import { TRANSLATIONS } from '../i18n/translations';

test('SHA-256 salted PIN hashing verifies exact match and rejects wrong PIN', async () => {
  const { hash, salt } = await hashPin('4829');
  assert.notEqual(hash, '4829');
  assert.equal(await verifyPin('4829', salt, hash), true);
  assert.equal(await verifyPin('4820', salt, hash), false);
});

test('Security answer normalization trims spaces and ignores case before hashing', async () => {
  assert.equal(normalizeSecurityAnswer('   Mandya   Town  '), 'mandya town');
  const { hash, salt } = await hashSecurityAnswer('  Mandya  ');
  assert.equal(await verifySecurityAnswer('mandya', salt, hash), true);
  assert.equal(await verifySecurityAnswer('MANDYA   ', salt, hash), true);
  assert.equal(await verifySecurityAnswer('mysuru', salt, hash), false);
});

test('AES-GCM document encryption round-trips bytes and fails with wrong passphrase', async () => {
  const sample = new TextEncoder().encode('RTC Pahani Record #142/2A');
  const encrypted = await encryptBytesWithAesGcm(sample, 'wallet-pin-7788');
  const decrypted = await decryptBytesWithAesGcm(
    encrypted.cipherBase64,
    encrypted.ivBase64,
    encrypted.saltBase64,
    'wallet-pin-7788',
  );
  assert.equal(new TextDecoder().decode(decrypted), 'RTC Pahani Record #142/2A');

  await assert.rejects(
    decryptBytesWithAesGcm(encrypted.cipherBase64, encrypted.ivBase64, encrypted.saltBase64, 'wrong-pin'),
  );
});

test('Auth validation and 5-attempt 60-second lockout state machine', () => {
  assert.equal(isValidIndianPhone('9845012345'), true);
  assert.equal(isValidIndianPhone('1234567890'), false);
  assert.equal(isValidIndianPhone('98450'), false);
  assert.equal(isValidFourDigitPin('1234'), true);
  assert.equal(isValidFourDigitPin('12a4'), false);

  const now = 1_000_000;
  let state = resetLockout();
  for (let i = 0; i < 4; i += 1) {
    state = recordFailedAttempt(state, now);
    assert.equal(isLockedOut(state, now), false);
  }
  state = recordFailedAttempt(state, now);
  assert.equal(isLockedOut(state, now), true);
  assert.equal(getRemainingLockSeconds(state, now), 60);
  assert.equal(getRemainingLockSeconds(state, now + 61_000), 0);
});

test('Farm calculators compute accurate results and reject invalid inputs', () => {
  const seedOk = calculateSeedRate({ cropId: 'paddy', acres: 2, guntas: 20 });
  assert.equal(seedOk.ok, true);
  if (seedOk.ok) {
    assert.equal(seedOk.data.totalAcres, 2.5);
    assert.equal(seedOk.data.totalSeedKg, 62.5);
  }
  assert.equal(calculateSeedRate({ cropId: 'paddy', acres: 0, guntas: 0 }).ok, false);
  assert.equal(calculateSeedRate({ cropId: 'paddy', acres: 1, guntas: 45 }).ok, false);

  const npkOk = calculateFertilizerNpk({ acres: 2, targetN: 40, targetP: 20, targetK: 20 });
  assert.equal(npkOk.ok, true);
  if (npkOk.ok) {
    assert.ok(npkOk.data.dapKg > 80);
    assert.ok(npkOk.data.ureaKg > 130);
    assert.ok(npkOk.data.mopKg > 60);
  }
  assert.equal(calculateFertilizerNpk({ acres: '', targetN: 40, targetP: 20, targetK: 20 }).ok, false);

  const profitOk = calculateCropProfit({
    totalCost: 25000,
    expectedYieldQuintals: 20,
    sellingPricePerQuintal: 2500,
  });
  assert.equal(profitOk.ok, true);
  if (profitOk.ok) {
    assert.equal(profitOk.data.grossRevenue, 50000);
    assert.equal(profitOk.data.netProfit, 25000);
    assert.equal(profitOk.data.breakEvenPricePerQuintal, 1250);
  }
  assert.equal(
    calculateCropProfit({ totalCost: 25000, expectedYieldQuintals: 0, sellingPricePerQuintal: 2500 }).ok,
    false,
  );

  const emiOk = calculateLoanEmi({ principal: 100000, annualInterestRate: 7, tenureMonths: 12 });
  assert.equal(emiOk.ok, true);
  if (emiOk.ok) {
    assert.ok(emiOk.data.monthlyEmi > 8600 && emiOk.data.monthlyEmi < 8700);
    assert.ok(emiOk.data.totalInterest > 3800);
  }
  assert.equal(calculateLoanEmi({ principal: -100, annualInterestRate: 7, tenureMonths: 12 }).ok, false);
});

test('Weather advisories & 3-channel notification evaluator trigger accurately', () => {
  const weather = buildFallbackWeather(DEFAULT_LOCATION);
  weather.windSpeed = 20;
  weather.temperature = 38;
  weather.daily[0].rainProbability = 75;

  const advisories = buildWeatherAdvisories(weather);
  const ids = advisories.map((a) => a.id);
  assert.ok(ids.includes('wind-spray'));
  assert.ok(ids.includes('rain-irrigation'));
  assert.ok(ids.includes('heat-alert'));

  const notifications = evaluateAlerts({
    ownerKey: '9845012345',
    settings: { marketAlerts: true, schemeAlerts: true, weatherAlerts: true, permissionGranted: false },
    marketPrices: CACHED_MARKET_PRICES,
    priceAlerts: [
      {
        id: 'pa-1',
        ownerKey: '9845012345',
        commodity: 'Paddy',
        marketName: 'Mandya APMC Market',
        targetPrice: 2400,
        createdAt: '2026-12-18T00:00:00.000Z',
      },
    ],
    schemes: GOVERNMENT_SCHEMES,
    bookmarkedSchemeIds: ['pmfby'],
    weather,
  });

  assert.ok(notifications.some((n) => n.channel === 'market_alerts'));
  assert.ok(notifications.some((n) => n.channel === 'scheme_alerts'));
  assert.ok(notifications.some((n) => n.channel === 'weather_alerts'));
});

test('Diary validation rejects zero/negative amounts and computes net profit accurately', () => {
  assert.equal(
    validateDiaryInput({
      type: 'Expense',
      crop: 'Paddy',
      category: 'Seeds',
      amount: 0,
      quantity: 10,
      unit: 'Kg',
      date: '2026-12-20',
    }).ok,
    false,
  );
  assert.equal(
    validateDiaryInput({
      type: 'Expense',
      crop: 'Paddy',
      category: 'Seeds',
      amount: -500,
      quantity: 10,
      unit: 'Kg',
      date: '2026-12-20',
    }).ok,
    false,
  );

  const summary = computeDiarySummary([
    {
      id: '1',
      ownerKey: '9845012345',
      type: 'Income',
      crop: 'Ragi',
      category: 'Sale',
      amount: 15000,
      quantity: 4,
      unit: 'Quintal',
      date: '2026-12-19',
      notes: '',
      syncStatus: 'synced',
      updatedAt: '2026-12-19T10:00:00.000Z',
    },
    {
      id: '2',
      ownerKey: '9845012345',
      type: 'Expense',
      crop: 'Ragi',
      category: 'Fertilizer',
      amount: 4500,
      quantity: 3,
      unit: 'Bags',
      date: '2026-12-15',
      notes: '',
      syncStatus: 'synced',
      updatedAt: '2026-12-15T10:00:00.000Z',
    },
  ]);

  assert.equal(summary.totalIncome, 15000);
  assert.equal(summary.totalExpense, 4500);
  assert.equal(summary.netProfitLoss, 10500);
});

test('Terminology rule: zero occurrences of forbidden word "Mandi" in UI strings', () => {
  const allStrings = [
    ...Object.values(TRANSLATIONS.en),
    ...Object.values(TRANSLATIONS.kn),
    ...CACHED_MARKET_PRICES.map((m) => `${m.marketName} ${m.source}`),
  ];
  for (const str of allStrings) {
    assert.equal(/\bmandi\b/i.test(str), false, `Forbidden term found in: ${str}`);
  }
});
