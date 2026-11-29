import { ApiError } from '../errors.js'
import { findCategoryById, findCategoryBySlug, insertCategory } from '../repositories/categoryRepository.js'
import { slugFromName, uniqueSlug } from './slug.js'

export function getCategoryBySlug(slug) {
  const category = findCategoryBySlug(slug)

  if (!category) {
    throw new ApiError(404, 'not_found', 'Nie ma takiej kategorii')
  }

  return category
}

export function createCategory({ name }) {
  const slug = uniqueSlug(slugFromName(name), (candidate) => Boolean(findCategoryBySlug(candidate)))
  const id = insertCategory({ name, slug })
  return findCategoryById(id)
}
