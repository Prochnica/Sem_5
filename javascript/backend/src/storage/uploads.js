import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'
import { ApiError } from '../errors.js'

const allowedTypes = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
])

const defaultDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'data', 'uploads')

export function uploadsDirectory() {
  const directory = process.env.UPLOADS_DIR || defaultDirectory
  fs.mkdirSync(directory, { recursive: true })
  return directory
}

export function findStoredFile(fileName) {
  const directory = path.resolve(uploadsDirectory())
  const filePath = path.resolve(directory, fileName)

  if (!filePath.startsWith(`${directory}${path.sep}`) || !fs.existsSync(filePath)) {
    return null
  }

  return filePath
}

export function removeUpload(fileName) {
  if (!fileName) {
    return
  }

  fs.rmSync(path.join(uploadsDirectory(), fileName), { force: true })
}

function rejectUpload(message) {
  return (request, file, callback) => {
    callback(new ApiError(400, 'validation', message))
  }
}

const storage = multer.diskStorage({
  destination: (request, file, callback) => {
    callback(null, uploadsDirectory())
  },
  filename: (request, file, callback) => {
    const extension = allowedTypes.get(file.mimetype) || '.img'
    callback(null, `${crypto.randomBytes(16).toString('hex')}${extension}`)
  },
})

const imageUpload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
  fileFilter: (request, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      rejectUpload('Zdjęcie musi być JPEG, PNG albo WebP')(request, file, callback)
      return
    }

    callback(null, true)
  },
})

export function uploadProductImage(request, response, next) {
  imageUpload.single('image')(request, response, (error) => {
    if (!error) {
      next()
      return
    }

    if (error instanceof ApiError) {
      next(error)
      return
    }

    if (error?.code === 'LIMIT_FILE_SIZE') {
      next(new ApiError(400, 'validation', 'Zdjęcie może mieć najwyżej 2 MB'))
      return
    }

    next(new ApiError(400, 'validation', 'Nie udało się wgrać zdjęcia'))
  })
}
