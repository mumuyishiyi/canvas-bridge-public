figma.showUI(__html__, {width: 306, height: 206, themeColors: true});

function context() {
  figma.ui.postMessage({type: 'context', document: figma.root.name, count: figma.currentPage.selection.length});
}
figma.on('selectionchange', context);
figma.on('currentpagechange', context);

function describe(node, includeChildren) {
  const info = {
    id: node.id, name: node.name.slice(0, 160), type: node.type,
    width: node.width, height: node.height, x: node.x, y: node.y, visible: node.visible
  };
  if (!node.visible) return info;
  if (node.type === 'TEXT') info.text = node.characters.slice(0, 320);
  if (includeChildren && 'children' in node) {
    const children = node.children;
    info.childCount = children.length;
    info.children = children.slice(0, 16).map(child => describe(child, false));
  }
  return info;
}

function selection() {
  const page = figma.currentPage;
  const nodes = page.selection;
  return {
    document: figma.root.name, page: page.name, count: nodes.length,
    selection: nodes.slice(0, 12).map(node => describe(node, true))
  };
}

async function preview() {
  const nodes = figma.currentPage.selection;
  if (nodes.length !== 1 || !nodes[0].visible) throw new Error('请在 Figma 中选中一个可见图层');
  const node = nodes[0];
  const bounds = node.absoluteRenderBounds || node.absoluteBoundingBox;
  if (!bounds || !bounds.width || !bounds.height) throw new Error('图层没有可导出的内容');
  const png = await node.exportAsync({
    format: 'PNG', contentsOnly: true,
    constraint: {type: 'SCALE', value: Math.min(1, 1024 / Math.max(bounds.width, bounds.height))}
  });
  if (png.length > 4500000) throw new Error('预览图片过大，请选择更小的图层');
  return {base64: figma.base64Encode(png)};
}

function solid(hex) {
  return [{type: 'SOLID', color: {
    r: ((hex >> 16) & 255) / 255, g: ((hex >> 8) & 255) / 255, b: (hex & 255) / 255
  }}];
}

function position(page, w, h) {
  const boxes = page.children.map(n => n.absoluteBoundingBox).filter(Boolean);
  const center = figma.viewport.center;
  const x = Math.round(center.x - w / 2), y = Math.round(center.y - h / 2);
  const candidates = [[x, y]];
  for (const b of boxes) {
    candidates.push([Math.ceil(b.x + b.width + 96), y], [Math.floor(b.x - w - 96), y]);
  }
  candidates.sort((a,b) => Math.abs(a[0] - x) - Math.abs(b[0] - x));
  for (const pt of candidates) {
    if (Math.abs(pt[0]) > 250000 || Math.abs(pt[1]) > 250000) continue;
    if (!boxes.some(b => pt[0] + w + 64 > b.x && pt[0] < b.x + b.width + 64 &&
        pt[1] + h + 64 > b.y && pt[1] < b.y + b.height + 64)) return pt;
  }
  throw new Error('当前视图附近没有安全位置，请切换到空白页面测试');
}

async function demo() {
  const page = figma.currentPage;
  const regular = {family: 'Inter', style: 'Regular'};
  const bold = {family: 'Inter', style: 'Semi Bold'};
  await Promise.all([figma.loadFontAsync(regular), figma.loadFontAsync(bold)]);
  if (page.id !== figma.currentPage.id) throw new Error('页面已切换，请重新尝试');
  const pt = position(page, 400, 208);
  const card = figma.createFrame();
  try {
    card.name = 'Canvas Bridge · Connection test';
    card.resize(400, 208);
    card.x = pt[0]; card.y = pt[1];
    card.fills = solid(0x101d2d);
    card.cornerRadius = 22;
    function place(node, name, x, y, fill) {
      card.appendChild(node);
      node.name = name; node.x = x; node.y = y; node.fills = solid(fill);
      return node;
    }
    function text(str, x, y, size, color, font) {
      const t = place(figma.createText(), str, x, y, color);
      t.fontName = font; t.fontSize = size; t.characters = str;
      return t;
    }
    function rect(name, x, y, w, h, color, radius) {
      const shape = place(figma.createRectangle(), name, x, y, color);
      shape.resize(w, h); shape.cornerRadius = radius;
      return shape;
    }
    text('CANVAS   /   BRIDGE', 28, 26, 11, 0x9eb2cc, bold);
    const badge=place(figma.createFrame(),'Online status',282,20,0x163f40);
    // Geometry of this demo only. Ordinary writes never inherit its settings.
    badge.layoutMode='HORIZONTAL';
    badge.resize(90,26);
    badge.primaryAxisSizingMode='FIXED';
    badge.counterAxisSizingMode='FIXED';
    badge.paddingLeft=badge.paddingRight=17;
    badge.paddingTop=badge.paddingBottom=7;
    badge.primaryAxisAlignItems='MIN';
    badge.counterAxisAlignItems='CENTER';
    badge.itemSpacing=8;
    badge.cornerRadius=13;
    badge.appendChild(rect('Online indicator',0,0,7,7,0x65edc1,3.5));
    badge.appendChild(text('ONLINE',0,0,11,0x81f2c7,bold));
    text('Connected', 26, 72, 38, 0xf6faff, bold);
    text('Your local Figma bridge is ready.', 28, 124, 15, 0xc0ccdd, regular);
    rect('Connection line', 34, 176, 332, 2, 0x325363, 1);
    for (let i = 0; i < 3; i++) {
      rect('Connection point ' + (i+1), 28 + i * 166, 171, 12, 12, 0x60e9c3, 6);
    }
    page.selection = [card];
    figma.viewport.scrollAndZoomIntoView([card]);
    return {id: card.id, name: card.name, page: page.name, width: card.width, height: card.height};
  } catch (error) {
    card.remove();
    throw error;
  }
}
