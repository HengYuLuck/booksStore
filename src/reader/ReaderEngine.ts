import ePub from 'epubjs'
import type Book from 'epubjs/types/book'
import type Rendition from 'epubjs/types/rendition'
import type Contents from 'epubjs/types/contents'

export type ReaderThemeId = 'light' | 'dark' | 'eye'

export type NoteSelectionPayload = {
  cfi: string
  text: string
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(blob)
  })
}

const readerThemeCss: Record<ReaderThemeId, Record<string, string>> = {
  light: {
    color: '#1a1a1a',
    background: '#ffffff',
  },
  dark: {
    color: '#e8e8e8',
    background: '#111111',
  },
  eye: {
    color: '#2d3319',
    background: '#d8e2c8',
  },
}

export class ReaderEngine {
  private container: HTMLElement
  private book: Book | null = null
  private rendition: Rendition | null = null
  private onRelocatedCb: ((cfi: string, progress: number) => void) | null = null
  private onNoteSelectionCb: ((payload: NoteSelectionPayload) => void) | null = null

  constructor(container: HTMLElement) {
    this.container = container
  }

  /** 解析元数据（不入库）；仅用于导入书架。 */
  static async readMetadata(arrayBuffer: ArrayBuffer): Promise<{
    title: string
    author: string
    cover: string
  }> {
    const book = ePub(arrayBuffer) as Book
    await book.ready
    const md = await book.loaded.metadata
    const creatorRaw = md.creator as unknown
    const author =
      typeof creatorRaw === 'string'
        ? creatorRaw
        : Array.isArray(creatorRaw)
          ? creatorRaw.filter(Boolean).join('、')
          : ((md.publisher as string) || '未知作者')
    let cover = ''
    try {
      const url = await book.coverUrl()
      if (url) {
        const res = await fetch(url)
        const blob = await res.blob()
        cover = await blobToDataUrl(blob)
      }
    } catch {
      cover = ''
    }
    book.destroy()
    return {
      title: (md.title as string) || '未命名书籍',
      author,
      cover,
    }
  }

  setOnRelocated(cb: (cfi: string, progress: number) => void) {
    this.onRelocatedCb = cb
  }

  setOnNoteSelection(cb: (payload: NoteSelectionPayload) => void) {
    this.onNoteSelectionCb = cb
  }

  async open(arrayBuffer: ArrayBuffer, startCfi?: string | null): Promise<void> {
    this.destroy()
    const book = ePub(arrayBuffer) as Book
    await book.ready
    this.book = book

    const rendition = book.renderTo(this.container, {
      width: '100%',
      height: '100%',
      flow: 'paginated',
      spread: 'none',
    }) as Rendition
    this.rendition = rendition

    rendition.hooks.content.register((contents: Contents) => {
      const doc = contents.document
      const win = contents.window
      doc.addEventListener('mouseup', () => {
        const sel = win.getSelection()
        if (!sel || sel.isCollapsed) return
        const text = sel.toString().trim()
        if (!text) return
        let range: Range
        try {
          range = sel.getRangeAt(0)
        } catch {
          return
        }
        const cfi = contents.cfiFromRange(range)
        if (cfi) this.onNoteSelectionCb?.({ cfi, text })
        sel.removeAllRanges()
      })
    })

    await book.locations.generate(1600)

    rendition.on('relocated', (loc: { start: { cfi: string } }) => {
      const cfi = loc.start.cfi
      const pct = book.locations.percentageFromCfi(cfi)
      const progress =
        pct == null || Number.isNaN(pct)
          ? 0
          : pct <= 1
            ? Math.round(pct * 100)
            : Math.round(Math.min(100, pct))
      this.onRelocatedCb?.(cfi, progress)
    })

    if (startCfi) {
      await rendition.display(startCfi)
    } else {
      await rendition.display()
    }
  }

  next() {
    void this.rendition?.next()
  }

  prev() {
    void this.rendition?.prev()
  }

  async gotoCfi(cfi: string) {
    await this.rendition?.display(cfi)
  }

  setFontSize(px: number) {
    this.rendition?.themes.fontSize(`${px}px`)
  }

  setReaderTheme(theme: ReaderThemeId) {
    const t = readerThemeCss[theme]
    this.rendition?.themes.register('reader', {
      body: {
        color: t.color,
        background: t.background,
      },
    })
    this.rendition?.themes.select('reader')
  }

  destroy() {
    try {
      this.rendition?.destroy()
    } catch {
      /* ignore */
    }
    try {
      this.book?.destroy()
    } catch {
      /* ignore */
    }
    this.rendition = null
    this.book = null
    this.container.innerHTML = ''
  }
}
