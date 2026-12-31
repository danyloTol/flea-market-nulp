export function ask(title: string, action: string, reason = false): Promise<string | undefined> {
  return new Promise(resolve => {
    const dialog = document.createElement('dialog')
    dialog.className = 'm-auto w-md max-w-[92vw] rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-black/50 dark:bg-slate-900 dark:text-slate-100'
    const form = document.createElement('form')
    form.method = 'dialog'
    const heading = document.createElement('h2')
    heading.className = 'mb-5 text-lg font-semibold wrap-anywhere'
    heading.textContent = title
    dialog.setAttribute('aria-label', title)
    form.append(heading)
    const input = document.createElement('textarea')
    if (reason) {
      input.maxLength = 500
      input.required = true
      input.placeholder = 'Причина блокування (до 500 символів)'
      input.setAttribute('aria-label', 'Причина блокування')
      input.className = 'mb-4 w-full rounded-xl border p-3'
      input.oninput = () => input.setCustomValidity(input.value.trim() ? '' : 'Вкажіть причину')
      form.append(input)
    }
    const buttons = document.createElement('div')
    buttons.className = 'flex flex-wrap justify-end gap-3'
    const cancel = document.createElement('button')
    cancel.type = 'button'
    cancel.className = 'rounded-xl border px-4 py-2'
    cancel.textContent = 'Скасувати'
    cancel.onclick = () => dialog.close()
    const submit = document.createElement('button')
    submit.className = 'rounded-xl bg-red-700 px-4 py-2 text-white'
    submit.value = 'ok'
    submit.textContent = action
    buttons.append(cancel, submit)
    form.append(buttons)
    dialog.append(form)
    dialog.onclose = () => {
      dialog.remove()
      resolve(dialog.returnValue === 'ok' ? input.value.trim() || 'ok' : undefined)
    }
    document.body.append(dialog)
    dialog.showModal()
  })
}

export function notify(message: string) {
  document.getElementById('action-notice')?.remove()
  const notice = document.createElement('div')
  notice.id = 'action-notice'
  notice.setAttribute('role', 'status')
  notice.className = 'fixed bottom-6 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 rounded-xl bg-emerald-800 px-5 py-3 text-white shadow-lg'
  document.body.append(notice)
  notice.textContent = message
  window.setTimeout(() => notice.remove(), 3000)
}
