/**
 * 将原始文件交给后端 Import API，由服务端检测格式并统一转为 EPUB。
 * 开发环境通过 Vite 代理访问本机 Node 服务。
 */
export async function fetchImportedEpubBlob(file: File): Promise<Blob> {
  const base = import.meta.env.VITE_IMPORT_URL as string | undefined
  const url = (base && base.length > 0 ? base.replace(/\/$/, '') : '') + '/import'
  const fd = new FormData()
  fd.append('file', file)
  const res = await fetch(url, { method: 'POST', body: fd })
  if (!res.ok) {
    const t = await res.text()
    throw new Error(t.trim() || `导入失败（HTTP ${res.status}）`)
  }
  return res.blob()
}
