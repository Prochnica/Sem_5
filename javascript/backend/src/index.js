import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApp } from './app.js'
import { initDatabase } from './db/client.js'

const rootDir = path.dirname(fileURLToPath(import.meta.url))

initDatabase(path.join(rootDir, '..', 'data', 'emarket.sqlite'))

const port = Number(process.env.PORT) || 4520

createApp().listen(port, '0.0.0.0', () => {
  console.log(`EMarket API nasłuchuje na porcie ${port}`)
  console.log(`Swagger: http://localhost:${port}/api/docs`)
})
