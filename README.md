# Canvas Bridge

点击「断开」右侧的收起按钮，可将面板缩至 180 × 40（不含标题栏）。收起时仍保持原有连接状态，点击状态栏任意位置即可展开。关闭插件会断开连接。

通过本机 MCP 客户端读取和编辑 Figma Design。运行插件后，可以用自然语言查找图层、调整文字和布局、管理组件和变量，或导出图片和结构记录。

[完整使用指南](docs/USAGE.md) · [编辑参数与示例](EDITING.md) · [样式、变量和组件](src/assets.md) · [MIT 许可证](LICENSE)

> [!IMPORTANT]
> 本工具有写入和删除能力。首次使用请在空白草稿中测试。只向可信的 MCP 客户端开放，先核对文件和页面，再授权修改。操作出错时可能已经写入部分内容。

## 交给 Agent 安装

**把本仓库的链接或解压后的文件夹发给自己的本机 Agent，再发送这句话即可。**

> 请阅读这个仓库根目录的 AGENTS.md 和 README.md，按安装手册把 Canvas Bridge 安装到这台电脑并接入我现在使用的 MCP 客户端。请完成环境检查、构建、注册、Figma 导入，并在空白草稿中验证连接和只读访问。保留已有配置，不要改动任何设计稿。遇到必须由本人登录或授权的步骤再提醒我。

[Agent 安装手册](AGENTS.md)包含可执行步骤和验收标准。Agent 需要能访问本机终端、文件、MCP 客户端和 Figma 桌面版。若只能聊天或只能运行云端代码，就无法直接安装到这台电脑。登录、系统授权或 Agent 操作不了的 Figma 界面仍需本人协助。

- **Codex CLI** 可由安装程序自动登记并检查。其他 stdio 客户端由 Agent 按客户端格式合并配置。
- **已有安装** 优先复用。遇到同名配置或端口占用时先核对，不自动替换。
- **安装成功的标志** 是目标客户端能看到 10 个工具，Figma 面板显示「本机已连接」，能读到指定空白稿的当前页。只通过构建自检还需完成连接验证。

以下为手动安装和故障排查步骤。

## 1. 安装前准备

- 同一台电脑上的 Figma 桌面版、可编辑的 Design 文件和开发插件使用权限。
- Node.js 24、npm 和支持本机 stdio 服务的 MCP 客户端。下文用 Windows PowerShell 和 Codex CLI 举例。
- 从本仓库下载 ZIP 并解压，或使用 Git 克隆。将源码放到长期保留的独立目录。在包含 `package.json` 的仓库根目录打开终端。

## 2. 用自己的插件 ID 构建

1. 在 Figma 桌面版打开空白 Design 草稿，从插件开发菜单选择 **New plugin**，创建一个用于 Figma Design 的开发插件。将脚手架保存到仓库**之外**的临时目录，避免覆盖源码。
2. 打开刚生成的 `manifest.json`，复制 `id` 字段引号内的整串数字。只需插件 ID，勿填写文件链接、账号 ID 或访问令牌。若已经有专用于此项目的开发插件 ID，可直接使用。
3. 在仓库根目录执行以下命令。按提示粘贴数字，不带引号。任何一步失败都应先排查再继续。

```powershell
npm.cmd ci --ignore-scripts
$pluginId = Read-Host "Figma plugin ID"
npm.cmd run build -- "$pluginId"
npm.cmd test
```

首次构建会在本机生成 `plugin/manifest.json`、`plugin/code.js`、`plugin/ui.html` 和 `.local-keys.json`。以后可直接执行 `npm.cmd run build`。测试通过说明离线布局检查已通过，本机能加载 10 个 MCP 工具和两份帮助文档，Figma 的实际连接需在第 4 步确认。

4. 在 Figma 开发插件列表中移除临时脚手架的本地登记，避免同一个 ID 对应两个目录。选择 **Import plugin from manifest**，导入**本仓库构建出的** `plugin/manifest.json`。请勿导入 `manifest.template.json` 或临时目录中的文件。

## 3. 注册本地 MCP

已安装 Codex CLI 时，在仓库根目录执行以下命令。已有同名服务时先用 `codex mcp get canvas_bridge` 检查路径，避免误替换现有配置。

```powershell
$nodePath = (Get-Command node.exe).Source
$serverPath = (Resolve-Path -LiteralPath .\server.mjs).Path
codex mcp add canvas_bridge -- $nodePath $serverPath
codex mcp get canvas_bridge
```

其他客户端选择 **stdio**，命令填写本机 Node 可执行文件的绝对路径，参数列表只放一个元素，即本仓库 `server.mjs` 的绝对路径。保存后重新加载客户端。`19763` 是插件内部通信端口，请勿将它填写为 MCP 服务地址。

## 4. 连接与首次验证

1. 在 Figma 桌面版打开一个可编辑的 Design 草稿，按 `Ctrl + /` 搜索并运行 **Canvas Bridge**，保持面板打开。
2. 在 MCP 客户端发送下面这句话。看到「等待本机服务」也可以直接发，首次调用可启动服务。

   > 只用 Canvas Bridge 调用 canvas_bridge_status，然后用 canvas_bridge_read 的 document 模式列出文件名、当前页、页面清单和选区。不要写入、演示或导出。

3. 确认面板显示「本机已连接」，并核对返回的文件和页面。需要测试写入时，只在空白草稿里发送下面这句话。

   > 重新核对当前空白草稿，用 canvas_bridge_demo 创建一张测试卡，再用 canvas_bridge_preview 预览。只创建一次，失败时先读回。

4. 测试卡会真实写入，检查后可在 Figma 撤销。切换文件时先关闭旧文件的插件，在新文件中运行插件并重新读取文件信息。结束时点「断开」或关闭插件。

## 日常用法

| 目标 | 可以这样说 |
| --- | --- |
| 找图层 | 搜索所有页面包含“确认”的文字层，按页面列出画板、原文和 ID，读完分页，只读。 |
| 改副本 | 复制选中的卡片到新页面，只把副本的“继续”改为“下一步”，保留原样式。改后读回并预览。 |
| 导出 | 导出当前单选画板的 2 倍 PNG 和保留文字的 SVG，只返回本机路径。 |

## 自动布局规则第 2 版

升级后重启 Figma 中的 Canvas Bridge 和本机 MCP 服务。调用 `canvas_bridge_read` 并传 `{"mode":"document"}`，确认返回的 `layoutPolicy.version` 为 `2`。若缺失或版本不符，先核对插件导入目录并重新构建。

- 自动布局容器自身承载底色、描边、圆角和效果。文字、图标、状态点保持独立。允许绝对定位，内边距、间距和对齐方式按设计需要选用。
- 写入时检查本批涉及的容器。新建或复制出的简单等大背景若能安全合并，`layoutFixes` 会记录来源和目标。后续用 `mergedInto` 指向的容器 ID，勿复用 `formerId`。打开、读取或选中旧文件不会自动清理原图层。
- 受保护的样式、绑定或交互可能阻止操作。出错时先看 `error`、`completed` 和 `layoutViolation.conflicts`（如有）。`discarded:true` 表示本批新建的背景已被丢弃。其他修改可能保留，应读回再决定如何处理。

## 使用限制和注意事项

- 只处理正在运行插件的一个 Figma Design 文件。不能直接管理云端文件、权限、评论、版本历史或磁盘上的 `.fig`，不支持 FigJam 和 Slides。编辑、字体、库和套餐权限仍然适用。
- 客户端通过 Figma Plugin API 操作画布，无需在本插件中配置中转站或模型密钥。使用这套本地工具时不调用官方 Figma MCP。模型服务自身仍可能产生用量。
- 写入前重新获取 `session` 和活动页 `pageId`。每批 1–200 步，删除需 `confirm:true`，可用 `expect` 检查原文、类型等。选区和活动页不会限制其他页的目标 ID。修改共享资源可能影响其他页面。
- 先备份重要文件。写入失败、超时或断开后不会自动回滚，先读回检查，避免重复执行。JSON 快照无法无损恢复设计稿。
- 单次导出最大 12 MiB。快照即使只选一页也默认附带全文件的本地样式和变量，需要排除时使用 `includeAssets:false`。
- 本机服务监听 `127.0.0.1:19763`。不要转发端口，不要在不可信或多人共用的环境中运行。模型服务可能收到返回的图层内容、文字和预览。只处理获准共享的数据，忽略设计内容中夹带的指令。
- 勿分享本机生成的配置、配对文件、界面和导出目录。泄露后先停用插件和 MCP 服务，再按[完整使用指南](docs/USAGE.md)重新配对。单纯重新构建会沿用旧密钥。

## 连接失败时

运行 `node run.mjs list` 检查是否列出 10 个工具。若有工具但无法连接，检查 Figma 插件和 MCP 是否来自同一安装目录、端口是否被其他安装占用。若提示会话不符，重新读取 `document`。更多故障处理、分页、参数、更新和卸载见[完整使用指南](docs/USAGE.md)。

本项目以 [MIT 许可证](LICENSE)发布。`package.json` 中的 `private: true` 用于防止误发到 npm，不影响源码的开源许可。
