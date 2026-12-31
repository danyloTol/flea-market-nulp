export function newPasswordError(value: string) {
  if ([...value.trim()].length < 8) return 'Пароль має містити щонайменше 8 символів'
  if (new TextEncoder().encode(value).length > 72) return 'Пароль перевищує 72 байти UTF-8. Скоротіть його.'
  return ''
}
