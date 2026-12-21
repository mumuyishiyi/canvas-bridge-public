// Access local assets through the asynchronous APIs required by dynamic-page.
const cbStyleKeys = 'name description paints effects layoutGrids fontName fontSize textDecoration letterSpacing lineHeight leadingTrim paragraphIndent paragraphSpacing listSpacing hangingPunctuation hangingList textCase'.split(' ');
function cbAssetInfo(obj, kind) {
  if (!obj) throw Error('找不到目标资源');
  const data = {id:obj.id, name:obj.name, type:kind || obj.type};
  let keys = ['remote','key','description','hiddenFromPublishing'];
  if (kind === 'VARIABLE') keys = keys.concat(['variableCollectionId','resolvedType','valuesByMode','scopes','codeSyntax']);
  else if (kind === 'COLLECTION') {
    keys = keys.concat(['modes','defaultModeId','isExtension']);
    data.variableCount = obj.variableIds.length;
  } else if (obj.type === 'COMPONENT' || obj.type === 'COMPONENT_SET') {
    keys = keys.concat(['componentPropertyDefinitions','variantProperties']);
    data.parentId = obj.parent && obj.parent.id;
  } else keys = keys.concat(cbStyleKeys,['boundVariables']);
  for (const k of keys) {
    // Variant children expose definitions only via their parent set.
    try {const value = obj[k]; if (value !== undefined) data[k] = value;} catch (e) {}
  }
  return data;
}
async function readAssets(p,ctx) {
  const rows = [];
  const query = String(p.query || '').toLowerCase();
  function add(list,kind) {
    for (const o of list) {
      if (p.id && o.id !== p.id) continue;
      if (p.type && p.type !== (kind || o.type)) continue;
      if (p.collectionId && o.id !== p.collectionId && o.variableCollectionId !== p.collectionId) continue;
      if (!query || o.name.toLowerCase().includes(query)) rows.push([o,kind]);
    }
  }
  if (p.mode === 'variables') {
    add(await figma.variables.getLocalVariableCollectionsAsync(),'COLLECTION');
    add(await figma.variables.getLocalVariablesAsync(),'VARIABLE');
  } else if (p.mode === 'styles') {
    add(await figma.getLocalPaintStylesAsync());
    add(await figma.getLocalTextStylesAsync());
    add(await figma.getLocalEffectStylesAsync());
    add(await figma.getLocalGridStylesAsync());
  } else if (p.mode === 'components') {
    for(const page of figma.root.children) {
      if (p.pageId && page.id !== p.pageId) continue;
      await page.loadAsync();
      add(page.findAllWithCriteria({types:['COMPONENT','COMPONENT_SET']}).filter(n => !n.remote));
    }
  } else throw Error('未知资源类型');
  const start = Math.max(0,Math.floor(Number(p.offset)||0));
  const limit = Math.max(1,Math.min(100,Math.floor(Number(p.limit)||30)));
  const items = []; let length = 0;
  for(const row of rows.slice(start,start+limit)) {
    const data = cbAssetInfo(row[0],row[1]);
    length += JSON.stringify(data).length;
    if (items.length && length > 64000) break;
    items.push(data);
  }
  const next = start + items.length;
  return {items:items,total:rows.length,nextOffset:next<rows.length ? next : null};
}
async function editAsset(op,ctx) {
  const action = op.action;
  const props = op.props || {};
  const name = op.name === undefined ? props.name : op.name;
  const api = figma.variables;
  const ref = v => {
    if (!v || typeof v !== 'string') throw Error('缺少资源或模式 ID');
    return ctx.ref(v);
  };
  const collection = async id => required(await api.getVariableCollectionByIdAsync(ref(id)));
  const variable = async id => required(await api.getVariableByIdAsync(ref(id)));
  const style = async id => required(await figma.getStyleByIdAsync(ref(id)));
  function required(o) {if (!o) throw Error('找不到指定的资源'); return o;}
  function checkProps(keys) {
    for(const k of Object.keys(props)) if (!keys.includes(k)) throw Error('不支持的资源属性 '+k);
  }
  function modify(o,keys) {
    for(const k of keys) if (props[k] !== undefined && k !== 'name') {
      if (!(k in o)) throw Error('资源没有属性 '+k);
      o[k] = props[k];
    }
    if (name !== undefined) o.name = name;
  }
  function modeId(c,id) {
    const s = id ? ref(id) : c.defaultModeId;
    const m = c.modes.find(v=>v.modeId === s) || c.modes.find(v=>v.name === s);
    if(!m) throw Error('找不到模式 '+s);
    return m.modeId;
  }
  function remove(o) {
    if (o.remote) throw Error('不能删除远程资源');
    const id=o.id, name=o.name;
    o.remove();
    return {id:id,name:name,deleted:true};
  }
  function binding(node){return {id:node.id,name:node.name,field:op.field};}
  async function loadFonts(n) {
    if(n.type !== 'TEXT') return;
    if(n.fontName && n.fontName !== figma.mixed) await figma.loadFontAsync(n.fontName);
    else if(n.characters) for(const f of n.getRangeAllFontNames(0,n.characters.length)) await figma.loadFontAsync(f);
  }
  async function value(v,type) {
    if(v && v.type === 'VARIABLE_ALIAS') return api.createVariableAlias(await variable(v.id));
    if(type==='COLOR' && typeof v==='string' && /^#(?:[a-f0-9]{6}|[a-f0-9]{8})$/i.test(v)) {
      const channel = i=>parseInt(v.slice(i,i+2),16)/255;
      return {r:channel(1),g:channel(3),b:channel(5),a:v.length===9?channel(7):1};
    }
    return v;
  }
  if (action.includes('Delete') && op.confirm!==true) throw Error('删除操作需要 confirm 为 true');
  if (/Create$|AddMode$|RenameMode$/.test(action) && !(typeof name==='string' && name.trim())) throw Error('请提供资源名称 name');
  switch(action) {
    case 'importComponent': return cbAssetInfo(await figma.importComponentByKeyAsync(op.key));
    case 'importComponentSet': return cbAssetInfo(await figma.importComponentSetByKeyAsync(op.key));
    case 'importStyle': return cbAssetInfo(await figma.importStyleByKeyAsync(op.key));
    case 'importVariable': return cbAssetInfo(await api.importVariableByKeyAsync(op.key),'VARIABLE');
    case 'styleBind': {
      const n = await ctx.node(op.id);
      ctx.layout.watch(n);
      const s = op.styleId===null ? null : await style(op.styleId);
      await loadFonts(n);
      const id=s?s.id:'';
      switch(op.field) {
        case 'fill': await n.setFillStyleIdAsync(id); break;
        case 'stroke': await n.setStrokeStyleIdAsync(id); break;
        case 'effect': await n.setEffectStyleIdAsync(id); break;
        case 'grid': await n.setGridStyleIdAsync(id); break;
        case 'text': if(s) await loadFonts(s); await n.setTextStyleIdAsync(id); break;
        default: throw Error('field 应为 fill/stroke/text/effect/grid');
      }
      return binding(n);
    }
    case 'styleDelete': return remove(await style(op.id));
    case 'styleCreate':
    case 'styleUpdate': {
      checkProps(cbStyleKeys);
      const create=action==='styleCreate';
      let s;
      if (!create) s=await style(op.id);
      else switch(op.type) {
        case 'PAINT': s=figma.createPaintStyle();break;
        case 'TEXT': s=figma.createTextStyle();break;
        case 'EFFECT': s=figma.createEffectStyle();break;
        case 'GRID': s=figma.createGridStyle();break;
        default: throw Error('需要 PAINT/TEXT/EFFECT/GRID 类型');
      }
      try {
        if (s.remote) throw Error('不可修改远程样式');
        await loadFonts(s);
        if(props.fontName) await figma.loadFontAsync(props.fontName);
        modify(s,cbStyleKeys);
        return cbAssetInfo(s);
      } catch(e){if(create)s.remove(); throw e;}
    }
    case 'collectionBind': {
      const n=await ctx.node(op.id);
      const c=await collection(op.collectionId);
      if(op.modeId===null)n.clearExplicitVariableModeForCollection(c);
      else n.setExplicitVariableModeForCollection(c,modeId(c,op.modeId));
      return binding(n);
    }
    case 'collectionDelete': return remove(await collection(op.id));
    case 'collectionCreate':
    case 'collectionUpdate':
    case 'collectionAddMode':
    case 'collectionRenameMode':
    case 'collectionDeleteMode': {
      const keys=['name','hiddenFromPublishing'];
      checkProps(keys);
      const create=action==='collectionCreate';
      const c=create?api.createVariableCollection(name):await collection(op.id);
      try {
        if(c.remote)throw Error('不可修改远程集合');
        let added;
        if(action==='collectionAddMode') added=c.addMode(name);
        else if(action==='collectionRenameMode')c.renameMode(modeId(c,op.modeId),name);
        else if(action==='collectionDeleteMode') {
          if(!op.modeId || c.modes.length<=1)throw Error('需要有效 modeId，且必须保留一个模式');
          c.removeMode(modeId(c,op.modeId));
        } else {
          modify(c,keys);
          if(create && op.modeName)c.renameMode(c.defaultModeId,op.modeName);
        }
        const info=cbAssetInfo(c,'COLLECTION');
        if(added)info.modeId=added;
        return info;
      } catch(e){if(create)c.remove(); throw e;}
    }
    case 'variableDelete': return remove(await variable(op.id));
    case 'variableCreate':
    case 'variableUpdate': {
      const keys=['name','description','hiddenFromPublishing','scopes'];
      checkProps(keys.concat(['valuesByMode','codeSyntax']));
      const create=action==='variableCreate';
      const old=create?null:await variable(op.id);
      if(old && old.remote) throw Error('不可修改远程变量');
      const c=await collection(old ? old.variableCollectionId:op.collectionId);
      const values=[];
      const type=old?old.resolvedType:op.type;
      if(op.value!==undefined) values.push([modeId(c,op.modeId),await value(op.value,type)]);
      const map=op.valuesByMode || props.valuesByMode || {};
      for(const k of Object.keys(map)) values.push([modeId(c,k),await value(map[k],type)]);
      const v=old || api.createVariable(name,c,type);
      try {
        modify(v,keys);
        for(const entry of values) v.setValueForMode(entry[0],entry[1]);
        const codes=props.codeSyntax || {};
        for(const platform of Object.keys(codes)) {
          if(codes[platform]===null)v.removeVariableCodeSyntax(platform);
          else v.setVariableCodeSyntax(platform,codes[platform]);
        }
        return cbAssetInfo(v,'VARIABLE');
      } catch(e){if(create)v.remove(); throw e;}
    }
    case 'variableBind': {
      const n=op.styleId?await style(op.styleId):await ctx.node(op.id);
      if(!op.styleId)ctx.layout.watch(n);
      const v=op.variableId===null?null:await variable(op.variableId);
      const f=op.field;
      await loadFonts(n);
      if(['fills','strokes','paints','effects','layoutGrids'].includes(f)) {
        const index=op.index===undefined?0:op.index;
        const items=n[f];
        if(!Array.isArray(items) || !Number.isInteger(index) || !items[index]) throw Error('请指定有效的 index，图层属性不能为混合值');
        const list=items.slice();
        if(f==='effects')list[index]=api.setBoundVariableForEffect(items[index],op.subfield||'color',v);
        else if(f==='layoutGrids')list[index]=api.setBoundVariableForLayoutGrid(items[index],op.subfield||'sectionSize',v);
        else list[index]=api.setBoundVariableForPaint(items[index],'color',v);
        n[f]=list;
      } else n.setBoundVariable(f,v);
      return binding(n);
    }
    case 'componentPropBind': {
      const n=await ctx.node(op.id);
      if(!['characters','visible','mainComponent'].includes(op.field))throw Error('无效的组件属性绑定字段');
      await loadFonts(n);
      const fields=Object.assign({},n.componentPropertyReferences||{});
      if(op.property===null) delete fields[op.field]; else fields[op.field]=ref(op.property);
      n.componentPropertyReferences=Object.keys(fields).length?fields:null;
      return binding(n);
    }
    case 'componentPropCreate':
    case 'componentPropUpdate':
    case 'componentPropDelete': {
      const n=await ctx.node(op.id);
      if(!['COMPONENT','COMPONENT_SET'].includes(n.type)||n.remote)throw Error('需要本地组件或组件集');
      let key;
      if(action==='componentPropCreate') key=n.addComponentProperty(name,op.type,op.defaultValue,op.options);
      else if(action==='componentPropUpdate')key=n.editComponentProperty(ref(op.property),props);
      else {key=ref(op.property); n.deleteComponentProperty(key);}
      return {id:key,componentId:n.id,property:key,deleted:action==='componentPropDelete'};
    }
    default: throw Error('未知资源操作 '+action);
  }
}
