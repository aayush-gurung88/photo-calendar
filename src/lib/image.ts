const MAX_DIMENSION = 1600

export class UndecodableImageError extends Error {}

async function decodeImage(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; dispose: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      // Apply the orientation recorded by the camera before measuring or drawing.
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, dispose: () => bitmap.close() }
    } catch {
      // Some browsers can decode images in an <img> that createImageBitmap cannot.
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.style.imageOrientation = 'from-image'
    image.src = url
    await image.decode()
    return { source: image, width: image.naturalWidth, height: image.naturalHeight, dispose: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    throw new UndecodableImageError('This image could not be decoded.')
  }
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality))
}

export async function prepareImage(file: File): Promise<Blob> {
  const image = await decodeImage(file)
  try {
    if (!image.width || !image.height) throw new UndecodableImageError('This image has no dimensions.')
    const scale = Math.min(1, MAX_DIMENSION / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Could not prepare the image.')
    context.drawImage(image.source, 0, 0, canvas.width, canvas.height)
    const webp = await encode(canvas, 'image/webp', 0.8)
    if (webp?.type === 'image/webp') return webp

    // JPEG has no transparency, so flatten onto white for the fallback.
    context.globalCompositeOperation = 'destination-over'
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    const jpeg = await encode(canvas, 'image/jpeg', 0.85)
    if (!jpeg || jpeg.type !== 'image/jpeg') throw new Error('Could not encode the image.')
    return jpeg
  } finally { image.dispose() }
}
