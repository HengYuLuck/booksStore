import { spawn } from 'node:child_process'
import { mkdtemp, readFile, unlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import type { SourceFormat } from './formatDetector.js'

function ebookConvertBin(): string {
  return process.env.EBOOK_CONVERT_PATH?.trim() || 'ebook-convert'
}

function runEbookConvert(inputPath: string, outputPath: string): Promise<void> {
  const bin = ebookConvertBin()
  return new Promise((resolve, reject) => {
    const p = spawn(bin, [inputPath, outputPath], { stdio: ['ignore', 'pipe', 'pipe'] })
    let err = ''
    p.stderr?.on('data', (c: Buffer) => {
      err += c.toString()
    })
    p.on('error', (e) => reject(e))
    p.on('close', (code) => {
      if (code === 0) resolve()
      else
        reject(
          new Error(
            `ebook-convert 失败（退出码 ${code}）。请确认已安装 Calibre 且可执行文件在 PATH 中，或设置环境变量 EBOOK_CONVERT_PATH。${err ? `\n${err.slice(-1500)}` : ''}`,
          ),
        )
    })
  })
}

function extForFormat(format: SourceFormat): string {
  switch (format) {
    case 'mobi':
      return '.mobi'
    case 'txt':
      return '.txt'
    case 'epub':
      return '.epub'
    default:
      return '.bin'
  }
}

/**
 * 统一转换为 EPUB。epub 为直通；mobi/txt 依赖 Calibre CLI。
 */
export async function convertToEpub(
  fileBuffer: Buffer,
  format: SourceFormat,
): Promise<Buffer> {
  if (format === 'epub') {
    return fileBuffer
  }

  if (format === 'pdf') {
    throw new Error('PDF 转换暂未支持')
  }

  const dir = await mkdtemp(path.join(os.tmpdir(), 'aibooks-import-'))
  const inPath = path.join(dir, `input${extForFormat(format)}`)
  const outPath = path.join(dir, 'output.epub')

  try {
    await writeFile(inPath, fileBuffer)
    await runEbookConvert(inPath, outPath)
    return await readFile(outPath)
  } finally {
    await unlink(inPath).catch(() => {})
    await unlink(outPath).catch(() => {})
    // 目录留空可删；不强制 rmdir 以免权限问题
  }
}
