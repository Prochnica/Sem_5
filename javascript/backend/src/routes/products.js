import { Router } from 'express'
import { requireAdmin } from '../auth.js'
import { handle } from '../errors.js'
import { idParamsSchema } from '../schemas/fields.js'
import { createProductSchema, productListQuerySchema, updateProductSchema } from '../schemas/products.js'
import {
  createProduct,
  getProductById,
  getProductBySlug,
  listProductPage,
  removeProductImage,
  saveProductImage,
  updateProductOffer,
} from '../services/productService.js'
import { uploadProductImage } from '../storage/uploads.js'
import { parse } from '../validate.js'

export const productsRouter = Router()

productsRouter.get('/', handle((request, response) => {
  response.json(listProductPage(parse(productListQuerySchema, request.query)))
}))

productsRouter.post('/', requireAdmin, handle((request, response) => {
  const body = parse(createProductSchema, request.body)
  response.status(201).json(createProduct(body))
}))

productsRouter.get('/id/:id', handle((request, response) => {
  const { id } = parse(idParamsSchema, request.params)
  response.json(getProductById(id))
}))

productsRouter.patch('/:id', requireAdmin, handle((request, response) => {
  const { id } = parse(idParamsSchema, request.params)
  const body = parse(updateProductSchema, request.body)
  response.json(updateProductOffer(id, body))
}))

productsRouter.post('/:id/image', requireAdmin, uploadProductImage, handle((request, response) => {
  const { id } = parse(idParamsSchema, request.params)
  response.json(saveProductImage(id, request.file))
}))

productsRouter.delete('/:id/image', requireAdmin, handle((request, response) => {
  const { id } = parse(idParamsSchema, request.params)
  response.json(removeProductImage(id))
}))

productsRouter.get('/:slug', handle((request, response) => {
  response.json(getProductBySlug(request.params.slug))
}))
