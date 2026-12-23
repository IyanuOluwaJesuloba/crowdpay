export const PASSWORD_POLICY_ERROR_KEYS = {
  minLength: 'resetPassword.errors.minLength',
  lowercase: 'resetPassword.errors.lowercase',
  uppercase: 'resetPassword.errors.uppercase',
  number: 'resetPassword.errors.number',
};

export function validatePasswordPolicy(value) {
  if (typeof value !== 'string' || value.length < 8) return 'minLength';
  if (!/[a-z]/.test(value)) return 'lowercase';
  if (!/[A-Z]/.test(value)) return 'uppercase';
  if (!/[0-9]/.test(value)) return 'number';
  return null;
}

