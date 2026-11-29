import cors from 'cors'
import express from 'express'
import swaggerUi from 'swagger-ui-express'
import { sendError } from './errors.js'
import { openApiDocument } from './openapi.js'
import { authRouter } from './routes/auth.js'
import { cartRouter } from './routes/cart.js'
import { categoriesRouter } from './routes/categories.js'
import { mediaRouter } from './routes/media.js'
import { ordersRouter } from './routes/orders.js'
import { productsRouter } from './routes/products.js'

export function createApp() {
  const app = express()

  app.use(cors())
  app.use(express.json())

  app.get('/api/health', (req, res) => {
    res.json({ ok: true })
  })

  app.use('/api/auth', authRouter)
  app.use('/api/categories', categoriesRouter)
  app.use('/api/products', productsRouter)
  app.use('/api/cart', cartRouter)
  app.use('/api/orders', ordersRouter)
  app.use('/api/media', mediaRouter)

  app.get('/api/docs.json', (req, res) => {
    res.json(openApiDocument)
  })
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument, {
    customSiteTitle: 'EMarket API',
  }))

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Nie ma takiego adresu' })
  })

  app.use(sendError)

  return app
}
