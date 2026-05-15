import cors from 'cors'
import express from 'express'
import multer from 'multer'
import { importToEpub } from './services/importService.js'

const app = express()
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 120 * 1024 * 1024 },
})

app.use(cors({ origin: true }))
app.use(express.json())

app.post('/import', upload.single('file'), async (req, res) => {
  try {
    const file = req.file
    if (!file?.buffer?.length) {
      res.status(400).type('text/plain; charset=utf-8').send('缺少文件字段 file')
      return
    }
    const epubBuffer = await importToEpub(file.buffer, file.originalname || 'upload')
    res.setHeader('Content-Type', 'application/epub+zip')
    res.setHeader('Content-Disposition', 'attachment; filename="imported.epub"')
    res.send(epubBuffer)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    res.status(422).type('text/plain; charset=utf-8').send(msg)
  }
})

const port = Number(process.env.PORT || 8787)
app.listen(port, () => {
  console.log(`[aibooks] import API http://127.0.0.1:${port}/import`)
})
