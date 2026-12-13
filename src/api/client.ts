import type { AvailableItem, Booking, BookingInput } from '../models/types.ts'
import { isAvailableItem, isBooking, isRecord } from '../domain/validation.ts'

export class ApiError extends Error {
  constructor(
    message: string,
    readonly kind: 'http' | 'network' | 'response',
    readonly status?: number,
  ) {
    super(message)
  }
}

async function request<T>(
  path: string,
  validate: (value: unknown) => value is T,
  init?: RequestInit,
): Promise<T> {
  let response
  try {
    response = await fetch(path, init)
  } catch {
    throw new ApiError('Нет связи с сервером. Проверьте соединение.', 'network')
  }
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    if (response.ok) throw new ApiError('Сервер вернул ответ в неожиданном формате.', 'response')
  }
  if (!response.ok) {
    const error = isRecord(payload) ? payload.error : null
    const message =
      isRecord(error) && typeof error.message === 'string'
        ? error.message
        : 'Не удалось выполнить запрос.'
    const displayMessage =
      response.status === 409 && isRecord(error) && error.code === 'CAPACITY_EXCEEDED'
        ? message
        : `HTTP ${response.status}. ${message}`
    throw new ApiError(displayMessage, 'http', response.status)
  }
  if (!validate(payload)) throw new ApiError('Сервер вернул ответ с неверными данными.', 'response')
  return payload
}

function jsonRequest(method: 'POST' | 'PATCH', body: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }
}

export function loadItems() {
  return request(
    '/api/items',
    (value): value is AvailableItem[] => Array.isArray(value) && value.every(isAvailableItem),
  )
}

export function loadBookings() {
  return request(
    '/api/bookings',
    (value): value is Booking[] => Array.isArray(value) && value.every(isBooking),
  )
}

export function createBooking(input: BookingInput) {
  return request('/api/bookings', isBooking, jsonRequest('POST', input))
}

export function cancelBooking(id: string) {
  return request(
    '/api/bookings/' + encodeURIComponent(id),
    isBooking,
    jsonRequest('PATCH', { status: 'cancelled' }),
  )
}
