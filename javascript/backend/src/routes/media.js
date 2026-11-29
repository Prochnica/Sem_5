import { Router } from 'express'
import { ApiError, handle } from '../errors.js'
import { mediaParamsSchema } from '../schemas/media.js'
import { getStoredImagePath } from '../services/mediaService.js'
import { parse } from '../validate.js'

export const mediaRouter = Router()

mediaRouter.get('/:file', handle((request, response, next) => {
  const { file } = parse(mediaParamsSchema, request.params)
  const filePath = getStoredImagePath(file)

  response.sendFile(filePath, (error) => {
    if (error && !response.headersSent) {
      next(new ApiError(404, 'not_found', 'Nie ma takiego zdjęcia'))
    }
  })
}))
