export const categories = {
  band: 'Для групп',
  solo: 'Для соло',
  vocal: 'Для вокала',
}

export type Category = keyof typeof categories
export type BookingStatus = 'active' | 'cancelled'

export interface Item {
  id: string
  title: string
  category: Category
  description: string
  feature: string
  capacity: number
}

export interface AvailableItem extends Item {
  remaining: number
}

export interface BookingInput {
  itemId: string
  name: string
  email: string
  quantity: number
  comment: string
}

export interface Booking extends BookingInput {
  id: string
  status: BookingStatus
  createdAt: string
}
