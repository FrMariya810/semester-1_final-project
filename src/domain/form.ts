import { validQuantity } from './availability.ts'
import { validComment, validEmail, validName } from './validation.ts'

export function quantityFromForm(value: FormDataEntryValue | null): number | null {
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return null
  const quantity = Number(value.trim())
  return validQuantity(quantity) ? quantity : null
}

export function validateForm(data: FormData, itemId: string | null) {
  const name = data.get('name')
  const email = data.get('email')
  const quantity = quantityFromForm(data.get('quantity'))
  const comment = data.get('comment')
  const errors = {
    name: validName(name) ? '' : 'Введите имя длиной от 2 до 60 символов.',
    email: validEmail(email) ? '' : 'Введите email в формате name@example.test.',
    quantity: quantity !== null ? '' : 'Введите целое число от 1 до 5.',
    comment: validComment(comment) ? '' : 'Введите не более 200 символов.',
  }
  const input =
    itemId && validName(name) && validEmail(email) && quantity !== null && validComment(comment)
      ? { itemId, name: name.trim(), email: email.trim(), quantity, comment }
      : null
  return { errors, input }
}
