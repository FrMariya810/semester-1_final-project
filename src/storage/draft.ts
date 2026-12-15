import { isRecord } from '../domain/validation.ts'
import { browserData } from './browser.ts'

interface Draft {
  itemId: string | null
  name: string
  email: string
  quantity: string
  comment: string
}
function isDraft(value: unknown): value is Draft {
  return (
    isRecord(value) &&
    (value.itemId === null || typeof value.itemId === 'string') &&
    typeof value.name === 'string' &&
    typeof value.email === 'string' &&
    typeof value.quantity === 'string' &&
    typeof value.comment === 'string'
  )
}
export const draftStorage = browserData('localStorage', 'dubl.draft.v1:defense', 'черновик', isDraft)
