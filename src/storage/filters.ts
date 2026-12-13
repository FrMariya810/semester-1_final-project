import type { Category } from '../models/types.ts'
import { isCategory, isRecord } from '../domain/validation.ts'
import { browserData } from './browser.ts'

interface Filters {
  query: string
  category: Category | ''
}
function isFilters(value: unknown): value is Filters {
  return (
    isRecord(value) &&
    typeof value.query === 'string' &&
    (value.category === '' || isCategory(value.category))
  )
}
export const filterStorage = browserData('sessionStorage', 'dubl.filters.v1', 'фильтры', isFilters)
