import { pdfjs } from 'react-pdf'

import {
  savePdfThumbnail,
  getPdfThumbnail,
} from './pdfStorageService'

const THUMBNAIL_WIDTH = 360

/**
 * Genera una imagen de la primera página de un PDF.
 */
export async function generatePdfThumbnail(
  file: Blob
): Promise<Blob> {
  const pdfData = await file.arrayBuffer()

  const loadingTask = pdfjs.getDocument({
    data: pdfData,
  })

  const pdf = await loadingTask.promise

  try {
    const firstPage = await pdf.getPage(1)

    const originalViewport = firstPage.getViewport({
      scale: 1,
    })

    const scale = THUMBNAIL_WIDTH / originalViewport.width

    const viewport = firstPage.getViewport({
      scale,
    })

    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error(
        'No se pudo crear el contexto gráfico de la portada.'
      )
    }

    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)

    await firstPage.render({
      canvas,
      canvasContext: context,
      viewport,
    }).promise

    const thumbnail = await new Promise<Blob>(
      (resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob)
            } else {
              reject(
                new Error(
                  'No se pudo generar la imagen del PDF.'
                )
              )
            }
          },
          'image/jpeg',
          0.82
        )
      }
    )

    canvas.width = 0
    canvas.height = 0

    return thumbnail
  } finally {
    await loadingTask.destroy()
  }
}

export async function createAndSavePdfThumbnail(
  bookId: string,
  file: Blob
): Promise<void> {
  const thumbnail = await generatePdfThumbnail(file)

  await savePdfThumbnail(bookId, thumbnail)
}

/**
 * Comprueba si existe una portada.
 * Si no existe, la genera y la guarda.
 */
export async function ensurePdfThumbnail(
  bookId: string,
  file: Blob
): Promise<Blob> {
  const existingThumbnail = await getPdfThumbnail(bookId)

  if (existingThumbnail) {
    return existingThumbnail
  }

  const thumbnail = await generatePdfThumbnail(file)

  await savePdfThumbnail(bookId, thumbnail)

  return thumbnail
}