// Nominee photos for the annual vote: one small square JPEG per employee, kept as a data URL
// (Firestore `photos/{employee id}`, or localStorage in the demo), so no paid file storage is needed.
// A photo belongs to the person, not to a survey: it is saved at once and reused the next year.
import { reactive, watch } from 'vue'
import { api } from './api'
import { t } from './i18n'
import { toast } from './toast'

/** side of the stored square, in pixels: the voting cards show it up to 448 px wide */
export const PHOTO_SIDE = 720
/** the Firestore rules refuse a longer data URL */
export const PHOTO_MAX = 300_000

/** Crop to a square (a portrait keeps its upper part, where the face usually is), scale down, encode as JPEG. */
export async function toPhoto(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error(t('Choose an image (JPG or PNG).', 'Choisissez une image (JPG ou PNG).'))
  let bmp: ImageBitmap
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error(t('This image cannot be read. Use a JPG or PNG.', 'Cette image ne peut pas être lue. Utilisez un JPG ou un PNG.'))
  }
  const side = Math.min(bmp.width, bmp.height)
  const out = Math.min(PHOTO_SIDE, side)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = out
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#fff' // a transparent PNG gets a white background
  ctx.fillRect(0, 0, out, out)
  ctx.drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) * 0.3, side, side, 0, 0, out, out)
  bmp.close()
  for (const q of [0.85, 0.75, 0.62, 0.5]) {
    const url = canvas.toDataURL('image/jpeg', q)
    if (url.length < PHOTO_MAX) return url
  }
  throw new Error(t('This image is too heavy. Try another one.', 'Cette image est trop lourde. Essayez-en une autre.'))
}

// employee id -> photo (null: known to have none), shared by every page of the tab
const cache = reactive(new Map<string, string | null>())
const pending = new Set<string>()
/** employees whose photo is being saved */
export const photoBusy = reactive(new Set<string>())

export const photoOf = (id: string | null | undefined) => (id ? cache.get(id) ?? null : null)

/** Fetch the photos of these employees once; they then stay in memory. A failure just leaves the initials. */
export async function loadPhotos(ids: string[]) {
  const missing = [...new Set(ids)].filter(id => !cache.has(id) && !pending.has(id))
  if (!missing.length) return
  missing.forEach(id => pending.add(id))
  try {
    const got = await api.photos(missing)
    missing.forEach(id => cache.set(id, got[id] ?? null))
  } catch { /* the photos are a bonus */ } finally {
    missing.forEach(id => pending.delete(id))
  }
}

/** Keep the photos of a changing list of employees loaded. */
export function usePhotos(ids: () => string[]) {
  watch(ids, loadPhotos, { immediate: true })
}

function chooseFile(): Promise<File | null> {
  return new Promise(res => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => res(input.files?.[0] ?? null)
    input.oncancel = () => res(null)
    input.click()
  })
}

/** Ask for an image, then save it as this employee's photo. */
export async function pickPhoto(id: string) {
  const file = await chooseFile()
  if (!file) return
  photoBusy.add(id)
  try {
    const data = await toPhoto(file)
    await api.setPhoto(id, data)
    cache.set(id, data)
    toast(t('Photo saved', 'Photo enregistrée'))
  } catch (e: any) {
    toast(e?.message || t('The photo could not be saved.', 'La photo n’a pas pu être enregistrée.'), 'bad')
  } finally {
    photoBusy.delete(id)
  }
}

export async function removePhoto(id: string) {
  photoBusy.add(id)
  try {
    await api.setPhoto(id, null)
    cache.set(id, null)
    toast(t('Photo removed', 'Photo retirée'))
  } catch (e: any) {
    toast(e?.message || t('The operation failed.', 'L’opération a échoué.'), 'bad')
  } finally {
    photoBusy.delete(id)
  }
}
