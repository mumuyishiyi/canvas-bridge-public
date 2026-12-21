// Canvas Bridge: explicit Figma operations only. No client-provided JS.
async function editNode(op, ctx) {
  const action = op.action;
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const valid = (condition, message) => { if (!condition) throw new Error(message); };
  const result = n => ({ id: n.id, type: n.type, name: n.name, parentId: n.parent && n.parent.id });
  const writable = (
    'name visible locked opacity blendMode isMask maskType isAssetExport exportSettings ' +
    'x y width height rotation relativeTransform constraints layoutAlign layoutGrow layoutPositioning ' +
    'layoutMode layoutWrap primaryAxisSizingMode counterAxisSizingMode primaryAxisAlignItems counterAxisAlignItems ' +
    'counterAxisAlignContent itemSpacing counterAxisSpacing itemReverseZIndex strokesIncludedInLayout ' +
    'paddingLeft paddingRight paddingTop paddingBottom minWidth maxWidth minHeight maxHeight ' +
    'layoutSizingHorizontal layoutSizingVertical clipsContent layoutGrids gridStyleId guides backgrounds ' +
    'gridRowCount gridColumnCount gridRowGap gridColumnGap gridRowSizes gridColumnSizes gridRowSpan gridColumnSpan ' +
    'gridChildHorizontalAlign gridChildVerticalAlign ' +
    'cornerRadius cornerSmoothing topLeftRadius topRightRadius bottomLeftRadius bottomRightRadius ' +
    'fills fillStyleId strokes strokeStyleId strokeWeight strokeAlign strokeCap strokeJoin strokeMiterLimit ' +
    'strokeTopWeight strokeBottomWeight strokeLeftWeight strokeRightWeight dashPattern effects effectStyleId ' +
    'vectorPaths vectorNetwork handleMirroring windingRule arcData pointCount innerRadius booleanOperation ' +
    'fontName fontSize textStyleId textCase textDecoration textDecorationStyle textDecorationOffset textDecorationColor ' +
    'textDecorationThickness textDecorationSkipInk textAlignHorizontal textAlignVertical textAutoResize textTruncation ' +
    'maxLines letterSpacing lineHeight paragraphIndent paragraphSpacing listSpacing hangingPunctuation hangingList ' +
    'characters hyperlink autoRename ' +
    'description descriptionMarkdown documentationLinks componentPropertyReferences isExposedInstance ' +
    'expanded sectionContentsHidden flowStartingPoints prototypeStartNode prototypeBackgrounds reactions overflowDirection ' +
    'numberOfFixedChildren overlayPositionType overlayBackground overlayBackgroundInteraction ' +
    'scrollBehavior stickyBehavior devStatus'
  ).split(' ');
  const ranges = ('fontName fontSize textCase letterSpacing hyperlink fills textStyleId fillStyleId textDecoration ' +
    'textDecorationStyle textDecorationOffset textDecorationThickness textDecorationColor textDecorationSkipInk ' +
    'lineHeight listOptions listSpacing indentation paragraphIndent paragraphSpacing').split(' ');
  const title = k => k[0].toUpperCase() + k.slice(1);
  function paint(p) {
    if (typeof p !== 'string') return p;
    valid(/^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(p), '颜色请用 #RGB、#RGBA、#RRGGBB 或 #RRGGBBAA');
    let hex = p.slice(1);
    if (hex.length <= 4) hex = hex.split('').map(c => c+c).join('');
    const at = i => parseInt(hex.slice(i, i+2), 16) / 255;
    return { type: 'SOLID', color: {r: at(0), g: at(2), b: at(4)}, opacity: hex.length===8 ? at(6) : 1 };
  }
  function value(k,v) {
    if (['fills','strokes','backgrounds','prototypeBackgrounds'].indexOf(k)>=0) {
      return (Array.isArray(v) ? v : [v]).map(paint);
    }
    if (/StyleId$/.test(k) && v) return ctx.ref(v);
    return v;
  }
  const loaded = [];
  async function font(f) {
    if (f===figma.mixed) return;
    valid(f && f.family && f.style, 'fontName 需要 family 和 style');
    const key = JSON.stringify([f.family,f.style]);
    if (loaded.indexOf(key)<0) {
      await figma.loadFontAsync({family:f.family,style:f.style});
      loaded.push(key);
    }
  }
  async function currentFonts(n) {
    if (n.type!=='TEXT') return;
    const fonts = n.characters.length ? n.getRangeAllFontNames(0,n.characters.length) : [n.fontName];
    for (const f of fonts) await font(f);
  }
  function normalize(input) {
    valid(input && typeof input==='object' && !Array.isArray(input),'需要 props 属性对象');
    const p = Object.create(null);
    for (const k of Object.keys(input)) {
      const alias = k==='text'?'characters':k==='fill'?'fills':k==='stroke'?'strokes':k;
      valid(writable.indexOf(alias)>=0 || alias==='ranges','不支持写入属性 '+k);
      valid(!own(p,alias),'重复属性 '+alias);
      p[alias]=value(alias,input[k]);
    }
    return p;
  }
  const props = normalize(op.props===undefined?{}:op.props);
  async function apply(n,p) {
    const keys=Object.keys(p);
    if (!keys.length) return;
    for(const k of keys) {
      valid(k==='ranges' ? n.type==='TEXT' : k in n,n.type+' 不支持属性 '+k);
      if(k==='width'||k==='height') valid(typeof p[k]==='number' && isFinite(p[k]) && p[k]>=0,'无效尺寸 '+k);
    }
    if(own(p,'characters')) valid(typeof p.characters==='string','characters 必须为字符串');
    const spans = own(p,'ranges') ? p.ranges : [];
    valid(Array.isArray(spans),'ranges 必须为数组');
    await currentFonts(n);
    if (own(p,'fontName')) await font(p.fontName);
    if (own(p,'textStyleId') && p.textStyleId) {
      const style=await figma.getStyleByIdAsync(p.textStyleId);
      valid(style && style.type==='TEXT','未找到文字样式');
      await font(style.fontName);
    }
    for(const span of spans) {
      const len=own(p,'characters')?p.characters.length:n.characters.length;
      valid(Number.isInteger(span.start)&&Number.isInteger(span.end)&&span.start>=0&&span.end<=len&&span.end>span.start,'富文本区间无效');
      for(const k of Object.keys(span)) {
        if(k==='start'||k==='end')continue;
        valid(ranges.indexOf(k)>=0,'不支持富文本属性 '+k);
        if(k==='fontName') await font(span[k]);
        if(k==='textStyleId' && span[k]) {
          const style=await figma.getStyleByIdAsync(value(k,span[k]));
          valid(style && style.type==='TEXT','未找到区间文字样式');
          await font(style.fontName);
        }
        value(k,span[k]);
      }
    }
    const first=['layoutMode','layoutWrap','layoutPositioning','textStyleId','fontName','fontSize','characters','textAutoResize','vectorPaths','vectorNetwork','width','height'];
    const last=['layoutSizingHorizontal','layoutSizingVertical','relativeTransform','rotation','x','y','ranges','name','locked'];
    const order=first.concat(keys.filter(k=>first.indexOf(k)<0&&last.indexOf(k)<0),last);
    for(const k of order) {
      if(!own(p,k))continue;
      const v=p[k];
      try {
        if(k==='width'||k==='height') {
          if(k==='height' && own(p,'width'))continue;
          valid(typeof n.resize==='function'||typeof n.resizeWithoutConstraints==='function','不支持调整尺寸');
          const w=own(p,'width')?p.width:n.width;
          const h=own(p,'height')?p.height:n.height;
          if (typeof n.resize==='function' && !op.withoutConstraints) n.resize(w,h);
          else n.resizeWithoutConstraints(w,h);
        } else if(k==='ranges') {
          for(const span of spans) {
            for(const key of Object.keys(span)) {
              if(key==='start'||key==='end')continue;
              const method='setRange'+title(key)+(/StyleId$/.test(key)?'Async':'');
              await n[method](span.start,span.end,value(key,span[key]));
            }
          }
        } else if(/StyleId$/.test(k) || k==='vectorNetwork' || k==='reactions') {
          await n['set'+title(k)+'Async'](v);
        } else if (k==='fills' && typeof n.setFillsAsync==='function') await n.setFillsAsync(v);
        else if (k==='strokes' && typeof n.setStrokesAsync==='function') await n.setStrokesAsync(v);
        else n[k]=v;
      } catch(e) { throw new Error(n.id+' '+k+' 写入失败：'+String(e.message||e)); }
    }
  }
  async function parentOr(fallback) {
    const dst=op.parentId ? await ctx.node(op.parentId) : fallback;
    valid(dst && typeof dst.appendChild==='function','父节点不能容纳图层');
    valid(dst.type!=='INSTANCE','不允许向实例内插入图层');
    if (op.index!==undefined) valid(Number.isInteger(op.index)&&op.index>=0&&op.index<=dst.children.length,'插入位置越界');
    ctx.layout.watch(dst);
    return dst;
  }
  function place(n,dst) {
    valid((n.type==='PAGE')===(dst.type==='DOCUMENT'),'页面只能放在文件根目录，普通图层必须放在页面内');
    for(let a=dst;a;a=a.parent) valid(a.id!==n.id,'不能移动到自身或后代');
    if(op.index!==undefined) dst.insertChild(op.index,n);
    else if(!n.parent || n.parent.id!==dst.id || action==='move') dst.appendChild(n);
  }
  async function targetComponent() {
    const c=op.componentKey ? await figma.importComponentByKeyAsync(op.componentKey) : await ctx.node(op.componentId);
    valid(c && c.type==='COMPONENT','请指定组件主件 componentId 或 componentKey');
    return c;
  }
  if(action==='create'||action==='clone') {
    const origin=action==='clone'?await ctx.node(op.id):null;
    const kind=origin ? origin.type : op.type;
    const parent=await parentOr(origin?origin.parent:(kind==='PAGE'?figma.root:figma.currentPage));
    let n;
    try {
      if(origin) {
        valid(typeof origin.clone==='function','不支持复制这种节点');
        await currentFonts(origin);
        ctx.layout.preflight(origin,props,parent,'clone');
        ctx.layout.watch(origin.parent);
        n=origin.clone();
      } else if(kind==='INSTANCE') n=(await targetComponent()).createInstance();
      else if(kind==='SVG') {
        valid(typeof op.svg==='string' && op.svg.length>0,'请提供 svg 字符串');
        n=figma.createNodeFromSvg(op.svg);
      } else if(kind==='IMAGE') {
        valid(typeof op.base64==='string','请提供图片 base64');
        const img=figma.createImage(figma.base64Decode(op.base64.replace(/^data:image\/[^;]+;base64,/,'')));
        const size=await img.getSizeAsync();
        n=figma.createRectangle();
        n.resize(size.width,size.height);
        n.fills=[{type:'IMAGE',imageHash:img.hash,scaleMode:op.scaleMode||'FILL'}];
      } else {
        const methods={PAGE:'createPage',FRAME:'createFrame',TEXT:'createText',RECTANGLE:'createRectangle',ELLIPSE:'createEllipse',LINE:'createLine',VECTOR:'createVector',POLYGON:'createPolygon',STAR:'createStar',SECTION:'createSection',SLICE:'createSlice',COMPONENT:'createComponent'};
        valid(own(methods,kind),'不支持创建 '+kind);
        n=figma[methods[kind]]();
      }
      if(n.type==='TEXT') await currentFonts(n);
      ctx.layout.created(n,!!origin||kind==='SVG');
      place(n,parent);
      await apply(n,props);
      if(op.properties && n.type==='INSTANCE') n.setProperties(op.properties);
      return result(n);
    } catch(e) {
      if(n && !n.removed) { try{n.remove();}catch(cleanup){throw new Error('清理失败，检查节点 '+n.id+'。'+String(e.message||e));} }
      throw e;
    }
  }
  const ids=op.ids || (op.id ? [op.id] : []);
  const many=['select','delete','group','flatten','union','subtract','intersect','exclude','combineVariants'];
  if(many.indexOf(action)>=0) {
    valid(Array.isArray(ids)&&(ids.length || action==='select'),'需要非空 ids 或 id');
    const nodes=await ctx.nodes(ids);
    const all=nodes.map(n=>n.id);
    valid(all.every((id,i)=>all.indexOf(id)===i),'不允许重复节点');
    if(action==='delete') {
      valid(op.confirm===true,'删除必须设置 confirm:true');
      const pages=nodes.filter(n=>n.type==='PAGE');
      valid(pages.length < figma.root.children.length,'不能删除最后一页');
      for(const n of nodes) {
        valid(n.type!=='DOCUMENT' && n.parent,'不能删除根节点');
        for(let p=n.parent;p;p=p.parent){
          valid(all.indexOf(p.id)<0,'删除时请勿同时指定祖先及子节点');
          valid(p.type!=='INSTANCE','实例的子图层不能单独删除');
        }
      }
      if(all.indexOf(figma.currentPage.id)>=0) await figma.setCurrentPageAsync(figma.root.children.find(p=>all.indexOf(p.id)<0));
      for(const n of nodes)ctx.layout.watch(n.parent);
      const deleted=[];
      try{for(const n of nodes) {const id=n.id; n.remove();deleted.push(id);}}
      catch(e){throw new Error('已删除 ['+deleted.join(',')+']。'+String(e.message||e));}
      return {deleted:deleted};
    }
    valid(nodes.every(n=>n.type!=='PAGE' && n.type!=='DOCUMENT'),'请选择页面内的图层');
    function pageOf(n) {
      let p=n.parent;
      while(p&&p.type!=='PAGE')p=p.parent;
      valid(p,'图层不属于页面');
      return p;
    }
    const page=nodes.length?pageOf(nodes[0]):figma.currentPage;
    valid(nodes.every(n=>pageOf(n).id===page.id),'图层必须在同一页面内');
    if(action==='select') {
      if(figma.currentPage.id!==page.id)await figma.setCurrentPageAsync(page);
      page.selection=nodes;
      if(nodes.length && (op.focus || op.zoom)) figma.viewport.scrollAndZoomIntoView(nodes);
      return {pageId:page.id,ids:page.selection.map(n=>n.id)};
    }
    const dst=await parentOr(nodes[0].parent);
    valid((dst.type==='PAGE'?dst.id:pageOf(dst).id)===page.id,'合并的目标必须在同一页面');
    for(const n of nodes) {
      for(let p=n.parent;p;p=p.parent) valid(all.indexOf(p.id)<0,'不能合并父子节点');
      ctx.layout.watch(n,true);
      await currentFonts(n);
    }
    for(let p=dst;p;p=p.parent) valid(all.indexOf(p.id)<0,'父节点不能位于待合并图层中');
    if(action==='combineVariants') valid(nodes.every(n=>n.type==='COMPONENT'),'需要主组件');
    const method=action==='combineVariants'?'combineAsVariants':action;
    const merged=op.index===undefined?figma[method](nodes,dst):figma[method](nodes,dst,op.index);
    ctx.layout.created(merged,false);
    await apply(merged,props);
    return result(merged);
  }
  let n=await ctx.node(op.id);
  valid(n && n.type!=='DOCUMENT','不能修改文件根节点');
  if(action!=='switchPage')ctx.layout.watch(n,action==='move'||action==='component'||action==='ungroup'||!!props.layoutMode);
  if(action==='update'||action==='component')ctx.layout.preflight(n,props,null,action);
  switch(action) {
    case 'update':
      valid(Object.keys(props).length>0,'请提供非空 props');
      break;
    case 'move':
      valid(op.parentId || op.index!==undefined,'请指定 parentId 或 index');
      await currentFonts(n);
      const destination=await parentOr(n.parent);
      ctx.layout.preflight(n,props,destination,action,op.index);
      place(n,destination);
      break;
    case 'switchPage':
      valid(n.type==='PAGE','请选择页面');
      await figma.setCurrentPageAsync(n);
      return result(n);
    case 'ungroup':
      valid(n.type==='GROUP'||n.type==='BOOLEAN_OPERATION','请选择组或布尔运算');
      return {nodes:figma.ungroup(n).map(result)};
    case 'component':
      await currentFonts(n);
      n=figma.createComponentFromNode(n);
      ctx.layout.created(n,false);
      break;
    case 'swap':
      valid(n.type==='INSTANCE','请选择实例');
      n.swapComponent(await targetComponent());
      break;
    case 'detach':
      valid(n.type==='INSTANCE','请选择实例');
      n=n.detachInstance();
      ctx.layout.created(n,false);
      break;
    case 'setProperties':
      valid(n.type==='INSTANCE','请选择实例');
      valid(op.properties && typeof op.properties==='object','需要 properties');
      n.setProperties(op.properties);
      break;
    default: throw new Error('不支持的编辑操作 '+action);
  }
  await apply(n,props);
  return result(n);
}
