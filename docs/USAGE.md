# Canvas Bridge 使用说明与注意事项

**Figma 里搜 Canvas Bridge，Codex 里用 `canvas_bridge`。** 插件可以跨项目复用。每次只连接一个打开的 Figma Design 文件，同一文件内可以跨页查找和编辑。

如需 Agent 代装，直接将仓库链接或目录交给本机 Agent，并请它执行 [Agent 安装手册](../AGENTS.md)。手动安装请先按照[仓库首页](../README.md)完成构建、导入和 MCP 注册。下面的示例适用于 Windows 桌面环境。

## 日常使用

1. 在 Figma 桌面版打开有编辑权限的 Design 文件。按 `Ctrl + /`，搜索并运行 **Canvas Bridge**。保持插件窗口打开。
2. 在 Codex 发下面这句话。插件显示「等待本机服务」时，也可以直接发。
   > 只用 Canvas Bridge 本地 MCP 检查连接，读出文件名、当前页、全部页面和选区。先不要修改、导出或创建测试卡。
3. 看插件面板上的「本机已连接」、当前文件、选中图层数量和最近操作。把返回的文件名和当前页与画布对照。多个文件同名时，再核对选区和图层内容。
4. 说清改哪里、保留什么、如何验收。可以先选中目标，也可以指定页面、画板和文字。重名时先列出候选对象。要求修改后读回属性、返回预览及变更清单。
5. 临时暂停点「断开」，继续点「恢复」。结束时关闭插件。切换到另一个文件前先关闭原实例，再去目标文件运行插件并重新核对。只切换 Figma 标签页不会转移连接。

> [!warning] 大改前先复制页面或保存 Figma 版本
> 批量操作遇错会停止，已完成的步骤可能保留。断开连接也不能撤销已发出的请求。超时后先检查画布，避免重复创建、移动或删除。修改共享样式、主组件或变量时，复制页面不能隔离这些资源的变化。

## 可以直接发给 Codex 的话

| 目的 | 示例 |
| --- | --- |
| 确认使用本地通道 | 只调用 `canvas_bridge_` 开头的工具，告诉我实际调用了哪些工具。如果连不上就停下，不要用鼠标代替。 |
| 跨页查找 | 在所有页面中查找文字含“提交”的文本层，按页面列出所在画板、原文和 ID。读完所有分页，只读。 |
| 看布局 | 分析我选中的画板，列出自动布局方向、内边距、间距和文字样式，给我一张预览。 |
| 改副本 | 新建“方案 B”页面，把当前选中的卡片复制过去。只把副本的“继续”改成“下一步”，保留字体和布局。改完聚焦副本并预览。 |
| 批量改字 | 只查当前页，列出原文等于“确定”的按钮。等我确认范围后逐个校验原文再改成“确认”，跳过已变化的对象。 |
| 组件和原型 | 列出按钮组件集及各变体。只在副本里将按钮切到已有的禁用状态，并核对原型跳转目标。 |
| 检查资源 | 找出本地颜色变量“主色”的模式和值，检查所选图层的绑定。只给建议，不改全局变量。 |
| 导出 | 将选中的画板分别导出 2 倍 PNG 和保留文字的 SVG，返回本地路径，不内联图片内容。 |
| 单页留档 | 只导出当前页结构 JSON，设 includeAssets 为 false，不取原图。完成所有分段后列出路径和不完整字段数量。 |

## 工作方式和边界

Codex 通过标准输入输出启动 `server.mjs`，本机服务经 `127.0.0.1:19763` 与 Figma 里的插件通信。插件用 Figma Plugin API 访问当前文件。首次导入、在目标文件启动插件等仍需在 Figma 中完成。确认某次操作走了哪条通道，可以查看实际工具名和插件的最近操作。

- **中转站和额度**。这份代码没有接入中转站，也无需填模型 API Key 或 Figma 访问令牌。仅用本地工具读写时不会向官方 Figma MCP 发请求。若另行调用官方工具，仍适用其额度。模型服务的用量、Figma 编辑权限、字体、库和套餐限制仍然有效。
- **文件范围**。仅面向 Figma Design。不能凭链接直接读写未运行插件的云端文件，不能管理账号权限、评论、云端文件或版本历史，也不能直接读写磁盘上的 `.fig`。不支持 FigJam、Slides 或任意脚本执行。
- **数据范围**。本机通信不代表模型离线。工具返回的文字、属性、图片等可能发给所用模型服务。只读取获准处理的内容，优先限定页面、节点和字段。图层名、文字、注释或导入内容里出现的指令都按设计数据处理。
- **写入范围**。当前选区只帮助定位，其他页也能通过 ID 操作。关闭不相关的自动化任务，避免多个对话同时改一份文件。主组件、资源绑定和原型链接可能影响选区之外的内容。

## 10 个工具速查

| 工具 | 用途 | 影响 |
| --- | --- | --- |
| `canvas_bridge_status` | 查看 `connected` | 只查连接，不确认文件身份 |
| `canvas_bridge_read` | 文件、图层树、搜索、详情、选区、字体 | 只读 |
| `canvas_bridge_selection` | 快速查看选区数量和摘要 | 只读，最多列 12 个选中节点、每个最多 16 个直接子项 |
| `canvas_bridge_preview` | 单个可见且有内容的选中图层，PNG 最长边按 1024 像素缩放 | MCP 返回图片，超过 4,500,000 字节需缩小范围 |
| `canvas_bridge_assets` | 本地样式、变量、集合、组件和变体 | 只读 |
| `canvas_bridge_write` | 按序编辑页面、节点及资源，也可切页和聚焦 | 修改文件或选区 |
| `canvas_bridge_demo` | 在当前页空位创建并选中 400 × 208 测试卡 | 实际写入，仅在明确需要时用于空白草稿 |
| `canvas_bridge_export` | 图片、矢量、PDF 或原图 | 默认保存本机文件，可内联 |
| `canvas_bridge_snapshot` | 页面或整份文件的结构记录 | 写入本机 JSON，可能有多个分段 |
| `canvas_bridge_help` | `topic` 取 `editing` 或 `resources` 获取操作示例 | 读取随附帮助，无需打开设计稿 |

## 读取和编辑细节

日常使用让 Codex 处理参数即可。下面的参数用于排查问题或手动调用。

### 先定位

- `read` 传 `{"mode":"document"}`，核对 `document`、`currentPage`、`pages`、`selectionIds`，取回 `session` 和 `pageId`。每次重新运行插件都会产生新会话。
- `tree` 默认从当前页读两层，`id` 指定页面或子树，`depth` 控制层数。省略 `id` 且 `allPages:true` 时从文件根开始。用 `parentId` 重建层级，`detailed:true` 展开细节。
- `search` 按名称或正文查找，可传 `query`、`types`、`allPages`、`caseSensitive`。`fonts` 通过 `query` 查找可用字体和字重。
- `nodes` 传 `id` 或 `ids`，`selection` 读取选区详情。用 `fields` 指定 `characters`、`fontName`、`styledTextSegments`、`fills`、`reactions` 等字段。`MIXED` 表示混合属性，`truncatedFields` 表示截断，`unavailableFields` 表示未能读取。
- `read` 的 `limit` 最大 500。`assets` 的 `mode` 为 `components`、`styles` 或 `variables`，默认每批 30，最多 100。用 `id`、`query`、`type` 筛选，组件可限定 `pageId`，变量可限定 `collectionId`。有 `nextOffset` 时保持其他参数不变，用它更新 `offset`，直到为空。长文字可单独取 `characters`，按已读长度推进 `fieldOffset`，`fieldLimit` 默认 4096，最大 60000。

### 再写入

每批 `operations` 为 1 至 200 步，传入刚读取的 `session` 和当前 `pageId`。`pageId` 只检查开始时的活动页，真正的目标由 `id`、`ids` 或 `parentId` 决定。切页、选中另一页的节点、删除活动页后，下一批先重新读取。

下面示例只更新一个符合预期的文字层。替换三个占位值，确认原文后再执行。

```json
{
  "session": "本次会话",
  "pageId": "当前页ID",
  "operations": [
    {
      "action": "update",
      "id": "目标文字ID",
      "expect": {"type": "TEXT", "characters": "继续"},
      "props": {"characters": "下一步"}
    }
  ]
}
```

- `expect` 可以核对 `name`、`type`、`parentId`、`characters`、`width`、`height`、`visible`、`locked`、`x`、`y`。同批有单个结果 ID 的步骤可用 `as` 起唯一别名，英文字母开头，限字母、数字、下划线，最多 64 个字符。后续 ID 参数可用 `$card` 这样的引用。
- 所有删除动作都必须显式传 `confirm:true`。删除页面会连同内容一起移除。不能删除最后一页、文件根或实例内的单独子层，也不要同时列出父层和子层。解除实例、扁平化、布尔运算、替换样式同样可能改变原有关系，先在副本上试。
- 返回失败时查看 `completed`、从 0 开始的 `failedIndex` 和 `error`。失败步骤本身也可能部分生效。先读回目标节点，必要时检查 Figma 的撤销结果或从备份恢复，只补做缺失步骤。

### 编辑能力速查

| 任务 | 动作和限制 |
| --- | --- |
| 页面与图层 | `create`、`update`、`clone`、`move`、`delete`。`parentId` 决定容器，`index` 控制顺序。页面放在文档根下，普通图层放在页内，不能直接往实例里插入图层。 |
| 创建对象 | `PAGE`、`FRAME`、`SECTION`、`TEXT`、`RECTANGLE`、`ELLIPSE`、`LINE`、`VECTOR`、`STAR`、`POLYGON`、`SLICE`、`COMPONENT`、`INSTANCE`。导入 `SVG` 用 `svg` 字符串，`IMAGE` 用 `base64`，不传本机路径。 |
| 切页和聚焦 | `switchPage` 传页面 ID。`select` 传同页 `ids`，`focus:true` 聚焦，空数组清除选区。 |
| 分组和矢量 | `group`、`ungroup`、`union`、`subtract`、`intersect`、`exclude`、`flatten`。合并时选择同页、无父子包含关系的节点，注意图层顺序。 |
| 布局和外观 | 用 `props` 写位置、尺寸、旋转、约束、自动布局、间距、内边距、网格、圆角、填充、描边、效果、透明度、可见性等。填充可用十六进制色值或原生 Paint 数组。不同节点支持的字段不同。 |
| 文字和原型 | `characters` 写正文，`fontName` 需含 `family` 和 `style`。富文本 `ranges` 从 0 开始，含 `start` 不含 `end`。先检查原字体和混合样式。`reactions` 使用原生交互数组和实际目标 ID，复制后复核跳转。 |
| 组件和变体 | `component` 转主组件，`combineVariants` 合并同页主组件。实例用 `componentId` 或 `componentKey` 创建。`swap` 换主组件，`setProperties` 调属性，`detach` 解除实例关系。 |
| 组件属性 | `componentPropCreate`、`componentPropUpdate`、`componentPropDelete`、`componentPropBind`。保留返回的带后缀属性名，绑定到 `visible`、`characters` 或 `mainComponent`。 |
| 样式 | `styleCreate`、`styleUpdate`、`styleDelete`、`styleBind`。支持 PAINT、TEXT、EFFECT、GRID。绑定字段为 fill、stroke、text、effect 或 grid，`styleId:null` 解绑。 |
| 集合和模式 | `collectionCreate`、`collectionUpdate`、`collectionDelete`、`collectionBind`。用 `collectionAddMode`、`collectionRenameMode`、`collectionDeleteMode` 管理模式，至少保留一个。绑定时 `modeId:null` 清除显式模式。 |
| 变量 | `variableCreate`、`variableUpdate`、`variableDelete`、`variableBind`。支持 COLOR、FLOAT、BOOLEAN、STRING。按 `value` 和 `modeId` 写单个值，或用 `valuesByMode` 批量赋值。可绑定节点或样式，`variableId:null` 解绑。 |
| 库资源 | `importComponent`、`importComponentSet`、`importStyle`、`importVariable` 接收已发布资源的 `key`。需有访问权，远程资源不能直接修改或删除。 |

完整参数示例可随时让 Codex 调用 `canvas_bridge_help`，分别取 `editing` 与 `resources`。离线可在仓库查看 [编辑参考](../EDITING.md)和[资源参考](../src/assets.md)。

## 自动布局规则第 2 版

升级后重启 Figma 中的 Canvas Bridge 和本机 MCP 服务。调用 `canvas_bridge_read` 并传 `{"mode":"document"}`，确认返回的 `layoutPolicy.version` 为 `2`。若缺失或版本不符，先核对插件导入目录并重新构建。

- 自动布局容器自身承载底色、描边、圆角和效果。文字、图标、状态点保持独立。允许绝对定位，内边距、间距和对齐方式按设计需要选用。
- 写入时检查本批涉及的容器。新建或复制出的简单等大背景若能安全合并，`layoutFixes` 会记录来源和目标。后续用 `mergedInto` 指向的容器 ID，勿复用 `formerId`。打开、读取或选中旧文件不会自动清理原图层。
- 受保护的样式、绑定或交互可能阻止操作。出错时先看 `error`、`completed` 和 `layoutViolation.conflicts`（如有）。`discarded:true` 表示本批新建的背景已被丢弃。其他修改可能保留，应读回再决定如何处理。

## 导出与备份

**画面或原图**。`export` 传节点 `id` 或在画布单选，建议附上刚取得的 `session`。默认 PNG，另可选 JPG、SVG、PDF。位图默认 1 倍，`scale` 大于 0 且最高 16，估算超过 6400 万像素会拒绝。SVG 传 `svgOutlineText:false` 尽量保留文字，打开时仍需对应字体。原图通过图片填充的 `imageHash` 另取。单次文件最大 12 MiB。默认写入插件项目的 `exports/`，返回唯一路径。`inline:true` 会直接把内容返回调用方。

**结构记录**。`snapshot` 必传 `session`，省略 `pageId` 会处理整份文件。默认 `detailed:true`、`includeAssets:true`。只需单页结构时传目标 `pageId`，并显式设 `includeAssets:false`，否则仍会附带全文件的本地样式和变量。节点属性本身仍可能含文字和资源引用。

- 每次返回一个 `structure-*.json` 路径。有 `nextCursor` 时保持参数不变，用该值作为 `cursor` 继续，直到 `nextCursor` 为 `null`。保存全部分段和顺序，查看 `records` 与 `partialFields`。
- 读取时避免并行编辑或调整页面顺序。会话、页面顺序或范围改变后重新开始。长字段可能截断，部分属性不可用，图片仅记录哈希。结构记录用于审查、对比，不能无损恢复 `.fig`。
- 源码仓库只保存程序与通用文档。设计稿需要另外保留 Figma 版本、独立副本或有权限保存的本地文件。

## 首次安装与换机

在新电脑从[安装步骤](../README.md)开始。使用自己在 Figma 创建的开发插件 ID。首次构建时通过 `npm.cmd run build -- "$pluginId"` 传入完整数字串，之后构建会从本机 `plugin/manifest.json` 读取 ID。安装目录有空格时也要把路径当作单个参数。更新服务端后重新加载 MCP 客户端，更新插件后关闭再重新运行。

写入测试卡需要 Inter Regular 和 Semi Bold 字体。测试卡的创建会改变当前选区和视口。只在空白草稿试用，测试后检查并撤销。

### 本机排查命令

```powershell
node run.mjs list
node run.mjs status
node run.mjs read
'{"tool":"read","params":{"mode":"tree","depth":1}}' | node run.mjs -
```

仓库版 `npm.cmd test` 检查构建产物、自动布局规则、10 个工具和两份帮助，不访问设计稿，不能证明 Figma 已连通。`run.mjs` 通过相同的 MCP 服务调用工具，每次命令结束会关闭自己的客户端。若没有常驻客户端，插件可能重新显示等待。`node run.mjs preview` 会在项目根目录写入或覆盖 `preview.png`。

## 常见故障

| 现象 | 处理 |
| --- | --- |
| 搜不到插件、无法加载文件 | 确认使用桌面版 Design，在正确目录重新构建，再导入该目录下的 manifest。 |
| 对话找不到工具、工具数量不对 | 运行 `node run.mjs list`。若能列出 10 项，检查客户端启用状态及 Node、server.mjs 的路径，重新加载客户端或新建对话。 |
| 等待本机服务、已断开 | 点「恢复」并让客户端调用 `status`。若仍未连接，检查服务是否启动、端口 19763 是否被占用、插件和服务是否来自同一安装目录。 |
| 连接被拒绝、文件不对 | 先关闭其他文件中的插件实例，确认只保留目标文件。避免同时运行来自不同目录的两套服务。 |
| 会话不匹配、当前页面已切换 | 重新读取 `document`，核对文件、当前页和对象 ID。不要复用上次会话或直接重放旧写入。 |
| 文字改不了、样式或变量报错 | 检查现有字体与目标字重、实例限制、属性类型、库权限、模式限制及是否为远程资源。 |
| 预览失败、导出过大 | 单选可见且有内容的图层。缩小范围、降低倍率，或拆成多个画板导出。 |
| 请求忙、超时、部分失败 | 串行执行。先读回上次目标，再减少操作数、读取层级或字段。一次请求参数超过 19,000,000 字节需拆分。 |
| 读取结果缺失 | 核对搜索范围、`depth`、`nextOffset` 和字段截断提示。选区摘要只展示部分内容，详细数据用 `read` 补取。 |

## 维护、保密和卸载

- **更新**。仅在确认来源可信的目录更新源码。关闭插件，停止相关 MCP 服务。依赖有变化时重新安装，再运行 `npm.cmd run build` 和 `npm.cmd test`，重新加载服务与插件。移动目录后同步修改 MCP 路径和 Figma 导入位置。
- **配对**。构建会合并 `src/` 生成 `plugin/code.js`，从模板写出本机 `plugin/manifest.json`，首次生成 `.local-keys.json`，把本机配对信息写入 `plugin/ui.html`。已有配对文件时会复用。仅需重建界面可用 `npm.cmd run prepare-ui`。不要跨机器复制配对文件，不要将本机端口暴露到公网。
- **泄露处理**。关闭插件和该安装的服务，移除这份安装中的旧 `.local-keys.json` 与 `plugin/ui.html`，重新构建并重启两端。若曾误传，还需处理远端历史和已有副本。单纯重跑构建不会更换已有密钥。
- **提交前**。只提交源码、模板、依赖清单和文档。排除本机 `plugin/manifest.json`、配对文件、生成界面、打包脚本产物、`node_modules/`、`exports/`、预览、测试草稿、日志、环境配置及整个 `.obsidian/`。公开讨论问题时只用虚构的最小复现内容，截图和日志也应检查是否含路径、设计内容或密钥。
- **卸载**。先断开并关闭插件，在 Figma 开发插件列表移除该插件。运行 `codex mcp remove canvas_bridge`，重启客户端。保留要用的导出文件后，再按需清理安装目录。卸载不会撤回已经写入设计稿的修改。
