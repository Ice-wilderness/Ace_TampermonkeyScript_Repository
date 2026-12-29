# 归档脚本更新日志

本文件保留已归档、停止维护脚本的历史更新记录。当前维护脚本的更新日志见根目录 [CHANGELOG.md](../CHANGELOG.md)，归档脚本说明见 [README.md](./README.md)。

各脚本分区使用 Markdown 内嵌 HTML 的 `<details>` 折叠块；在支持该语法的阅读器中，可点击脚本名展开查看。

## 目录

- [ChatGPT 图片批量下载器](#chatgpt-image-batch)
- [通用请求抓包记录器](#universal-api-capture)

<a id="chatgpt-image-batch"></a>
<details>
<summary><strong>ChatGPT 图片批量下载器</strong></summary>

文件：[ChatGPT 图片批量下载器.js](./scripts/ChatGPT%20图片批量下载器.js)

### 1.0.2

- 修复 ChatGPT 图片页“生成图片”示例模板被误识别为候选图片，导致复选框注入到示例卡片的问题。
- 扫描范围收敛到“我的图片”区域，并在重新扫描时清理范围外已注入的复选框。

### 1.0.1

- 优化批量下载失败后的重试体验：若部分图片失败，会自动取消成功图片勾选，仅保留失败图片，便于直接再次下载。

### 1.0.0

- 新增 ChatGPT 图片批量下载器脚本，可在 ChatGPT 图片页面勾选多张图片后批量下载。
- 支持右下角批量下载面板、全选/取消全选和已选数量显示。
- 批量下载时通过 ChatGPT 页面原生保存/下载按钮逐张触发下载。

</details>

<a id="universal-api-capture"></a>
<details>
<summary><strong>通用请求抓包记录器</strong></summary>

文件：[通用请求抓包记录器.js](./scripts/通用请求抓包记录器.js)

### 0.1.2

- 调整抓包日志条目时间、导出时间和文件名时间，改为使用本地时区并保留时区偏移。

### 0.1.1

- 新增独立通用请求抓包记录器脚本，可按站点启用并导出 JSON 日志文件。
- 支持记录 `fetch`、`XMLHttpRequest`、`sendBeacon`、普通表单提交和链接点击。
- 表单记录支持提交按钮覆盖属性、GET 表单 URL 参数、POST 请求体、同名字段数组和基础敏感字段脱敏。
- 修复 `fetch(new URL(...))` 等请求 URL 记录不准确的问题。
- 收紧表单提交按钮兜底识别，避免把普通输入框误记为 submitter。

</details>
