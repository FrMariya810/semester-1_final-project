import type { Booking, Item } from '../models/types.ts'

export function remaining(item: Item, bookings: readonly Booking[]): number {
  return (
    item.capacity -
    bookings.reduce((total, booking) => {
      return booking.itemId === item.id && booking.status === 'active'
        ? total + booking.quantity
        : total
    }, 0)
  )
}

export function validQuantity(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5
}

export function fitsAvailability(quantity: number, available: number): boolean {
  return validQuantity(quantity) && quantity <= available
}
