# AiBooks v1 SPEC

本文件为 v1 MVP 需求边界；实现以本文件为准。

## 阅读标准

- 书库与阅读器 **仅存储与渲染 EPUB**。
- `epub.js` **仅**在 `ReaderEngine` 内使用（分页、CFI、渲染、选区笔记等）。

## 导入与多格式（扩展）

- 前端 **不** 解析 MOBI/TXT/PDF；仅将用户选择的文件 `POST` 至 Node **`POST /import`**（字段名 **`file`**）。
- 服务端 **`formatDetector`** 按扩展名识别类型；**`converterService`** 将非 EPUB 转为 EPUB；EPUB **直通**。
- **MOBI / TXT → EPUB**：依赖本机安装 **Calibre**，调用 CLI **`ebook-convert`**（可通过环境变量 **`EBOOK_CONVERT_PATH`** 指定可执行文件绝对路径）。
- **PDF**：检测为 `pdf` 时返回错误（暂未实现转换）。
- 导入成功后前端将返回的 EPUB 写入 IndexedDB，再用 **`ReaderEngine.readMetadata`** 仅对 **EPUB** 提取元数据以入书架。

## 允许（阅读器与书架）

- 分页；点击左右区与键盘翻页；进度 **CFI**（及百分比用于书架展示）。
- `Book` 列表、`tags: string[]` 过滤、进入阅读。
- 笔记：选中文本 → **CFI + text**；列表；删除；Markdown 导出。
- UI：基础 toolbar；主题 **light / dark / eye**；字号调整。
- 状态：Zustand；持久化：Dexie（IndexedDB）。

## 禁止

- AI、滚动阅读模式、文件夹/分组、云同步（业务数据）、向量/RAG、未定义功能、无依据的大重构与过度拆分。
- **ReaderEngine** 内禁止：按扩展名分支、非 EPUB 转换、非 EPUB 解析。

## 开发运行

- `npm run dev`：同时启动 Vite（前端）与 `server/index.ts`（导入 API，默认端口 **8787**）。
- 前端通过 Vite 代理将 **`/import`** 转发至 `http://127.0.0.1:8787/import`。
- 生产或自定义 API 地址：设置环境变量 **`VITE_IMPORT_URL`**（例如 `http://127.0.0.1:8787`），前端请求 `${VITE_IMPORT_URL}/import`。

## 数据

- `books`、`bookFiles`、`notes`、`settings` 见 `src/db/index.ts`。
