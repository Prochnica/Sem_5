import { z } from 'zod'
import { requiredInt, requiredText } from './fields.js'

const sortValues = ['name', 'price_asc', 'price_desc', 'popularity']
const sortMessage = 'Sortowanie to name, price_asc, price_desc albo popularity'

export const imagePromptSchema = z.unknown().optional().superRefine((value, context) => {
  if (value === undefined || value === null || value === '') {
    return
  }

  if (typeof value !== 'string' || value.trim() === '') {
    context.addIssue({ code: 'custom', message: 'Opis zdjęcia jest za krótki' })
    return
  }

  const prompt = value.trim()

  if (prompt.length > 80) {
    context.addIssue({ code: 'custom', message: 'Opis zdjęcia może mieć najwyżej 80 znaków' })
    return
  }

  if (!/[\p{L}\p{N}]/u.test(prompt)) {
    context.addIssue({ code: 'custom', message: 'Opis zdjęcia musi nazywać przedmiot' })
  }
}).transform((value) => {
  if (typeof value !== 'string') {
    return null
  }

  const prompt = value.trim()
  return prompt === '' ? null : prompt
})

function optionalQueryText() {
  return z.unknown().optional().transform((value) => (typeof value === 'string' ? value.trim() : ''))
}

export const productListQuerySchema = z.object({
  category: optionalQueryText(),
  search: optionalQueryText(),
  sort: z.unknown().optional().transform((value) => (typeof value === 'string' ? value.trim() : '')).superRefine((sort, context) => {
    if (sort !== '' && !sortValues.includes(sort)) {
      context.addIssue({ code: 'custom', message: sortMessage })
    }
  }),
  page: z.unknown().optional().superRefine((value, context) => {
    if (value === undefined || value === '') {
      return
    }

    const page = Number(value)
    if (!Number.isInteger(page) || page < 1) {
      context.addIssue({ code: 'custom', message: 'Strona musi być liczbą całkowitą od 1' })
    }
  }).transform((value) => (value === undefined || value === '' ? 1 : Number(value))),
})

export const createProductSchema = z.object({
  name: requiredText('nazwę'),
  description: requiredText('opis'),
  price_cents: requiredInt('Cena', 0),
  stock: requiredInt('Stan', 0),
  category_id: requiredInt('Kategoria', 1),
  image_prompt: imagePromptSchema,
})

export const updateProductSchema = z.object({
  price_cents: requiredInt('Cena', 0),
  stock: requiredInt('Stan', 0),
})
