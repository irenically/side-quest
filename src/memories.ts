import { nowFor, visible, type Game, type Mission } from './game'

export type Memory = {
  mission_id: string
  author_id: string
  note: string
  photo: string | null
  updated_at: string
}
export type MemoryDraft = Pick<Memory, 'note' | 'photo'>
export type MemoryAccess = {
  loadMemories: (mission?: string) => Promise<Memory[]>
  saveMemory: (mission: string, draft: MemoryDraft | null) => Promise<void>
}

export function canWriteMemory(game: Game, mission: Mission) {
  return (
    visible(mission, game.player) &&
    ['completed', 'archived'].includes(mission.state) &&
    game.awards.some(
      (award) =>
        award.mission === mission.id && award.player === game.player && award.kind !== 'organization',
    )
  )
}

const demoKey = 'side-quest-demo-memories-v1'
const read = () => JSON.parse(localStorage.getItem(demoKey) ?? '[]') as Memory[]

export function demoMemoryAccess(game: Game): MemoryAccess {
  return {
    async loadMemories(mission) {
      const allowed = new Set(game.missions.filter((item) => visible(item, game.player)).map(({ id }) => id))
      const memories = read().filter(
        (row) => allowed.has(row.mission_id) && (!mission || row.mission_id === mission),
      )
      return memories
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
        .slice(0, mission ? undefined : 12)
    },
    async saveMemory(id, draft) {
      const mission = game.missions.find((item) => item.id === id)
      if (!mission || !canWriteMemory(game, mission)) throw new Error('Memory unavailable')
      const memories = read().filter((row) => row.mission_id !== id || row.author_id !== game.player)
      if (draft)
        memories.push({
          ...draft,
          mission_id: id,
          author_id: game.player,
          updated_at: nowFor(game).toISOString(),
        })
      localStorage.setItem(demoKey, JSON.stringify(memories))
    },
  }
}

export async function encodeMemoryPhoto(file: File): Promise<string> {
  if (
    !['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/heic', 'image/heif'].includes(
      file.type,
    ) ||
    file.size > 20 * 1024 * 1024
  )
    throw new Error('Invalid image')
  let bitmap: ImageBitmap | undefined
  let url: string | undefined
  try {
    let image: ImageBitmap | HTMLImageElement
    try {
      bitmap = await createImageBitmap(file)
      image = bitmap
    } catch {
      url = URL.createObjectURL(file)
      const fallback = new Image()
      fallback.src = url
      await fallback.decode()
      image = fallback
    }
    const canvas = document.createElement('canvas')
    const context = canvas.getContext('2d')
    if (!context || !image.width || !image.height) throw new Error('Invalid image')
    for (const size of [1024, 768, 512, 360]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height))
      canvas.width = Math.max(1, Math.round(image.width * scale))
      canvas.height = Math.max(1, Math.round(image.height * scale))
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(image, 0, 0, canvas.width, canvas.height)
      const photo = canvas.toDataURL('image/jpeg', 0.75)
      if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= 180000) return photo
    }
    throw new Error('Image is too large')
  } finally {
    bitmap?.close()
    if (url) URL.revokeObjectURL(url)
  }
}
