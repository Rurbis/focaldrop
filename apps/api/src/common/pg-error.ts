export const PG_FOREIGN_KEY_VIOLATION = '23503';

export function hasPgErrorCode(error: unknown, code: string): boolean {
  if (!error || typeof error !== 'object') return false;
  if ('code' in error && error.code === code) return true;
  if ('cause' in error) return hasPgErrorCode(error.cause, code);
  return false;
}
