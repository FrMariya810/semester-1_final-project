type Report = (message: string) => void

export function browserData<T>(
  area: 'localStorage' | 'sessionStorage',
  key: string,
  label: string,
  validate: (value: unknown) => value is T,
) {
  return {
    load(report: Report): T | null {
      try {
        const raw = window[area].getItem(key)
        if (raw === null) return null
        const value: unknown = JSON.parse(raw)
        if (validate(value)) return value
        throw new Error('Неверная структура данных')
      } catch {
        report(`Не удалось восстановить ${label}. Данные повреждены или хранилище недоступно.`)
        return null
      }
    },
    save(value: T, report: Report): boolean {
      try {
        window[area].setItem(key, JSON.stringify(value))
        return true
      } catch {
        report(`Не удалось сохранить ${label}. Хранилище браузера недоступно.`)
        return false
      }
    },
    clear(report: Report): void {
      try {
        window[area].removeItem(key)
      } catch {
        report(`Не удалось удалить ${label}. Хранилище браузера недоступно.`)
      }
    },
  }
}
