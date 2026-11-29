import { and, asc, desc, eq, like, or, sql } from 'drizzle-orm'
import { connection } from '../db/client.js'
import { categories, products } from '../db/schema.js'

const productColumns = {
  id: products.id,
  category_id: products.category_id,
  name: products.name,
  slug: products.slug,
  description: products.description,
  price_cents: products.price_cents,
  stock: products.stock,
  views: products.views,
  image_file: products.image_file,
  image_prompt: products.image_prompt,
  created_at: products.created_at,
}

function orderBySort(sort) {
  if (sort === 'name') {
    return [sql`${products.name} COLLATE NOCASE`]
  }

  if (sort === 'price_asc') {
    return [asc(products.price_cents)]
  }

  if (sort === 'price_desc') {
    return [desc(products.price_cents)]
  }

  if (sort === 'popularity') {
    return [desc(products.views), asc(products.id)]
  }

  return [asc(products.id)]
}

function productFilters({ category, search }) {
  const filters = []

  if (category) {
    filters.push(eq(categories.slug, category))
  }

  if (search) {
    const pattern = `%${search.replace(/[%_]/g, '')}%`
    filters.push(or(like(products.name, pattern), like(products.description, pattern)))
  }

  return filters
}

function productsQuery(filters, tx) {
  let query = connection(tx)
    .select(productColumns)
    .from(products)
    .innerJoin(categories, eq(categories.id, products.category_id))

  if (filters.length > 0) {
    query = query.where(and(...filters))
  }

  return query
}

export function countProducts(query, tx) {
  const filters = productFilters(query)
  let countQuery = connection(tx)
    .select({ total: sql`count(*)`.mapWith(Number) })
    .from(products)
    .innerJoin(categories, eq(categories.id, products.category_id))

  if (filters.length > 0) {
    countQuery = countQuery.where(and(...filters))
  }

  return Number(countQuery.get()?.total ?? 0)
}

export function listProducts(query, limit, offset, tx) {
  return productsQuery(productFilters(query), tx)
    .orderBy(...orderBySort(query.sort))
    .limit(limit)
    .offset(offset)
    .all()
}

export function findProductBySlug(slug, tx) {
  return connection(tx)
    .select(productColumns)
    .from(products)
    .where(eq(products.slug, slug))
    .get()
}

export function findProductRowById(productId, tx) {
  return connection(tx)
    .select(productColumns)
    .from(products)
    .where(eq(products.id, productId))
    .get()
}

export function insertProduct(values, tx) {
  const created = connection(tx)
    .insert(products)
    .values(values)
    .returning({ id: products.id })
    .get()

  return created.id
}

export function updateProduct(productId, values, tx) {
  connection(tx)
    .update(products)
    .set(values)
    .where(eq(products.id, productId))
    .run()
}

export function findProductById(productId, tx) {
  return connection(tx)
    .select({
      id: products.id,
      name: products.name,
      stock: products.stock,
    })
    .from(products)
    .where(eq(products.id, productId))
    .get()
}

export function incrementProductViews(productId, tx) {
  connection(tx)
    .update(products)
    .set({ views: sql`${products.views} + 1` })
    .where(eq(products.id, productId))
    .run()
}

export function decreaseProductStock(productId, quantity, tx) {
  connection(tx)
    .update(products)
    .set({ stock: sql`${products.stock} - ${quantity}` })
    .where(eq(products.id, productId))
    .run()
}
