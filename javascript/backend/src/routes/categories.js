import { Router } from 'express'
import { requireAdmin } from '../auth.js'
import { handle } from '../errors.js'
import { listCategories } from '../repositories/categoryRepository.js'
import { createCategorySchema } from '../schemas/categories.js'
import { createCategory, getCategoryBySlug } from '../services/categoryService.js'
import { parse } from '../validate.js'

export const categoriesRouter = Router()

categoriesRouter.get('/', handle((request, response) => {
  response.json(listCategories())
}))

categoriesRouter.post('/', requireAdmin, handle((request, response) => {
  const body = parse(createCategorySchema, request.body)
  response.status(201).json(createCategory(body))
}))

categoriesRouter.get('/:slug', handle((request, response) => {
  response.json(getCategoryBySlug(request.params.slug))
}))
