import { ApiError, cancelBooking, createBooking, loadBookings, loadItems } from '../api/client.ts'
import { ItemCard, itemSelectEvent } from '../components/item-card.ts'
import { validateForm } from '../domain/form.ts'
import { isCategory, isRecord } from '../domain/validation.ts'
import { categories } from '../models/types.ts'
import type { AvailableItem, Booking, BookingStatus } from '../models/types.ts'
import { draftStorage } from '../storage/draft.ts'
import { filterStorage } from '../storage/filters.ts'

function get<T extends HTMLElement>(id: string, type: new () => T): T {
  const node = document.getElementById(id)
  if (!(node instanceof type)) throw new Error('Элемент отсутствует: ' + id)
  return node
}

const catalog = get('items', HTMLElement)
const catalogStatus = get('catalog-status', HTMLElement)
const history = get('bookings', HTMLElement)
const historyStatus = get('history-status', HTMLElement)
const search = get('search', HTMLInputElement)
const category = get('category', HTMLSelectElement)
const refreshButton = get('refresh', HTMLButtonElement)
const resetFilters = get('reset-filters', HTMLButtonElement)
const details = get('details', HTMLElement)
const formItem = get('form-item', HTMLElement)
const form = get('booking-form', HTMLFormElement)
const fields = get('booking-fields', HTMLFieldSetElement)
const submit = get('submit-booking', HTMLButtonElement)
const formStatus = get('form-status', HTMLElement)
const storageStatus = get('storage-status', HTMLElement)
const inputs = {
  name: get('name', HTMLInputElement),
  email: get('email', HTMLInputElement),
  quantity: get('quantity', HTMLInputElement),
  comment: get('comment', HTMLTextAreaElement),
}

for (const [key, label] of Object.entries(categories)) category.add(new Option(label, key))

let items: AvailableItem[] | null = null
let bookings: Booking[] | null = null
let itemId: string | null = null
let catalogError = ''
let loading = false
let sending = false
let cancelling = false

function showStorage(message: string): void {
  storageStatus.textContent = [storageStatus.textContent, message].filter(Boolean).join(' ')
}

function failure(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Не удалось выполнить запрос.'
}

function uncertain(error: unknown): string {
  if (error instanceof ApiError && error.kind === 'http' && error.status && error.status < 500)
    return ''
  return ' Обновите данные перед повтором, чтобы проверить исход операции.'
}

function renderSelection(): void {
  const item = items?.find((item) => item.id === itemId)
  if (item) {
    details.textContent = [
      item.title,
      item.description,
      'Оснащение: ' + item.feature,
      `Свободно слотов: ${item.remaining} из ${item.capacity}`,
    ].join('\n')
    formItem.textContent = item.title + ' · свободно: ' + item.remaining
  } else {
    const missing = itemId && items
    details.textContent = missing
      ? 'Сохранённая комната исчезла из каталога.'
      : 'Выберите комнату в каталоге.'
    formItem.textContent = missing
      ? 'Выберите другую комнату. Поля черновика сохранены.'
      : 'Комната пока не выбрана.'
  }
  submit.disabled = loading || sending || cancelling || !item
  for (const card of catalog.children) {
    const entry = items?.find((item) => item.id === card.getAttribute('data-id'))
    if (entry && card instanceof ItemCard) card.setData(entry, entry.id === itemId)
  }
}

function renderCatalog(): void {
  const query = search.value.trim().toLocaleLowerCase('ru')
  const visible = (items ?? []).filter(
    (item) =>
      (item.title.toLocaleLowerCase('ru').includes(query) ||
        item.description.toLocaleLowerCase('ru').includes(query)) &&
      (!category.value || item.category === category.value),
  )
  catalog.replaceChildren(
    ...visible.map((item) => {
      const card = new ItemCard()
      card.setAttribute('data-id', item.id)
      return card
    }),
  )
  const message =
    items?.length === 0
      ? 'Сервер вернул пустой каталог.'
      : visible.length
        ? `Найдено комнат: ${visible.length} из ${items?.length}.`
        : items
          ? `Найдено комнат: ${visible.length}. Попробуйте сбросить фильтры.`
          : ''
  catalogStatus.textContent = [loading ? 'Загружаем каталог…' : '', catalogError, message]
    .filter(Boolean)
    .join(' ')
  resetFilters.hidden = !search.value && !category.value
  renderSelection()
}

function statusLabel(status: BookingStatus): string {
  return status === 'active' ? 'Действует' : 'Отменена'
}

function renderHistory(): void {
  const date = new Intl.DateTimeFormat('ru', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
  history.replaceChildren(
    ...(bookings ?? []).map((booking) => {
      const row = document.createElement('li')
      row.className = 'history__entry'
      const title = document.createElement('h3')
      title.textContent = items?.find((item) => item.id === booking.itemId)?.title ?? booking.itemId
      const info = document.createElement('p')
      info.textContent = `${booking.name} · слотов: ${booking.quantity} · ${statusLabel(booking.status)} · ${date.format(new Date(booking.createdAt))}`
      row.append(title, info)
      if (booking.comment) {
        const comment = document.createElement('p')
        comment.textContent = booking.comment
        row.append(comment)
      }
      if (booking.status === 'active') {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = 'Отменить заявку'
        button.disabled = sending || cancelling || loading
        button.addEventListener('click', () => void cancel(booking.id))
        row.append(button)
      }
      return row
    }),
  )
}

async function refresh(): Promise<boolean> {
  loading = true
  refreshButton.disabled = true
  catalogStatus.textContent = 'Загружаем каталог…'
  historyStatus.textContent = 'Загружаем заявки…'
  renderSelection()
  renderHistory()
  const [newItems, newBookings] = await Promise.allSettled([loadItems(), loadBookings()])
  catalogError = ''
  if (newItems.status === 'fulfilled') items = newItems.value
  else
    catalogError =
      failure(newItems.reason) +
      (items ? ' Показан последний каталог.' : '') +
      ' Нажмите «Обновить данные».'
  if (newBookings.status === 'fulfilled') {
    bookings = newBookings.value
    historyStatus.textContent = bookings.length ? '' : 'Заявок пока нет.'
  } else {
    historyStatus.textContent =
      failure(newBookings.reason) +
      (bookings ? ' Показан последний список.' : '') +
      ' Нажмите «Обновить данные».'
  }
  loading = false
  refreshButton.disabled = sending || cancelling
  renderCatalog()
  renderHistory()
  return newItems.status === 'fulfilled' && newBookings.status === 'fulfilled'
}

function showErrors(errors?: ReturnType<typeof validateForm>['errors']): void {
  for (const key of ['name', 'email', 'quantity', 'comment'] as const) {
    const message = errors?.[key] ?? ''
    if (message) inputs[key].setAttribute('aria-invalid', 'true')
    else inputs[key].removeAttribute('aria-invalid')
    get(key + '-error', HTMLElement).textContent = message
  }
}

async function book(): Promise<void> {
  if (sending || cancelling || loading) return
  const selected = items?.find((item) => item.id === itemId)
  const { errors, input } = validateForm(new FormData(form), selected?.id ?? null)
  showErrors(errors)
  if (!input) {
    formStatus.textContent = selected ? 'Проверьте отмеченные поля.' : 'Выберите комнату.'
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
    return
  }
  sending = true
  fields.disabled = true
  refreshButton.disabled = true
  submit.textContent = 'Сохраняем…'
  formStatus.textContent = 'Сохраняем заявку…'
  renderHistory()
  try {
    const saved = await createBooking(input)
    bookings = [saved, ...(bookings ?? []).filter((booking) => booking.id !== saved.id)]
    form.reset()
    updateCommentCount()
    draftStorage.clear(showStorage)
    formStatus.textContent = 'Заявка сохранена. Обновляем данные…'
    if (await refresh()) formStatus.textContent = 'Заявка сохранена.'
    else
      formStatus.textContent =
        'Заявка сохранена. Не удалось обновить часть данных. Нажмите «Обновить данные».'
  } catch (error) {
    formStatus.textContent = failure(error) + uncertain(error)
  } finally {
    sending = false
    fields.disabled = false
    submit.textContent = 'Забронировать'
    refreshButton.disabled = false
    renderSelection()
    renderHistory()
  }
}

async function cancel(id: string): Promise<void> {
  if (sending || cancelling || loading) return
  cancelling = true
  refreshButton.disabled = true
  historyStatus.textContent = 'Отменяем заявку…'
  renderSelection()
  renderHistory()
  try {
    const updated = await cancelBooking(id)
    bookings = bookings?.map((booking) => (booking.id === updated.id ? updated : booking)) ?? [
      updated,
    ]
    historyStatus.textContent = 'Заявка отменена. Обновляем данные…'
    if (await refresh()) historyStatus.textContent = 'Заявка отменена.'
    else
      historyStatus.textContent =
        'Заявка отменена. Нажмите «Обновить данные», чтобы сверить остаток и список.'
  } catch (error) {
    historyStatus.textContent = failure(error) + uncertain(error)
  } finally {
    cancelling = false
    refreshButton.disabled = false
    renderSelection()
    renderHistory()
  }
}

const commentCount = get('comment-count', HTMLElement)
function updateCommentCount(): void {
  commentCount.textContent = String(inputs.comment.value.length)
}
inputs.comment.addEventListener('input', updateCommentCount)
const draft = draftStorage.load(showStorage)
if (draft) {
  itemId = draft.itemId
  inputs.name.value = draft.name
  inputs.email.value = draft.email
  inputs.quantity.value = draft.quantity
  inputs.comment.value = draft.comment
  formStatus.textContent = 'Черновик восстановлен. Слоты проверяются при отправке.'
}
updateCommentCount()
const filters = filterStorage.load(showStorage)
if (filters) {
  search.value = filters.query
  category.value = filters.category
}

function applyFilters(): void {
  filterStorage.save(
    {
      query: search.value,
      category: isCategory(category.value) ? category.value : '',
    },
    showStorage,
  )
  renderCatalog()
}
search.addEventListener('input', applyFilters)
category.addEventListener('change', applyFilters)
resetFilters.addEventListener('click', () => {
  search.value = ''
  category.value = ''
  applyFilters()
  search.focus()
})
catalog.addEventListener(itemSelectEvent, (event) => {
  if (sending || !(event instanceof CustomEvent)) return
  const choice: unknown = event.detail
  if (
    !isRecord(choice) ||
    typeof choice.id !== 'string' ||
    !items?.some((item) => item.id === choice.id)
  )
    return
  itemId = choice.id
  renderSelection()
})
refreshButton.addEventListener('click', () => {
  if (!loading && !sending && !cancelling) void refresh()
})
form.addEventListener('submit', (event) => {
  event.preventDefault()
  void book()
})
get('save-draft', HTMLButtonElement).addEventListener('click', () => {
  storageStatus.textContent = ''
  if (
    draftStorage.save(
      {
        itemId,
        name: inputs.name.value,
        email: inputs.email.value,
        quantity: inputs.quantity.value,
        comment: inputs.comment.value,
      },
      showStorage,
    )
  ) {
    storageStatus.textContent = 'Черновик сохранён в этом браузере.'
  }
})
get('clear-form', HTMLButtonElement).addEventListener('click', () => {
  form.reset()
  updateCommentCount()
  itemId = null
  showErrors()
  storageStatus.textContent = ''
  draftStorage.clear(showStorage)
  formStatus.textContent = 'Форма очищена.'
  renderSelection()
})
void refresh()
