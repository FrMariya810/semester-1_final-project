import { dataFile, reset } from './store.mjs'

await reset()
console.log('Учебные данные сброшены в ' + dataFile)
