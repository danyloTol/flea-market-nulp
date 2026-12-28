export const passwordHint = 'Пароль має містити щонайменше 8 символів і займати не більше 72 байтів UTF-8';

export function validNewPassword(value: unknown): value is string {
  return typeof value === 'string' && [...value.trim()].length >= 8 && Buffer.byteLength(value) <= 72;
}
