import { useEffect, useRef } from 'react'
import type { Photo } from '../lib/storage'

type PhotoImageProps = { photo: Photo; alt: string }

export function PhotoImage({ photo, alt }: PhotoImageProps) {
  const ref = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const image = ref.current
    if (!image) return
    const url = typeof photo === 'string' ? photo : URL.createObjectURL(photo)
    image.src = url
    return () => {
      image.removeAttribute('src')
      if (typeof photo !== 'string') URL.revokeObjectURL(url)
    }
  }, [photo])

  return <img ref={ref} alt={alt} />
}
