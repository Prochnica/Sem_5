import { z } from 'zod'

const storedFileNameSchema = z.unknown().superRefine((value, context) => {
  if (typeof value !== 'string' || !/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(value)) {
    context.addIssue({ code: 'custom', message: 'Podaj poprawną nazwę zdjęcia' })
  }
}).transform((value) => value)

export const mediaParamsSchema = z.object({
  file: storedFileNameSchema,
})
