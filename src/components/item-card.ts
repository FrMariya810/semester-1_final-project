import { categories } from '../models/types.ts'
import type { AvailableItem } from '../models/types.ts'
import styles from './item-card.css?inline'

export const itemSelectEvent = 'defense-select'

export class ItemCard extends HTMLElement {
  private readonly root = this.attachShadow({ mode: 'open' })
  private readonly button: HTMLButtonElement
  private readonly titleText: HTMLElement
  private readonly category: HTMLElement
  private readonly feature: HTMLElement
  private readonly stock: HTMLElement
  private itemId = ''

  constructor() {
    super()
    this.root.innerHTML = `<style>${styles}</style>
      <article class="card">
        <p class="card__category"></p>
        <h3 class="card__title"></h3>
        <p class="card__feature"></p>
        <div class="card__bottom">
          <span class="card__stock"></span>
          <button class="card__button" type="button" aria-pressed="false">Выбрать</button>
        </div>
      </article>`
    this.titleText = this.find('.card__title')
    this.category = this.find('.card__category')
    this.feature = this.find('.card__feature')
    this.stock = this.find('.card__stock')
    const button = this.find('.card__button')
    if (!(button instanceof HTMLButtonElement)) throw new Error('Не найдена кнопка карточки')
    this.button = button
  }

  /** Обновляет карточку. item-select передаёт detail.id и всплывает до контроллера. */
  setData(item: AvailableItem, selected: boolean): void {
    this.itemId = item.id
    this.titleText.textContent = item.title
    this.category.textContent = categories[item.category]
    this.feature.textContent = 'Оснащение: ' + item.feature
    this.stock.textContent = item.remaining ? 'Свободно: ' + item.remaining : 'Все слоты заняты'
    this.button.textContent = selected ? 'Выбрано' : 'Выбрать'
    this.button.setAttribute('aria-label', 'Выбрать: ' + item.title)
    this.button.setAttribute('aria-pressed', String(selected))
  }

  connectedCallback(): void {
    this.button.addEventListener('click', this.select)
  }
  disconnectedCallback(): void {
    this.button.removeEventListener('click', this.select)
  }

  private readonly select = (): void => {
    if (this.itemId)
      this.button.dispatchEvent(
        new CustomEvent(itemSelectEvent, {
          detail: { id: this.itemId },
          bubbles: true,
          composed: true,
        }),
      )
  }

  private find(selector: string): HTMLElement {
    const element = this.root.querySelector(selector)
    if (!(element instanceof HTMLElement))
      throw new Error('Элемент карточки отсутствует: ' + selector)
    return element
  }
}

customElements.define('item-card', ItemCard)
