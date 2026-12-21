// Each running Figma plugin belongs to exactly one open document.
const fileSession = Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2);
let busy=false;
function makeContext(){
  const refs=new Map();
  function ref(id){
    if(typeof id!=='string'||!id)throw Error('缺少目标 ID');
    if(id[0]!=='$')return id;
    if(!refs.has(id.slice(1)))throw Error('尚未定义引用 '+id);
    return refs.get(id.slice(1));
  }
  async function node(id){
    const key=ref(id);
    const n=key===figma.root.id?figma.root:await figma.getNodeByIdAsync(key);
    if(!n||n.removed)throw Error('节点不存在 '+key);
    if(n.type==='PAGE')await n.loadAsync();
    return n;
  }
  return {refs:refs,ref:ref,node:node,nodes:async ids=>{
    if(!Array.isArray(ids))throw Error('需要 ids 数组');
    return Promise.all(ids.map(node));
  }};
}
function requireSession(p){
  if(!p || p.session!==fileSession)throw Error('文件会话不匹配，请先用 read/document 核对目标文件');
  if(!p.pageId || p.pageId!==figma.currentPage.id)throw Error('当前页面已切换，请重新确认目标页');
}
async function writeBatch(p,ctx){
  requireSession(p);
  const completed=[];
  const names=new Set();
  if(!Array.isArray(p.operations)||!p.operations.length||p.operations.length>200)throw Error('每批 1 至 200 个操作');
  for (const op of p.operations){
    if(!op||typeof op.action!=='string')throw Error('每步均须指定 action');
    if(/delete/i.test(op.action)&&op.confirm!==true)throw Error('删除前请明确 confirm:true');
    if(op.as!==undefined){
      if(typeof op.as!=='string'||!/^[a-zA-Z][a-zA-Z0-9_]{0,63}$/.test(op.as)||names.has(op.as))throw Error('引用名称重复或无效 '+op.as);
      names.add(op.as);
    }
  }
  ctx.layout=layoutGuard();
  function rejectLayout(violation){
    for(const step of completed)if(step.result&&violation.conflicts.some(c=>c.discarded&&c.backgroundId===step.result.id))
      step.result={discardedId:step.result.id};
    return {ok:false,completed:completed,phase:'layout',layoutViolation:violation,
      error:violation.rule+' 已拦截。其他已执行的修改可能保留，请先读回检查。'};
  }
  figma.commitUndo();
  let report;
  try{
    for(const op of p.operations){
      if(op.expect){
        const target=await ctx.node(op.id);
        const fields=['name','type','parentId','characters','width','height','visible','locked','x','y'];
        for(const key of Object.keys(op.expect)){
          if(!fields.includes(key))throw Error('不支持检查 '+key);
          const found=key==='parentId'?target.parent&&target.parent.id:target[key];
          if(found!==op.expect[key])throw Error('目标已变化，停止编辑 '+target.id+' '+key);
        }
      }
      const result=/^(style|collection|variable|componentProp|import)/.test(op.action)?await editAsset(op,ctx):await editNode(op,ctx);
      completed.push({action:op.action,as:op.as,result:result});
      if(op.as){
        if(!result||!result.id)throw Error('该操作没有单个结果 ID');
        ctx.refs.set(op.as,result.id);
      }
    }
    report=ctx.layout.finish(true);
    if(report.violation)return rejectLayout(report.violation);
  } catch(e){
    const check=ctx.layout.finish(false);
    if(check.violation){check.violation.detail=String(e.message||e);return rejectLayout(check.violation);}
    return {ok:false,completed:completed,failedIndex:completed.length,error:String(e.message||e),notice:'已执行的修改可能保留，先读回检查，必要时在 Figma 撤销。'};
  } finally{figma.commitUndo();context();}
  // Don't return deleted background IDs as usable handles.
  for(const fix of report.fixes){
    if(!fix.from)continue;
    for(const step of completed)if(step.result&&step.result.id===fix.from)
      step.result={mergedInto:fix.id,formerId:fix.from};
  }
  return {ok:true,completed:completed,layoutFixes:report.fixes};
}
async function dispatch(m,p){
  const ctx=makeContext();
  let value;
  if(p.session!==undefined&&p.session!==fileSession)requireSession(p);
  switch(m){
    case 'selection': value=selection();break;
    case 'preview':return preview();
    case 'demo': requireSession(p);value=await demo();figma.commitUndo();break;
    case 'read':value=await readFileData(p,ctx);break;
    case 'assets':value=await readAssets(p,ctx);break;
    case 'export':return exportFileNode(p,ctx);
    case 'write':value=await writeBatch(p,ctx);break;
    default:throw Error('未知的操作');
  }
  value.session=fileSession;
  value.document=figma.root.name;
  value.pageId=figma.currentPage.id;
  return value;
}
figma.ui.onmessage=async msg=>{
  if(!msg)return;
  if(msg.type==='panel-size'){
    if(msg.compact===true)figma.ui.resize(180,40);
    else figma.ui.resize(306,206);
    return;
  }
  if(msg.type==='context')return context();
  if(msg.type!=='request'||typeof msg.id!=='string')return;
  const response={type:'response',id:msg.id};
  if(busy){response.error='当前仍在处理上一个请求，请稍后再试';figma.ui.postMessage(response);return;}
  busy=true;
  try{
    const value=await dispatch(msg.method,msg.params||{});
    response.result=JSON.parse(JSON.stringify(value));
  }catch(e){response.error=String(e.message||e);}
  finally{busy=false;}
  figma.ui.postMessage(response);
};
