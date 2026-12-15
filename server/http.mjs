import { randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { fitsAvailability, remaining } from '../src/domain/availability.ts'
import { isCancellation, parseBookingInput } from '../src/domain/validation.ts'
import { initialize, readState, writeState } from './store.mjs'

function json(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(payload))
}

function fail(response, status, code, message) {
  json(response, status, { error: { code, message } })
}

function notFound(response) {
  fail(response, 404, 'NOT_FOUND', 'Запрошенная запись или страница не найдена.')
}

const routes = [
  { pattern: /^\/api\/items\/?$/, methods: ['GET'], kind: 'items' },
  { pattern: /^\/api\/items\/([^/]+)$/, methods: ['GET'], kind: 'item' },
  {
    pattern: /^\/api\/bookings\/?$/,
    methods: ['GET', 'POST'],
    kind: 'bookings',
  },
  {
    pattern: /^\/api\/bookings\/([^/]+)$/,
    methods: ['PATCH'],
    kind: 'booking',
  },
]

async function handleApi(request, response, path) {
  const route = routes.find((route) => route.pattern.test(path))
  if (!route) return notFound(response)
  if (!route.methods.includes(request.method)) {
    response.setHeader('Allow', route.methods.join(', '))
    return fail(response, 405, 'METHOD_NOT_ALLOWED', 'Этот метод не поддерживается для маршрута.')
  }
  let id
  try {
    id = decodeURIComponent(route.pattern.exec(path)[1] ?? '')
  } catch {
    return notFound(response)
  }
  let input
  if (request.method !== 'GET') {
    const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase()
    if (contentType !== 'application/json')
      return fail(
        response,
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Отправьте тело в формате application/json.',
      )
    let body = ''
    try {
      request.setEncoding('utf8')
      for await (const chunk of request) {
        body += chunk
      }
      body = JSON.parse(body)
    } catch {
      return fail(response, 400, 'INVALID_JSON', 'Тело запроса не разбирается как JSON.')
    }
    if (request.method === 'POST') {
      input = parseBookingInput(body)
      if (input && input.quantity > 3) {
        return fail(response, 400, 'VALIDATION_ERROR', 'Укажите целое количество от 1 до 3.')
      }
    }
    if (request.method === 'POST' ? !input : !isCancellation(body)) {
      return fail(response, 400, 'VALIDATION_ERROR', 'Проверьте поля и типы запроса.')
    }
  }

  const state = await readState()
  const available = (item) => ({
    ...item,
    remaining: remaining(item, state.bookings),
  })
  if (route.kind === 'items') return json(response, 200, state.items.map(available))
  if (route.kind === 'item') {
    const item = state.items.find((item) => item.id === id)
    return item ? json(response, 200, available(item)) : notFound(response)
  }
  if (input) {
    const item = state.items.find((item) => item.id === input.itemId)
    if (!item) return notFound(response)
    const units = remaining(item, state.bookings)
    if (!fitsAvailability(input.quantity, units)) {
      return fail(
        response,
        409,
        'CAPACITY_EXCEEDED',
        `Слотов осталось: ${units}. Измените количество и попробуйте ещё раз.`,
      )
    }
    const booking = {
      ...input,
      id: randomUUID(),
      status: 'active',
      createdAt: new Date().toISOString(),
    }
    state.bookings.unshift(booking)
    await writeState(state)
    return json(response, 201, booking)
  }
  if (route.kind === 'bookings') {
    return json(
      response,
      200,
      state.bookings.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt)),
    )
  }
  const booking = state.bookings.find((booking) => booking.id === id)
  if (!booking) return notFound(response)
  if (booking.status === 'active') {
    booking.status = 'cancelled'
    await writeState(state)
  }
  return json(response, 200, booking)
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
}

async function serveStatic(request, response, path) {
  const file = path === '/' ? '/index.html' : path
  if (
    !['GET', 'HEAD'].includes(request.method) ||
    !(/^\/index\.html$/.test(file) || /^\/assets\/[\w.-]+$/.test(file))
  ) {
    return notFound(response)
  }
  let data
  try {
    data = await readFile(new URL('../dist' + file, import.meta.url))
  } catch (error) {
    if (error.code === 'ENOENT') return notFound(response)
    throw error
  }
  response.writeHead(200, {
    'Content-Type': mime[extname(file)] || 'application/octet-stream',
  })
  response.end(request.method === 'HEAD' ? undefined : data)
}

let queue = Promise.resolve()
const port = Number(process.env.PORT || 3000)
try {
  await initialize()
} catch (error) {
  console.error('Не удалось инициализировать хранилище:', error.message)
}

createServer(async (request, response) => {
  try {
    const { pathname } = new URL(request.url, 'http://localhost')
    if (pathname === '/api' || pathname.startsWith('/api/')) {
      const operation = queue.then(() => handleApi(request, response, pathname))
      queue = operation.catch(() => {})
      await operation
    } else {
      await serveStatic(request, response, pathname)
    }
  } catch (error) {
    console.error('Ошибка обработки запроса:', error.message)
    if (!response.headersSent)
      fail(response, 500, 'STORAGE_ERROR', 'Не удалось прочитать или сохранить данные.')
    else response.end()
  }
}).listen(port, process.env.HOST || '0.0.0.0', () => console.log(`Дубль · порт ${port}`))
