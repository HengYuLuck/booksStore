import { convertToEpub } from './converterService.js'
import { detectFormat } from './formatDetector.js'

/**
 * 接收上传字节与原始文件名，检测格式并转换为 EPUB Buffer。
 */
export async function importToEpub(
  fileBuffer: Buffer,
  originalName: string,
): Promise<Buffer> {
  const format = detectFormat(originalName)
  return convertToEpub(fileBuffer, format)
}
