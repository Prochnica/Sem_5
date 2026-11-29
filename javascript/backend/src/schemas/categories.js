import { z } from 'zod'
import { requiredText } from './fields.js'

export const createCategorySchema = z.object({
  name: requiredText('nazwę'),
})
