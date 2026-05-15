import type {ReactNode} from 'react'
import {useCallback, useEffect, useRef, useState} from 'react'
import {Link, Navigate, useNavigate, useParams} from 'react-router-dom'
import {
    ArrowLeft,
    BookMarked,
    ChevronDown,
    ChevronUp,
    FileDown,
    Moon,
    Sun,
    SunMedium,
    Trash2,
} from 'lucide-react'
import {ReaderEngine, type ReaderThemeId} from '@/reader/ReaderEngine'
import {db, type NoteRow} from '@/db'
import {useLibraryStore} from '@/store/libraryStore'
import {downloadText, notesToMarkdown} from '@/utils/exportNotes'

const FONT_MIN = 14
const FONT_MAX = 28

export function ReaderPage() {
    const {bookId} = useParams()
    const navigate = useNavigate()
    const hostRef = useRef<HTMLDivElement>(null)
    const engineRef = useRef<ReaderEngine | null>(null)
    const saveTimer = useRef<number>()

    const settings = useLibraryStore((s) => s.settings)
    const loadSettings = useLibraryStore((s) => s.loadSettings)
    const saveSettings = useLibraryStore((s) => s.saveSettings)
    const updateBookProgress = useLibraryStore((s) => s.updateBookProgress)

    const [title, setTitle] = useState('')
    const [notes, setNotes] = useState<NoteRow[]>([])
    const [notesOpen, setNotesOpen] = useState(false)
    const [loadError, setLoadError] = useState<string | null>(null)

    const refreshNotes = useCallback(async () => {
        if (!bookId) return
        const rows = await db.notes.where('bookId').equals(bookId).sortBy('createdAt')
        setNotes(rows)
    }, [bookId])

    useEffect(() => {
        void loadSettings()
    }, [loadSettings])

    useEffect(() => {
        if (!bookId) return
        const host = hostRef.current
        if (!host) return

        let cancelled = false
        const engine = new ReaderEngine(host)

        ;(async () => {
            setLoadError(null)
            try {
                await loadSettings()
                const st = useLibraryStore.getState().settings

                const row = await db.books.get(bookId)
                const file = await db.bookFiles.get(bookId)
                if (!row || !file) {
                    if (!cancelled) setLoadError('找不到该书或文件已丢失。')
                    return
                }
                if (cancelled) return
                setTitle(row.title)

                const ab = await file.blob.arrayBuffer()
                if (cancelled) return
                await engine.open(ab, row.lastCfi)
                if (cancelled) {
                    engine.destroy()
                    return
                }

                engineRef.current = engine

                if (st) {
                    engine.setReaderTheme(st.readerTheme)
                    engine.setFontSize(st.fontSize)
                }

                engine.setOnRelocated((cfi, progress) => {
                    window.clearTimeout(saveTimer.current)
                    saveTimer.current = window.setTimeout(() => {
                        void updateBookProgress(bookId, {
                            lastCfi: cfi,
                            progress,
                            lastRead: Date.now(),
                        })
                    }, 450)
                })

                engine.setOnNoteSelection(({cfi, text}) => {
                    void db.notes.add({
                        id: crypto.randomUUID(),
                        bookId,
                        cfi,
                        text,
                        createdAt: Date.now(),
                    })
                    void refreshNotes()
                })
            } catch {
                if (!cancelled) setLoadError('打开书籍失败，请返回书架重试。')
                engine.destroy()
            }
        })()

        return () => {
            cancelled = true
            window.clearTimeout(saveTimer.current)
            if (engineRef.current === engine) {
                engineRef.current.destroy()
                engineRef.current = null
            } else {
                engine.destroy()
            }
        }
    }, [bookId, loadSettings, refreshNotes, updateBookProgress])

    useEffect(() => {
        if (!bookId) return
        void refreshNotes()
    }, [bookId, refreshNotes])

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            const t = e.target as HTMLElement | null
            if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return
            if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
                e.preventDefault()
                engineRef.current?.next()
            }
            if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
                e.preventDefault()
                engineRef.current?.prev()
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [])

    const applyTheme = (theme: ReaderThemeId) => {
        engineRef.current?.setReaderTheme(theme)
        void saveSettings({readerTheme: theme})
    }

    const bumpFont = (delta: number) => {
        const cur = settings?.fontSize ?? 18
        const next = Math.min(FONT_MAX, Math.max(FONT_MIN, cur + delta))
        engineRef.current?.setFontSize(next)
        void saveSettings({fontSize: next})
    }

    const removeNote = async (id: string) => {
        await db.notes.delete(id)
        await refreshNotes()
    }

    const exportMd = async () => {
        if (!bookId) return
        const rows = await db.notes.where('bookId').equals(bookId).toArray()
        const md = notesToMarkdown(
            title || 'book',
            rows.map((r) => ({text: r.text, cfi: r.cfi, createdAt: r.createdAt})),
        )
        const safe = (title || 'notes').replace(/[/\\?%*:|"<>]/g, '-')
        downloadText(`${safe}-notes.md`, md)
    }

    if (!bookId) {
        return <Navigate to="/" replace/>
    }

    if (loadError) {
        return (
            <div
                className="flex h-full flex-col items-center justify-center gap-4 bg-zinc-100 p-6 text-center text-sm text-zinc-600">
                <p>{loadError}</p>
                <Link to="/" className="text-zinc-900 underline">
                    返回书架
                </Link>
            </div>
        )
    }

    const theme = settings?.readerTheme ?? 'light'
    const fontSize = settings?.fontSize ?? 18

    return (
        <div className="flex h-full flex-col bg-zinc-900 text-zinc-100">
            <header
                className="z-20 flex flex-wrap items-center gap-2 border-b border-zinc-800 bg-zinc-950 px-3 py-2 text-sm">
                <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-zinc-800"
                >
                    <ArrowLeft className="h-4 w-4"/>
                    书架
                </button>
                <span className="line-clamp-1 max-w-[40vw] font-medium text-zinc-200">{title}</span>
                <span className="ml-auto hidden text-xs text-zinc-500 sm:inline">←/→ 翻页 · 空格下页</span>

                <div
                    className="flex w-full flex-wrap items-center gap-1 border-t border-zinc-800 pt-2 sm:ml-2 sm:w-auto sm:border-0 sm:pt-0">
                    <span className="text-xs text-zinc-500">主题</span>
                    <IconThemeBtn
                        active={theme === 'light'}
                        onClick={() => applyTheme('light')}
                        label="亮色"
                        icon={<Sun className="h-4 w-4"/>}
                    />
                    <IconThemeBtn
                        active={theme === 'dark'}
                        onClick={() => applyTheme('dark')}
                        label="暗色"
                        icon={<Moon className="h-4 w-4"/>}
                    />
                    <IconThemeBtn
                        active={theme === 'eye'}
                        onClick={() => applyTheme('eye')}
                        label="护眼"
                        icon={<SunMedium className="h-4 w-4"/>}
                    />
                    <span className="ml-2 text-xs text-zinc-500">字号</span>
                    <button
                        type="button"
                        className="rounded-md px-2 py-1 hover:bg-zinc-800"
                        onClick={() => bumpFont(-1)}
                        aria-label="减小字号"
                    >
                        A-
                    </button>
                    <span className="tabular-nums text-xs text-zinc-400">{fontSize}px</span>
                    <button
                        type="button"
                        className="rounded-md px-2 py-1 hover:bg-zinc-800"
                        onClick={() => bumpFont(1)}
                        aria-label="增大字号"
                    >
                        A+
                    </button>
                    <button
                        type="button"
                        onClick={() => setNotesOpen((v) => !v)}
                        className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-zinc-800"
                    >
                        <BookMarked className="h-4 w-4"/>
                        笔记
                        {notesOpen ? (
                            <ChevronUp className="h-3 w-3"/>
                        ) : (
                            <ChevronDown className="h-3 w-3"/>
                        )}
                    </button>
                    <button
                        type="button"
                        onClick={() => void exportMd()}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 hover:bg-zinc-800"
                    >
                        <FileDown className="h-4 w-4"/>
                        导出 MD
                    </button>
                </div>
            </header>

            <div className="relative min-h-0 flex-1">
                <div ref={hostRef} className="absolute inset-0 bg-black"/>

                <div className="pointer-events-none absolute inset-0 z-10 flex">
                    <button
                        type="button"
                        className="pointer-events-auto w-1/3 bg-transparent"
                        onClick={() => engineRef.current?.prev()}
                        aria-label="上一页"
                    />
                    <button
                        type="button"
                        className="pointer-events-auto w-1/3 bg-transparent"
                        onClick={() => setNotesOpen((v) => !v)}
                        aria-label="切换笔记"
                    />
                    <button
                        type="button"
                        className="pointer-events-auto w-1/3 bg-transparent"
                        onClick={() => engineRef.current?.next()}
                        aria-label="下一页"
                    />
                </div>

                {notesOpen && (
                    <aside
                        className="absolute bottom-0 right-0 top-12 z-20 flex w-full max-w-sm flex-col border-l border-zinc-800 bg-zinc-950/95 shadow-xl backdrop-blur sm:top-0">
                        <div className="border-b border-zinc-800 px-3 py-2 text-xs text-zinc-400">
                            划选文字即可添加笔记（CFI + 文本）
                        </div>
                        <ul className="flex-1 overflow-y-auto p-2 text-sm">
                            {notes.length === 0 ? (
                                <li className="px-2 py-6 text-center text-xs text-zinc-500">暂无笔记</li>
                            ) : (
                                notes.map((n) => (
                                    <li
                                        key={n.id}
                                        className="mb-2 rounded-lg border border-zinc-800 bg-zinc-900/80 p-2"
                                    >
                                        <p className="whitespace-pre-wrap text-zinc-200">{n.text}</p>
                                        <p className="mt-1 truncate font-mono text-[10px] text-zinc-500">{n.cfi}</p>
                                        <button
                                            type="button"
                                            className="mt-2 inline-flex items-center gap-1 text-xs text-red-400 hover:text-red-300"
                                            onClick={() => void removeNote(n.id)}
                                        >
                                            <Trash2 className="h-3 w-3"/>
                                            删除
                                        </button>
                                    </li>
                                ))
                            )}
                        </ul>
                    </aside>
                )}
            </div>
        </div>
    )
}

function IconThemeBtn({
                          active,
                          onClick,
                          label,
                          icon,
                      }: {
    active: boolean
    onClick: () => void
    label: string
    icon: ReactNode
}) {
    return (
        <button
            type="button"
            title={label}
            onClick={onClick}
            className={`rounded-md p-1.5 ${
                active ? 'bg-zinc-100 text-zinc-900' : 'text-zinc-300 hover:bg-zinc-800'
            }`}
        >
            {icon}
        </button>
    )
}
