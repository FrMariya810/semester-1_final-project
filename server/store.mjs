import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { isBooking, isItem } from '../src/domain/validation.ts'
import { remaining } from '../src/domain/availability.ts'

const seed = fileURLToPath(new URL('../data/seed.json', import.meta.url))
export const dataFile = resolve(process.env.DATA_DIR || '.runtime', 'bookings.json')

export async function initialize() {
  await mkdir(dirname(dataFile), { recursive: true })
  try {
    await copyFile(seed, dataFile, constants.COPYFILE_EXCL)
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
  }
}

export async function readState() {
  const state = JSON.parse(await readFile(dataFile, 'utf8'))
  if (
    !Array.isArray(state?.items) ||
    !Array.isArray(state.bookings) ||
    !state.items.every(isItem) ||
    !state.bookings.every(isBooking)
  )
    throw new Error('Неверный формат файла')
  const ids = new Set(state.items.map((item) => item.id))
  if (
    ids.size !== state.items.length ||
    new Set(state.bookings.map((booking) => booking.id)).size !== state.bookings.length ||
    state.bookings.some((booking) => !ids.has(booking.itemId)) ||
    state.items.some((item) => remaining(item, state.bookings) < 0)
  )
    throw new Error('Несогласованные записи')
  return state
}

export async function writeState(state) {
  const temp = dataFile + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(temp, JSON.stringify(state, null, 2) + '\n', { flag: 'wx' })
    await rename(temp, dataFile)
  } finally {
    await rm(temp, { force: true }).catch(() => {})
  }
}

export async function reset() {
  await mkdir(dirname(dataFile), { recursive: true })
  await writeState(JSON.parse(await readFile(seed, 'utf8')))
}
