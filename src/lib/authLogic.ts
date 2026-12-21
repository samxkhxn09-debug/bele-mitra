import type { LockoutState } from '../types';

export const MAX_AUTH_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 60_000;

export function sanitizeIndianPhone(input: string): string {
  return input.replace(/\D/g, '').slice(0, 10);
}

export function isValidIndianPhone(phone: string): boolean {
  return /^[6-9]\d{9}$/.test(phone);
}

export function isValidFourDigitPin(pin: string): boolean {
  return /^\d{4}$/.test(pin);
}

export function isValidEmailAddress(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function getRemainingLockSeconds(state: LockoutState, nowMs = Date.now()): number {
  if (!state.lockedUntil || state.lockedUntil <= nowMs) return 0;
  return Math.ceil((state.lockedUntil - nowMs) / 1000);
}

export function isLockedOut(state: LockoutState, nowMs = Date.now()): boolean {
  return getRemainingLockSeconds(state, nowMs) > 0;
}

export function recordFailedAttempt(state: LockoutState, nowMs = Date.now()): LockoutState {
  const current = isLockedOut(state, nowMs)
    ? state
    : state.lockedUntil && state.lockedUntil <= nowMs
      ? { attempts: 0, lockedUntil: null }
      : state;

  const nextAttempts = current.attempts + 1;
  if (nextAttempts >= MAX_AUTH_ATTEMPTS) {
    return {
      attempts: nextAttempts,
      lockedUntil: nowMs + LOCKOUT_DURATION_MS,
    };
  }
  return {
    attempts: nextAttempts,
    lockedUntil: null,
  };
}

export function resetLockout(): LockoutState {
  return { attempts: 0, lockedUntil: null };
}

export function formatIndianPhoneDisplay(phone: string): string {
  const clean = sanitizeIndianPhone(phone);
  if (clean.length !== 10) return `+91 ${clean}`;
  return `+91 ${clean.slice(0, 5)} ${clean.slice(5)}`;
}
