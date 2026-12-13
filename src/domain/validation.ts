import { validQuantity } from './availability.ts'
import { categories } from '../models/types.ts'
import type { AvailableItem, Booking, BookingInput, Category, Item } from '../models/types.ts'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && Object.hasOwn(categories, value)
}

export function validName(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length >= 2 && value.trim().length <= 60
}

export function validEmail(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.trim().length <= 120 &&
    /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/.test(value.trim())
  )
}

export function validComment(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 200
}

export function parseBookingInput(value: unknown): BookingInput | null {
  if (
    !isRecord(value) ||
    Object.keys(value).some(
      (key) => !['itemId', 'name', 'email', 'quantity', 'comment'].includes(key),
    )
  )
    return null
  const { itemId, name, email, quantity, comment = '' } = value
  if (
    typeof itemId !== 'string' ||
    !itemId.trim() ||
    !validName(name) ||
    !validEmail(email) ||
    !validQuantity(quantity) ||
    !validComment(comment)
  )
    return null
  return { itemId, name: name.trim(), email: email.trim(), quantity, comment }
}

export function isCancellation(value: unknown): boolean {
  return isRecord(value) && Object.keys(value).length === 1 && value.status === 'cancelled'
}

export function isBooking(value: unknown): value is Booking {
  if (!isRecord(value)) return false
  const { id, status, createdAt, ...fields } = value
  return (
    typeof id === 'string' &&
    !!id &&
    (status === 'active' || status === 'cancelled') &&
    typeof createdAt === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(createdAt) &&
    Number.isFinite(Date.parse(createdAt)) &&
    typeof fields.comment === 'string' &&
    parseBookingInput(fields) !== null
  )
}

export function isItem(value: unknown): value is Item {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    !!value.id.trim() &&
    typeof value.title === 'string' &&
    value.title.trim().length >= 3 &&
    value.title.trim().length <= 80 &&
    isCategory(value.category) &&
    typeof value.description === 'string' &&
    value.description.length >= 40 &&
    value.description.length <= 400 &&
    typeof value.feature === 'string' &&
    value.feature.trim().length > 0 &&
    value.feature.length <= 80 &&
    typeof value.capacity === 'number' &&
    Number.isInteger(value.capacity) &&
    value.capacity >= 3 &&
    value.capacity <= 20
  )
}

export function isAvailableItem(value: unknown): value is AvailableItem {
  return (
    isRecord(value) &&
    typeof value.remaining === 'number' &&
    Number.isInteger(value.remaining) &&
    isItem(value) &&
    value.remaining >= 0 &&
    value.remaining <= value.capacity
  )
}
