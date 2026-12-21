// Canvas Bridge: paged reads. Never return plugin proxies or eagerly load the entire file.
async function readFileData(p,ctx) {
  const mode=p.mode || 'document', page=figma.currentPage;
  const summary=n=>({id:n.id,name:n.name,type:n.type});
  const out={document:figma.root.name,currentPage:summary(page),mode:mode,nextOffset:null};
  function int(value,fallback,min,max){
    if(value===undefined)return fallback;
    if(!Number.isInteger(value)||value<min||value>max)throw Error('需要 '+min+' 到 '+max+' 之间的整数');
    return value;
  }
  const offset=int(p.offset,0,0,2147483647);
  const limit=Math.min(int(p.limit,mode==='nodes'||mode==='selection'?12:100,1,1000000),500);
  if(mode==='document'){
    out.layoutPolicy=layoutPolicy;
    out.pages=figma.root.children.map(summary);
    out.selectionIds=page.selection.map(n=>n.id);
    return out;
  }
  const normalize=v=>p.caseSensitive?String(v):String(v).toLowerCase();
  const query=normalize(p.query||'');
  if(mode==='fonts'){
    const fonts=(await figma.listAvailableFontsAsync()).map(f=>f.fontName)
      .filter(f=>normalize(f.family+' '+f.style).indexOf(query)!==-1);
    out.fonts=fonts.slice(offset,offset+limit);
    out.total=fonts.length;
    if(offset+limit<fonts.length)out.nextOffset=offset+limit;
    return out;
  }
  const basic='visible locked x y width height rotation opacity absoluteBoundingBox';
  const detailed=basic+' vectorNetwork descriptionMarkdown documentationLinks absoluteRenderBounds relativeTransform absoluteTransform constraints blendMode isMask maskType fills strokes strokeWeight strokeTopWeight strokeRightWeight strokeBottomWeight strokeLeftWeight strokeAlign strokeJoin strokeCap strokeMiterLimit dashPattern effects fillStyleId strokeStyleId effectStyleId gridStyleId textStyleId cornerRadius topLeftRadius topRightRadius bottomLeftRadius bottomRightRadius cornerSmoothing arcData pointCount innerRadius vectorPaths booleanOperation layoutMode layoutWrap layoutAlign layoutGrow layoutPositioning layoutSizingHorizontal layoutSizingVertical primaryAxisAlignItems counterAxisAlignItems primaryAxisSizingMode counterAxisSizingMode counterAxisAlignContent itemSpacing counterAxisSpacing paddingLeft paddingRight paddingTop paddingBottom itemReverseZIndex strokesIncludedInLayout clipsContent minWidth maxWidth minHeight maxHeight gridRowCount gridColumnCount gridRowGap gridColumnGap gridRowSizes gridColumnSizes gridRowSpan gridColumnSpan layoutGrids backgrounds backgroundStyleId guides exportSettings characters fontName fontSize fontWeight hasMissingFont textAutoResize textAlignHorizontal textAlignVertical textCase textDecoration textTruncation maxLines paragraphIndent paragraphSpacing letterSpacing lineHeight hyperlink styledTextSegments componentProperties componentPropertyDefinitions componentPropertyReferences variantProperties variantGroupProperties mainComponent description key remote overrides boundVariables explicitVariableModes reactions flowStartingPoints prototypeStartNode overflowDirection scrollBehavior annotations';
  const standard=p.detailed||mode==='nodes'||mode==='selection'?detailed:basic;
  if(p.fields!==undefined&&(!Array.isArray(p.fields)||p.fields.length>256||p.fields.some(f=>typeof f!=='string'||!/^[a-zA-Z][a-zA-Z0-9]*$/.test(f))))throw Error('fields 应为属性名数组');
  const fields=p.fields||standard.split(' ');
  const fieldOffset=int(p.fieldOffset,0,0,2147483647);
  const fieldLimit=int(p.fieldLimit,4096,1,60000);
  const rows=out.nodes=[];
  let matched=0,size=0;
  async function describe(n,level){
    const row=summary(n);
    row.parentId=n.parent?n.parent.id:null;
    if(level!==undefined)row.depth=level;
    if(n.type==='PAGE')await n.loadAsync();
    if('children' in n)row.childCount=n.children.length;
    const cuts=[],failed=[];
    let budget=60000;
    function pure(value,depth,key){
      if(value===figma.mixed&&value!==undefined)return 'MIXED';
      if(value===null||value===undefined||typeof value==='boolean'||typeof value==='number')return value;
      if(typeof value==='function'||typeof value==='symbol')return undefined;
      if(budget<=0||depth>10){cuts.push(key);return undefined;}
      if(typeof value==='string'){
        const start=depth===0&&p.fields&&fields.length===1?fieldOffset:0;
        const end=start+Math.min(budget,fieldLimit);
        if(value.length>end||start>0)cuts.push(key);
        const s=value.slice(start,end);
        budget-=s.length;
        return s;
      }
      budget-=8;
      if(Array.isArray(value)){
        const start=depth===0&&p.fields&&fields.length===1&&key!=='styledTextSegments'?fieldOffset:0;
        const end=Math.min(value.length,start+Math.min(fieldLimit,256));
        const result=[];
        for(let i=start;i<end&&budget>0;i++)result.push(pure(value[i],depth+1,key));
        if(start||result.length<value.length)cuts.push(key);
        return result;
      }
      const result={};
      const names=Object.keys(value);
      for(let i=0;i<names.length;i++){
        if(i>=256||budget<=0){cuts.push(key);break;}
        const k=names[i];
        if(k==='__proto__'||k==='constructor'||k==='prototype')continue;
        budget-=k.length+5;
        result[k]=pure(value[k],depth+1,key);
      }
      return result;
    }
    for(const key of fields){
      if(['id','name','type','parent','parentId','children','selection','constructor','prototype','removed','depth','childCount'].indexOf(key)!==-1)continue;
      if(budget<=0){cuts.push(key);continue;}
      try{
        let val;
        if(key==='mainComponent'&&n.type==='INSTANCE'){
          const component=await n.getMainComponentAsync();
          val=component?summary(component):null;
        }else if(key==='styledTextSegments'&&n.type==='TEXT'){
          const len=n.characters.length;
          const start=Math.min(len,fieldOffset),end=Math.min(len,start+fieldLimit);
          if(start||end<len)cuts.push(key);
          val=end<=start?[]:n.getStyledTextSegments(['fontName','fontSize','fills','textStyleId','fillStyleId','textDecoration','textCase','letterSpacing','lineHeight','hyperlink'],start,end);
        }else if(key==='childIds'){
          if('children' in n)val=n.children.map(c=>c.id);
        }else if(key==='text'&&n.type==='TEXT')val=n.characters;
        else if(key in n)val=n[key];
        if(val!==undefined&&typeof val!=='function')row[key]=pure(val,0,key);
      }catch(e){failed.push(key);}
    }
    if(cuts.length)row.truncatedFields=Array.from(new Set(cuts));
    if(failed.length)row.unavailableFields=failed;
    if(n.type==='TEXT'){
      row.characterCount=n.characters.length;
      if(!p.fields&&(mode==='search'||mode==='tree'))row.text=n.characters.slice(0,200);
    }
    return row;
  }
  async function take(n,level){
    if(matched++<offset)return true;
    if(rows.length>=limit){out.nextOffset=offset+rows.length;return false;}
    const row=await describe(n,level);
    size+=JSON.stringify(row).length;
    if(rows.length&&size>90000){out.nextOffset=offset+rows.length;return false;}
    rows.push(row);
    return true;
  }
  if(mode==='selection'||mode==='nodes'){
    const ids=mode==='selection'?page.selection.map(n=>n.id):(p.ids||(p.id?[p.id]:[]));
    if(!Array.isArray(ids)||(mode==='nodes'&&!ids.length))throw Error('nodes 需要 ids 或 id');
    out.total=ids.length;
    matched=offset;
    for(let i=offset;i<ids.length;i++){
      if(rows.length>=limit){out.nextOffset=i;break;}
      if(!await take(await ctx.node(ids[i])))break;
    }
    return out;
  }
  if(mode!=='tree'&&mode!=='search')throw Error('未知读取模式 '+mode);
  const maxDepth=int(p.depth,mode==='tree'?2:2147483647,0,2147483647);
  const types=p.types;
  if(types!==undefined&&!Array.isArray(types))throw Error('types 应为节点类型数组');
  function matches(n){
    if(mode==='tree')return true;
    if(types&&types.length&&types.indexOf(n.type)===-1)return false;
    return !query||normalize(n.name).indexOf(query)!==-1||(n.type==='TEXT'&&normalize(n.characters).indexOf(query)!==-1);
  }
  const anchor=p.id?await ctx.node(p.id):(p.allPages?figma.root:page);
  out.rootId=anchor.id;
  const stack=[{children:[anchor],i:0}];
  let visited=0;
  while(stack.length){
    const frame=stack[stack.length-1];
    if(frame.i>=frame.children.length){stack.pop();continue;}
    const n=frame.children[frame.i++],level=stack.length-1;
    if(matches(n)&&!await take(n,level))break;
    if(level<maxDepth&&'children' in n){
      if(n.type==='PAGE')await n.loadAsync();
      stack.push({children:n.children,i:0});
    }
    if(++visited%1500===0)await new Promise(resolve=>setTimeout(resolve,0));
  }
  return out;
}

async function exportFileNode(p,ctx){
  let data,mimeType,format,id;
  if(p.imageHash){
    const img=figma.getImageByHash(p.imageHash);
    if(!img)throw Error('当前文件没有此图片');
    data=await img.getBytesAsync();
    format=data[0]===137?'PNG':data[0]===255?'JPG':data[0]===71?'GIF':data[0]===82?'WEBP':'BIN';
  }else{
    const sel=figma.currentPage.selection;
    const n=p.id?await ctx.node(p.id):sel.length===1?sel[0]:null;
    if(!n||typeof n.exportAsync!=='function')throw Error('请提供可导出节点 id 或选中单个可导出图层');
    if(n.type==='PAGE')await n.loadAsync();
    id=n.id;
    format=String(p.format||'PNG').toUpperCase();
    if(format==='JPEG')format='JPG';
    if(['PNG','JPG','SVG','PDF'].indexOf(format)===-1)throw Error('仅支持 PNG、JPG、SVG 和 PDF');
    const settings={format:format,contentsOnly:true};
    if(format==='PNG'||format==='JPG'){
      const scale=p.scale===undefined?1:p.scale;
      if(!Number.isFinite(scale)||scale<=0||scale>16)throw Error('导出倍率应大于 0 且不超过 16');
      const box=n.absoluteRenderBounds||n.absoluteBoundingBox;
      if(box&&box.width*box.height*scale*scale>64000000)throw Error('导出尺寸过大，请降低 scale');
      settings.constraint={type:'SCALE',value:scale};
    }
    if(format==='SVG'&&typeof p.svgOutlineText==='boolean')settings.svgOutlineText=p.svgOutlineText;
    data=await n.exportAsync(settings);
  }
  if(data.length>12*1024*1024)throw Error('导出文件超过 12 MiB，请缩小范围或降低倍率');
  mimeType={PNG:'image/png',JPG:'image/jpeg',GIF:'image/gif',WEBP:'image/webp',SVG:'image/svg+xml',PDF:'application/pdf',BIN:'application/octet-stream'}[format];
  return {id:id,imageHash:p.imageHash,format:format,mimeType:mimeType,bytes:data.length,base64:figma.base64Encode(data)};
}
