import { create } from 'zustand'
import { db, getOrCreateSettings, type BookRow, type SettingsRow } from '@/db'

export type ImportSourceFormat = 'epub' | 'mobi' | 'txt' | 'pdf'

export type ImportBookInput = {
  id?: string
  title: string
  author: string
  cover: string
  tags?: string[]
  addedAt?: number
  lastRead?: number
  progress?: number
  lastCfi?: string | null
  sourceFormat?: ImportSourceFormat
  sourceName?: string
  fileBlob: Blob
}

type LibraryState = {
  books: BookRow[]
  tagFilter: string | null
  search: string
  settings: SettingsRow | null
  loadBooks: () => Promise<void>
  loadSettings: () => Promise<void>
  setTagFilter: (tag: string | null) => void
  setSearch: (q: string) => void
  importBook: (input: ImportBookInput) => Promise<string>
  updateBookProgress: (
    id: string,
    patch: Pick<BookRow, 'lastCfi' | 'progress' | 'lastRead'>,
  ) => Promise<void>
  saveSettings: (patch: Partial<Pick<SettingsRow, 'readerTheme' | 'fontSize'>>) => Promise<void>
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  books: [],
  tagFilter: null,
  search: '',
  settings: null,

  loadBooks: async () => {
    const books = await db.books.orderBy('lastRead').reverse().toArray()
    set({ books })
  },

  loadSettings: async () => {
    const settings = await getOrCreateSettings()
    set({ settings })
  },

  setTagFilter: (tag) => set({ tagFilter: tag }),
  setSearch: (q) => set({ search: q }),

  importBook: async ({
    id = crypto.randomUUID(),
    title,
    author,
    cover,
    tags = [],
    addedAt = Date.now(),
    lastRead = Date.now(),
    progress = 0,
    lastCfi = null,
    sourceFormat,
    sourceName,
    fileBlob,
  }) => {
    await db.transaction('rw', db.books, db.bookFiles, async () => {
      await db.bookFiles.put({ id, blob: fileBlob })
      await db.books.put({
        id,
        title,
        author,
        cover,
        tags,
        addedAt,
        lastRead,
        progress,
        lastCfi,
        sourceFormat,
        sourceName,
      })
    })
    await get().loadBooks()
    return id
  },

  updateBookProgress: async (id, patch) => {
    await db.books.update(id, patch)
    await get().loadBooks()
  },

  saveSettings: async (patch) => {
    const cur = get().settings ?? (await getOrCreateSettings())
    const next: SettingsRow = { ...cur, ...patch }
    await db.settings.put(next)
    set({ settings: next })
  },
}))

export function filterBooks(
  books: BookRow[],
  tagFilter: string | null,
  search: string,
): BookRow[] {
  const q = search.trim().toLowerCase()
  return books.filter((b) => {
    if (tagFilter && !b.tags.includes(tagFilter)) return false
    if (!q) return true
    return (
      b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    )
  })
}

export function allTagsFromBooks(books: BookRow[]): string[] {
  const s = new Set<string>()
  for (const b of books) for (const t of b.tags) s.add(t)
  return [...s].sort()
}
