import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BookOpen, Plus, Search, Tag } from 'lucide-react'
import { fetchImportedEpubBlob } from '@/api/importViaBackend'
import { ReaderEngine } from '@/reader/ReaderEngine'
import { db } from '@/db'
import {
  allTagsFromBooks,
  filterBooks,
  useLibraryStore,
} from '@/store/libraryStore'

function isSupportedUpload(name: string): boolean {
  const n = name.toLowerCase()
  return (
    n.endsWith('.epub') ||
    n.endsWith('.mobi') ||
    n.endsWith('.txt') ||
    n.endsWith('.pdf')
  )
}

function getProgressLabel(progress: number): string {
  if (progress <= 0) return '未开始'
  if (progress >= 100) return '已读完'
  if (progress >= 80) return '接近读完'
  return '阅读中'
}

export function HomePage() {
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [tagDraft, setTagDraft] = useState<Record<string, string>>({})
  const [importError, setImportError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)

  const books = useLibraryStore((s) => s.books)
  const tagFilter = useLibraryStore((s) => s.tagFilter)
  const search = useLibraryStore((s) => s.search)
  const loadBooks = useLibraryStore((s) => s.loadBooks)
  const loadSettings = useLibraryStore((s) => s.loadSettings)
  const setTagFilter = useLibraryStore((s) => s.setTagFilter)
  const setSearch = useLibraryStore((s) => s.setSearch)
  const importBook = useLibraryStore((s) => s.importBook)

  useEffect(() => {
    void loadBooks()
    void loadSettings()
  }, [loadBooks, loadSettings])

  const visible = useMemo(
    () => filterBooks(books, tagFilter, search),
    [books, tagFilter, search],
  )

  const allTags = useMemo(() => allTagsFromBooks(books), [books])

  const importFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = [...files].filter((f) => isSupportedUpload(f.name))
      if (list.length === 0) return
      setImportError(null)
      setImporting(true)
      try {
        for (const file of list) {
          const blob = await fetchImportedEpubBlob(file)
          const ab = await blob.arrayBuffer()
          const meta = await ReaderEngine.readMetadata(ab)
          const sourceFormat = file.name.toLowerCase().endsWith('.epub')
            ? 'epub'
            : file.name.toLowerCase().endsWith('.mobi')
              ? 'mobi'
              : file.name.toLowerCase().endsWith('.pdf')
                ? 'pdf'
                : 'txt'
          const id = await importBook({
            title: meta.title,
            author: meta.author,
            cover: meta.cover,
            tags: [],
            sourceFormat,
            sourceName: file.name,
            fileBlob: new Blob([ab], { type: 'application/epub+zip' }),
          })
          navigate(`/read/${id}`)
        }
      } catch (e) {
        setImportError(e instanceof Error ? e.message : String(e))
      } finally {
        setImporting(false)
      }
    },
    [importBook],
  )

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault()
      void importFiles(e.dataTransfer.files)
    },
    [importFiles],
  )

  const saveTagsForBook = async (id: string, raw: string) => {
    const tags = raw
      .split(/[,，]/)
      .map((t) => t.trim())
      .filter(Boolean)
    await db.books.update(id, { tags })
    await loadBooks()
  }

  return (
    <div
      className="min-h-full bg-zinc-50 text-zinc-900"
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
    >
      <header className="border-b border-zinc-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-4">
          <div className="flex items-center gap-2 font-semibold">
            <BookOpen className="h-5 w-5" />
            BooksStore
          </div>
          <div className="relative ml-auto flex flex-1 basis-48 items-center">
            <Search className="pointer-events-none absolute left-2 h-4 w-4 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索书名或作者"
              className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-2 pl-8 pr-3 text-sm outline-none ring-zinc-300 focus:ring-2"
            />
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-3 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {importing ? '导入中…' : '导入电子书'}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".epub,.mobi,.txt,.pdf,application/epub+zip"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) void importFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 px-4 pb-4">
          <Tag className="h-4 w-4 text-zinc-400" />
          <button
            type="button"
            onClick={() => setTagFilter(null)}
            className={`rounded-full px-3 py-1 text-xs ${
              tagFilter === null
                ? 'bg-zinc-900 text-white'
                : 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300'
            }`}
          >
            全部
          </button>
          {allTags.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTagFilter(t === tagFilter ? null : t)}
              className={`rounded-full px-3 py-1 text-xs ${
                tagFilter === t
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </header>

      {importError && (
        <div className="mx-auto max-w-5xl px-4 pt-4">
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
            {importError}
          </div>
        </div>
      )}

      <main className="mx-auto max-w-5xl px-4 py-6">
        {visible.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-300 bg-white p-10 text-center text-sm text-zinc-500">
            暂无书籍。将 EPUB / MOBI / TXT / PDF 拖入此页，或点击「导入电子书」（需本机运行导入服务并安装
            Calibre）。
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visible.map((b) => (
              <article
                key={b.id}
                className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-sm"
              >
                <button
                  type="button"
                  className="flex flex-1 text-left"
                  onClick={() => navigate(`/read/${b.id}`)}
                >
                  <div className="relative h-36 w-28 shrink-0 bg-zinc-100">
                    {b.cover ? (
                      <img src={b.cover} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-zinc-400">
                        无封面
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 p-3">
                    <h2 className="line-clamp-2 font-medium leading-snug">{b.title}</h2>
                    <p className="mt-1 line-clamp-1 text-xs text-zinc-500">{b.author}</p>
                    <p className="mt-2 text-xs text-zinc-400">
                      进度 {b.progress}% · {getProgressLabel(b.progress)}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400">
                      标签 {b.tags.length}
                    </p>
                    {b.sourceName && (
                      <p className="mt-1 truncate text-[11px] text-zinc-400">
                        来源 {b.sourceName}
                      </p>
                    )}
                  </div>
                </button>
                <div className="border-t border-zinc-100 p-2">
                  <div className="mb-1 flex flex-wrap gap-1">
                    {b.tags.map((t) => (
                      <span
                        key={t}
                        className="rounded bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-600"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                  <input
                    value={tagDraft[b.id] ?? b.tags.join('，')}
                    onChange={(e) =>
                      setTagDraft((d) => ({ ...d, [b.id]: e.target.value }))
                    }
                    onBlur={() => {
                      const raw = tagDraft[b.id]
                      if (raw === undefined) return
                      void saveTagsForBook(b.id, raw)
                      setTagDraft((d) => {
                        const n = { ...d }
                        delete n[b.id]
                        return n
                      })
                    }}
                    className="w-full rounded border border-zinc-200 px-2 py-1 text-xs outline-none focus:border-zinc-400"
                    placeholder="标签，用逗号分隔"
                  />
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="mx-auto max-w-5xl px-4 pb-8 text-center text-[11px] text-zinc-400">
        数据保存在本机 IndexedDB · 导入经 Node `/import` 转为 EPUB ·{' '}
        <Link className="underline" to="/">
          书架
        </Link>
      </footer>
    </div>
  )
}
