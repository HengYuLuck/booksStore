import Dexie, { type Table } from 'dexie'

export type BookRow = {
  id: string
  title: string
  author: string
  cover: string
  tags: string[]
  addedAt: number
  lastRead: number
  progress: number
  lastCfi: string | null
  sourceFormat?: 'epub' | 'mobi' | 'txt' | 'pdf'
  sourceName?: string
}

export type BookFileRow = {
  id: string
  blob: Blob
}

export type NoteRow = {
  id: string
  bookId: string
  cfi: string
  text: string
  createdAt: number
}

export type SettingsRow = {
  id: 'app'
  readerTheme: 'light' | 'dark' | 'eye'
  fontSize: number
}

class AiBooksDB extends Dexie {
  books!: Table<BookRow, string>
  bookFiles!: Table<BookFileRow, string>
  notes!: Table<NoteRow, string>
  settings!: Table<SettingsRow, string>

  constructor() {
    super('aibooks')
    this.version(1).stores({
      books: 'id, title, author, lastRead',
      bookFiles: 'id',
      notes: 'id, bookId, createdAt',
      settings: 'id',
    })
  }
}

export const db = new AiBooksDB()

export async function getOrCreateSettings(): Promise<SettingsRow> {
  const row = await db.settings.get('app')
  if (row) return row
  const initial: SettingsRow = {
    id: 'app',
    readerTheme: 'light',
    fontSize: 18,
  }
  await db.settings.put(initial)
  return initial
}
