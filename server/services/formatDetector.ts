export type SourceFormat = 'epub' | 'mobi' | 'txt' | 'pdf'

export function detectFormat(fileName: string): SourceFormat {
  const n = fileName.toLowerCase()
  if (n.endsWith('.mobi')) return 'mobi'
  if (n.endsWith('.txt')) return 'txt'
  if (n.endsWith('.epub')) return 'epub'
  if (n.endsWith('.pdf')) return 'pdf'
  throw new Error('不支持的文件扩展名')
}
