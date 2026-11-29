export type PasswordStrengthResult = {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'För svagt' | 'Svagt' | 'Medel' | 'Starkt' | 'Platinum';
  valid: boolean;
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasDigitOrSymbol: boolean;
  };
};

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const p = String(password || '');
  const checks = {
    minLength: p.length >= 10,
    hasUpper: /[A-ZÅÄÖ]/.test(p),
    hasLower: /[a-zåäö]/.test(p),
    hasDigitOrSymbol: /[0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(p),
  };
  let score = 0;
  if (p.length >= 8) score++;
  if (checks.minLength) score++;
  if (checks.hasUpper && checks.hasLower) score++;
  if (checks.hasDigitOrSymbol) score++;
  const clamped = Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrengthResult['label']> = {
    0: 'För svagt',
    1: 'Svagt',
    2: 'Medel',
    3: 'Starkt',
    4: 'Platinum',
  };
  const valid = p.length >= 8 && p.length <= 256 && checks.hasUpper && checks.hasLower && checks.hasDigitOrSymbol;
  return { score: clamped, label: labels[clamped], valid, checks };
}
