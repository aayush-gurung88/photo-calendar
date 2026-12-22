import { prepareImage } from './image'
import { replaceLegacyPhoto } from './storage'
import type { Photos } from './storage'

// Blob entries are already migrated. Failed strings stay in place for a later retry.
export async function migrateLegacyPhotos(photos: Photos, isActive: () => boolean): Promise<number> {
  let failed = 0
  for (const [date, day] of Object.entries(photos)) {
    for (const [index, photo] of day.entries()) {
      if (!isActive()) return failed
      if (typeof photo !== 'string') continue
      try {
        const response = await fetch(photo)
        if (!response.ok) throw new Error('Could not read the saved photo.')
        const original = await response.blob()
        const compressed = await prepareImage(new File([original], 'saved-photo', { type: original.type }))
        if (!isActive()) return failed
        await replaceLegacyPhoto(date, index, photo, compressed)
      } catch {
        failed++
      }
    }
  }
  return failed
}
