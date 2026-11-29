import { asc, eq } from 'drizzle-orm'
import { connection } from '../db/client.js'
import { categories } from '../db/schema.js'

export function listCategories(tx) {
  return connection(tx)
    .select()
    .from(categories)
    .orderBy(asc(categories.name))
    .all()
}

export function findCategoryById(categoryId, tx) {
  return connection(tx)
    .select()
    .from(categories)
    .where(eq(categories.id, categoryId))
    .get()
}

export function insertCategory(values, tx) {
  const created = connection(tx)
    .insert(categories)
    .values(values)
    .returning({ id: categories.id })
    .get()

  return created.id
}

export function findCategoryBySlug(slug, tx) {
  return connection(tx)
    .select()
    .from(categories)
    .where(eq(categories.slug, slug))
    .get()
}
