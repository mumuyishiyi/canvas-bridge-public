// Enforced inside the Figma runtime, independently of the caller or its locale.
const layoutPolicy = {
  version: 2,
  rule: '自动布局的底色、描边、圆角和容器效果写在容器自身。禁止另放整幅背景矩形。允许用绝对定位模拟布局。内边距、间距和对齐方式没有优先级，按设计需要选择。保留独立图标、文字及功能性装饰。',
  allowAbsolutePositioning: true,
  preferPaddingSpacingAlignment: false
};
function isBackgroundRole(name,index,count,reverse){
  // Positioning mode alone never identifies a background. Keep overlays.
  return /(?:background|^bg$|背景|底色|底板)/i.test(name)||
    (count>1&&index===(reverse?count-1:0));
}
function isLayout(n) {
  return n && ['FRAME','COMPONENT','COMPONENT_SET'].includes(n.type) &&
    ['HORIZONTAL','VERTICAL','GRID'].includes(n.layoutMode);
}
function nearLayout(a,b){return Math.abs(a-b)<0.01;}
function backgroundLayers(frame){
  if(!isLayout(frame))return [];
  const kids=frame.children;
  return kids.filter((n,i)=>{
    if(n.type!=='RECTANGLE'||n.isMask||n.rotation||!nearLayout(n.width,frame.width)||
        !nearLayout(n.height,frame.height)||!nearLayout(n.x,0)||!nearLayout(n.y,0))return false;
    // Ignore real imagery and non-background content. Decorations such as lines
    // and indicator dots do not cover the container.
    const paints=n.fills.concat(n.strokes);
    if(paints.some(p=>['IMAGE','VIDEO','PATTERN'].includes(p.type)))return false;
    if(!paints.some(p=>p.visible!==false&&p.opacity!==0)&&!n.effects.length)return false;
    return isBackgroundRole(n.name,i,kids.length,frame.itemReverseZIndex);
  });
}
function layoutGuard(){
  const frames=new Map(), prior=new Set(), fresh=new Set();
  function visit(n,deep,isNew){
    if(!n||n.removed||n.type==='INSTANCE'||n.type==='DOCUMENT')return;
    if(isNew)fresh.add(n.id);
    if(['FRAME','COMPONENT','COMPONENT_SET'].includes(n.type)&&!frames.has(n.id)){
      frames.set(n.id,n);
      if(!isNew)for(const bg of backgroundLayers(n))prior.add(n.id+'/'+bg.id);
    }
    if(deep&&'children' in n)for(const c of n.children)visit(c,true,isNew);
  }
  function watch(n,deep){
    if(!n||n.removed)return;
    visit(n,deep,false);
    for(let p=n.parent;p&&p.type!=='PAGE'&&p.type!=='DOCUMENT';p=p.parent)visit(p,false,false);
  }
  function created(n,deep){
    visit(n,deep,true);
    watch(n.parent,false);
  }
  function insideInstance(n){
    for(let p=n.parent;p;p=p.parent)if(p.type==='INSTANCE')return true;
    return false;
  }
  function preflight(n,props,dst,action,index){
    // A previously existing layer cannot be consumed as a new background.
    // Reject the intended mutation before reparenting or enabling layout.
    if(action==='clone'){
      if(n.type==='INSTANCE')return;
      const backgrounds=backgroundLayers(n);
      if(backgrounds.length>1||backgrounds.some(c=>!plain(c,n)))throw Error(layoutPolicy.rule+' 原件有复合背景或绑定，请先检查 '+n.id);
      if('children' in n)for(const c of n.children)preflight(c,{},null,action);
      return;
    }
    if(fresh.has(n.id))return;
    const reason=layoutPolicy.rule+' 请先将已有背景样式移到容器，核对后显式处理旧图层。';
    if(n.type==='RECTANGLE'&&!n.isMask){
      const f=dst||n.parent;
      if(isLayout(f)){
        const w=props.width===undefined?n.width:props.width,h=props.height===undefined?n.height:props.height;
        const kids=f.children;
        const current=kids.findIndex(c=>c.id===n.id);
        const count=kids.length+(current<0?1:0);
        const slot=action==='move'?(index===undefined?count-1:index):current;
        const background=isBackgroundRole(props.name===undefined?n.name:props.name,slot,count,f.itemReverseZIndex);
        const x=props.x===undefined?n.x:props.x,y=props.y===undefined?n.y:props.y;
        const image=n.fills.some(p=>['IMAGE','VIDEO','PATTERN'].includes(p.type));
        if(!prior.has(f.id+'/'+n.id)&&(!image||props.fills)&&nearLayout(w,f.width)&&nearLayout(h,f.height)&&
          background&&(action==='move'||(nearLayout(x,0)&&nearLayout(y,0))))throw Error(reason);
      }
    }
    if(!['FRAME','COMPONENT','COMPONENT_SET'].includes(n.type))return;
    if(!['HORIZONTAL','VERTICAL','GRID'].includes(props.layoutMode||n.layoutMode))return;
    if(!props.layoutMode&&props.width===undefined&&props.height===undefined&&action!=='component')return;
    const w=props.width===undefined?n.width:props.width,h=props.height===undefined?n.height:props.height;
    const kids=n.children;
    for(let i=0;i<kids.length;i++){
      const c=kids[i];
      if(c.type!=='RECTANGLE'||c.isMask||c.rotation||fresh.has(c.id)||
        c.fills.some(p=>['IMAGE','VIDEO','PATTERN'].includes(p.type)))continue;
      if(nearLayout(c.x,0)&&nearLayout(c.y,0)&&nearLayout(c.width,w)&&nearLayout(c.height,h)&&
         isBackgroundRole(c.name,i,kids.length,n.itemReverseZIndex))throw Error(reason);
    }
  }
  function plain(n,frame){
    // Only fold freshly generated plain shapes. Existing artwork, styles,
    // bindings and interactions must never be removed by this rule.
    return !n.locked&&n.visible&&n.opacity===1&&
      ['NORMAL','PASS_THROUGH'].includes(n.blendMode)&&
      !n.fillStyleId&&!n.strokeStyleId&&!n.effectStyleId&&!n.reactions.length&&
      !n.exportSettings.length&&!Object.keys(n.boundVariables||{}).length&&
      !Object.keys(n.componentPropertyReferences||{}).length&&
      !n.getPluginDataKeys().length&&!n.getSharedPluginDataKeys('canvas_bridge').length&&!(n.annotations||[]).length&&
      !frame.fills.length&&!frame.strokes.length&&!frame.effects.length&&
      !frame.fillStyleId&&!frame.strokeStyleId&&!frame.effectStyleId&&
      !Object.keys(frame.boundVariables||{}).length&&
      (frame.cornerRadius===0||frame.cornerRadius===n.cornerRadius)&&
      (!n.strokes.length||!frame.strokesIncludedInLayout||n.strokeAlign==='OUTSIDE');
  }
  function fold(n,f){
    f.fills=n.fills;
    f.strokes=n.strokes;
    f.effects=n.effects;
    for(const k of ['topLeftRadius','topRightRadius','bottomLeftRadius','bottomRightRadius',
      'cornerSmoothing','strokeAlign','strokeJoin','strokeMiterLimit','dashPattern',
      'strokeTopWeight','strokeRightWeight','strokeBottomWeight','strokeLeftWeight']){
      if(k in n&&k in f&&n[k]!==figma.mixed)f[k]=n[k];
    }
    n.remove();
  }
  function finish(allowFix){
    const fixes=[],pending=[],conflicts=[];
    for(const f of frames.values()){
      if(f.removed||!isLayout(f)||insideInstance(f))continue;
      const backgrounds=backgroundLayers(f);
      for(const n of backgrounds){
        if(prior.has(f.id+'/'+n.id))continue;
        if(!allowFix||!fresh.has(n.id)||backgrounds.length!==1||!plain(n,f)){
          conflicts.push({n:n,f:f,reason:!allowFix?'writeError':!fresh.has(n.id)?'existingBackground':backgrounds.length!==1?'multipleBackgrounds':'protectedStyle'});
          continue;
        }
        pending.push([n,f]);
      }
    }
    if(conflicts.length){
      // Never trigger document-wide Undo. Only discard failed new shapes
      // created in this batch. Never remove an existing frame or its contents.
      const rejected=[];
      for(const pair of conflicts.concat(pending.map(([n,f])=>({n:n,f:f,reason:'batchConflict'})))){
        const n=pair.n,id=n.id;
        const discard=fresh.has(id);
        if(discard)n.remove();
        rejected.push({frameId:pair.f.id,backgroundId:id,reason:pair.reason,discarded:discard});
      }
      return {violation:{rule:layoutPolicy.rule,conflicts:rejected}};
    }
    for(const [n,f] of pending){
      const id=n.id;
      fold(n,f);
      fixes.push({action:'backgroundToContainer',from:id,id:f.id});
    }
    return {fixes:fixes};
  }
  return {watch:watch,created:created,preflight:preflight,finish:finish};
}
