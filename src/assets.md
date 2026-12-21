# 样式、变量和组件资源

读取参数 `mode` 可选 `styles`、`variables` 或 `components`。可传 `id`、`query`（名称包含）、`type`、`offset` 和 `limit`（默认 30，最多 100）。结果含 `items`、`total`、`nextOffset`。后者为 null 表示已读完。变量模式同时列出 COLLECTION 和 VARIABLE，可按 `collectionId` 筛选。组件模式会加载所有页面，可传 `pageId` 缩小范围。

## 写入

每个操作对象使用下表中的 `action`。删除类操作必须显式提供 `confirm: true`。变量、样式、集合的修改与删除以本地资源为限。模式和导入功能受 Figma 账号及库权限约束。

| 操作 | 参数 |
|---|---|
| styleCreate、styleUpdate、styleDelete | 新建传 name、type（PAINT / TEXT / EFFECT / GRID），更新和删除传 id。props 使用原生字段，可放 paints、fontName、fontSize、effects、layoutGrids 等 |
| styleBind | id 为图层 ID，field 为 fill / stroke / text / effect / grid，styleId 设 null 解绑 |
| collectionCreate、collectionUpdate、collectionDelete | 新建传 name，可传 modeName 命名默认模式。更新和删除传 id。props 可含 name、hiddenFromPublishing |
| collectionAddMode、collectionRenameMode、collectionDeleteMode | id 为集合 ID。新增和改名传 name，改名和删除用 modeId 指定已有模式。新增返回 modeId |
| collectionBind | id 为节点 ID，collectionId 指向集合。modeId 为模式 ID 或名称，null 清除显式模式 |
| variableCreate、variableUpdate、variableDelete | 新建传 name、collectionId、type（COLOR / FLOAT / BOOLEAN / STRING）。更新和删除传 id。value 可搭配 modeId，默认写入默认模式。valuesByMode 支持按模式 ID 或名称批量赋值。props 可含 description、scopes、codeSyntax、hiddenFromPublishing、name |
| variableBind | id 为图层 ID，绑定样式时改传 styleId。variableId 设 null 解绑。field 为原生可绑定字段，或 fills / strokes / paints / effects / layoutGrids。数组属性的 index 默认为 0，效果和网格可传 subfield |
| componentPropCreate | id 为组件或组件集 ID，传 name、type、defaultValue 及可选 options。返回 id 是带唯一后缀的属性名 |
| componentPropUpdate、componentPropDelete | id 为组件或组件集 ID，property 为带后缀的属性名。更新使用 props 中的 name、defaultValue、preferredValues |
| componentPropBind | id 为组件内部的子图层，field 为 visible / characters / mainComponent，property 为带后缀的属性名，null 表示解除 |
| importComponent、importComponentSet、importStyle、importVariable | key 为已发布且当前账号有权访问的资源键 |

## 操作示例

以下为独立操作。替换示例 ID 后使用。颜色变量接受 #RRGGBB、#RRGGBBAA 或原生颜色值。变量别名可传 `{"type":"VARIABLE_ALIAS","id":"源变量ID"}`。

```json
[
  {"action":"collectionCreate","name":"主题","modeName":"日间"},
  {"action":"variableCreate","name":"主色","type":"COLOR","collectionId":"集合ID","value":"#2673FF"},
  {"action":"variableBind","id":"矩形ID","field":"fills","variableId":"主色变量ID"},
  {"action":"styleCreate","name":"正文","type":"TEXT","props":{"fontName":{"family":"Inter","style":"Regular"},"fontSize":16}},
  {"action":"styleBind","id":"文字图层ID","field":"text","styleId":"样式ID"},
  {"action":"componentPropCreate","id":"组件ID","name":"标题","type":"TEXT","defaultValue":"确认"},
  {"action":"componentPropBind","id":"组件内文字图层ID","field":"characters","property":"组件属性完整名称"}
]
```
