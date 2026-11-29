export function productImageUrl(product) {
  if (product.image_file) {
    return `/api/media/${product.image_file}`
  }

  const subject = (product.image_prompt || product.name).trim()
  return `https://placeholdr.dev/600x600/${encodeURIComponent(`${subject} product photo`)}?seed=1`
}

export function toPublicProduct(row) {
  return {
    id: row.id,
    category_id: row.category_id,
    name: row.name,
    slug: row.slug,
    description: row.description,
    price_cents: row.price_cents,
    stock: row.stock,
    views: row.views,
    created_at: row.created_at,
    image_url: productImageUrl(row),
  }
}
