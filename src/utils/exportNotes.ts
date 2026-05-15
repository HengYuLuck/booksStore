export function notesToMarkdown(bookTitle: string, notes: { text: string; cfi: string; createdAt: number }[]): string {
  const lines: string[] = [`# 笔记：${bookTitle}`, '']
  notes
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt)
    .forEach((n, i) => {
      const d = new Date(n.createdAt).toISOString()
      lines.push(`## ${i + 1}. ${d}`, '', '> ' + n.text.split('\n').join('\n> '), '', '```', n.cfi, '```', '')
    })
  return lines.join('\n')
}

export function downloadText(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
