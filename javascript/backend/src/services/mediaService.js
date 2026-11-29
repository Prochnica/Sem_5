import { ApiError } from '../errors.js'
import { findStoredFile } from '../storage/uploads.js'

export function getStoredImagePath(fileName) {
  const filePath = findStoredFile(fileName)

  if (!filePath) {
    throw new ApiError(404, 'not_found', 'Nie ma takiego zdjęcia')
  }

  return filePath
}
