import fs from 'node:fs'
import { ApiError } from '../errors.js'
import { toPublicProduct } from './productImage.js'
import { findCategoryById } from '../repositories/categoryRepository.js'
import {
  countProducts,
  findProductBySlug,
  findProductRowById,
  incrementProductViews,
  insertProduct,
  listProducts,
  updateProduct,
} from '../repositories/productRepository.js'
import { slugFromName, uniqueSlug } from './slug.js'
import { removeUpload } from '../storage/uploads.js'

export const productPageSize = 6

function publicProductById(productId) {
  const product = findProductRowById(productId)

  if (!product) {
    throw new ApiError(404, 'not_found', 'Nie ma takiego produktu')
  }

  return toPublicProduct(product)
}

export function listProductPage({ category, search, sort, page }) {
  const total = countProducts({ category, search })
  const pageCount = total === 0 ? 0 : Math.ceil(total / productPageSize)

  if (pageCount === 0 ? page !== 1 : page > pageCount) {
    throw new ApiError(400, 'validation', 'Nie ma takiej strony')
  }

  const items = listProducts(
    { category, search, sort },
    productPageSize,
    (page - 1) * productPageSize,
  ).map(toPublicProduct)

  return {
    items,
    page,
    page_size: productPageSize,
    total,
    page_count: pageCount,
  }
}

export function getProductBySlug(slug) {
  const product = findProductBySlug(slug)

  if (!product) {
    throw new ApiError(404, 'not_found', 'Nie ma takiego produktu')
  }

  incrementProductViews(product.id)
  return toPublicProduct(findProductBySlug(slug))
}

export function getProductById(productId) {
  return publicProductById(productId)
}

export function createProduct(input) {
  if (!findCategoryById(input.category_id)) {
    throw new ApiError(404, 'not_found', 'Nie ma takiej kategorii')
  }

  const slug = uniqueSlug(slugFromName(input.name), (candidate) => Boolean(findProductBySlug(candidate)))
  const id = insertProduct({
    category_id: input.category_id,
    name: input.name,
    slug,
    description: input.description,
    price_cents: input.price_cents,
    stock: input.stock,
    image_prompt: input.image_prompt,
    views: 0,
    created_at: new Date().toISOString(),
  })

  return publicProductById(id)
}

export function updateProductOffer(productId, { price_cents: priceCents, stock }) {
  if (!findProductRowById(productId)) {
    throw new ApiError(404, 'not_found', 'Nie ma takiego produktu')
  }

  updateProduct(productId, { price_cents: priceCents, stock })
  return publicProductById(productId)
}

export function saveProductImage(productId, file) {
  if (!file) {
    throw new ApiError(400, 'validation', 'Wybierz zdjęcie')
  }

  const current = findProductRowById(productId)

  if (!current) {
    fs.rmSync(file.path, { force: true })
    throw new ApiError(404, 'not_found', 'Nie ma takiego produktu')
  }

  updateProduct(productId, { image_file: file.filename })

  if (current.image_file && current.image_file !== file.filename) {
    removeUpload(current.image_file)
  }

  return publicProductById(productId)
}

export function removeProductImage(productId) {
  const current = findProductRowById(productId)

  if (!current) {
    throw new ApiError(404, 'not_found', 'Nie ma takiego produktu')
  }

  if (!current.image_file) {
    throw new ApiError(404, 'not_found', 'Produkt nie ma wgranego zdjęcia')
  }

  removeUpload(current.image_file)
  updateProduct(productId, { image_file: null })
  return publicProductById(productId)
}
