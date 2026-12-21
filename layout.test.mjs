// Offline regression checks for the actual runtime bundle. No Figma edits.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=f=>fs.readFileSync(new URL(f,import.meta.url),'utf8');
const bundle=read('plugin/code.js');
assert.ok(bundle.startsWith(read('src/layout.js')),'Rebuild the plugin first');
assert.ok(!bundle.includes('figma.triggerUndo('));
const context={figma:{mixed:Symbol(),showUI(){},ui:{},on(){}},__html__:''};
const guard=vm.runInNewContext(bundle+'\nlayoutGuard',context);
const policy = vm.runInNewContext("layoutPolicy",context);
assert.equal(policy.version,2);
assert.equal(policy.allowAbsolutePositioning,true);
assert.equal(policy.preferPaddingSpacingAlignment,false);
context.figma.root={name:"Sample",children:[]};
context.figma.currentPage={type:"PAGE",id:"page",name:"Sample",selection:[]};
const doc=await vm.runInNewContext("readFileData({mode:'document'},{})",context);
assert.equal(doc.layoutPolicy,policy);
let seq=0;
function fixture(width=90){
  const item=props=>Object.assign({id:String(++seq),layoutPositioning:'AUTO',visible:true,
    locked:false,opacity:1,fills:[],effects:[],strokes:[],blendMode:'NORMAL',reactions:[],
    exportSettings:[],getPluginDataKeys:()=>[],getSharedPluginDataKeys(ns){
      assert.match(ns,/^[a-zA-Z0-9_.]+$/);return [];
    },remove(){this.removed=true;this.parent.children=this.parent.children.filter(c=>c!==this)}},props);
  const frame=item({type:'FRAME',width,height:26,layoutMode:'HORIZONTAL',cornerRadius:0,topLeftRadius:0,topRightRadius:0,bottomLeftRadius:0,bottomRightRadius:0,
    primaryAxisSizingMode:'AUTO',counterAxisSizingMode:'FIXED',primaryAxisAlignItems:'CENTER',
    strokesIncludedInLayout:true,resize(w,h){this.width=w;this.height=h}});
  const bg=item({type:'RECTANGLE',name:'名称不参与匹配',x:0,y:0,width,height:26,layoutPositioning:'ABSOLUTE',
    topLeftRadius:13,topRightRadius:13,bottomLeftRadius:13,bottomRightRadius:13,cornerRadius:13,
    fills:[{type:'SOLID',color:{r:22/255,g:63/255,b:64/255}}],parent:frame});
  const dot=item({type:'RECTANGLE',width:7,height:7,cornerRadius:3.5,parent:frame});
  const text=item({type:'TEXT',width:width-49,height:13,parent:frame});
  Object.defineProperty(frame,'cornerRadius',{get(){return this.topLeftRadius||0},set(v){this.topLeftRadius=v}});
  frame.children=[bg,dot,text];
  return {frame,bg,dot,text};
}
for(const w of [90,95]){
  const {frame,bg,dot,text}=fixture(w), g=guard();
  Object.assign(frame,{paddingLeft:15,paddingRight:15,paddingTop:0,paddingBottom:0,itemSpacing:12,counterAxisAlignItems:'MAX'});
  g.preflight(frame,{},null,'clone');
  g.created({type:'COMPONENT_SET',id:'set',children:[frame]},true);
  const report=g.finish(true);
  assert.equal(report.fixes.length,1);
  assert.deepEqual(frame.children,[dot,text]);
  assert.deepEqual(frame.fills,bg.fills);
  assert.deepEqual([frame.width,frame.height,frame.cornerRadius,frame.paddingLeft,frame.paddingRight,frame.paddingTop,frame.paddingBottom,frame.itemSpacing],[w,26,13,15,15,0,0,12]);
  assert.deepEqual([frame.primaryAxisAlignItems,frame.counterAxisAlignItems,frame.primaryAxisSizingMode,frame.counterAxisSizingMode],['CENTER','MAX','AUTO','FIXED']);
  const repeat=guard();repeat.watch(frame);assert.equal(repeat.finish(true).fixes.length,0);
}
for(const props of [{isMask:true},{width:30,height:2},{rotation:45},{fills:[{type:'IMAGE'}]}]){
  const {frame,bg}=fixture(),g=guard(); Object.assign(bg,props);g.created(frame,true);
  assert.equal(g.finish(true).fixes.length,0);assert.equal(frame.children.length,3);
}
for(const props of [{locked:true},{fillStyleId:'style'},{boundVariables:{fills:[{}]}},{reactions:[{}]}]){
  const {frame,bg}=fixture(),g=guard();Object.assign(bg,props);
  assert.throws(()=>g.preflight(frame,{},null,'clone'),/自动布局/);
  assert.equal(frame.children.length,3);assert.ok(!bg.removed);
}
{
  const {frame,bg}=fixture(),g=guard();g.watch(frame);
  assert.equal(g.finish(true).fixes.length,0);assert.equal(frame.children.length,3);
  frame.layoutMode='NONE';
  assert.throws(()=>g.preflight(frame,{layoutMode:'HORIZONTAL'},null,'update'));
  assert.ok(!bg.removed);
}
{
  const {frame,bg}=fixture(),g=guard();frame.children.shift();g.watch(frame);
  assert.throws(()=>g.preflight(bg,{},frame,'move',0));
  frame.fills=[{type:'SOLID'}];frame.children.unshift(bg);g.created(bg,false);
  assert.equal(g.finish(true).violation.conflicts[0].discarded,true);
  assert.equal(frame.children.length,2);
}
{
  const {frame,bg}=fixture();frame.layoutMode='VERTICAL';frame.height=bg.height=48;
  frame.itemSpacing=16;frame.paddingLeft=24;const g=guard();g.created(frame,true);
  assert.equal(g.finish(true).fixes.length,1);assert.equal(frame.itemSpacing,16);assert.equal(frame.paddingLeft,24);
}
{
  const {frame,dot,text}=fixture(),g=guard();
  Object.assign(dot,{layoutPositioning:'ABSOLUTE',x:13,y:4});
  Object.assign(text,{layoutPositioning:'ABSOLUTE',x:23,y:5});
  g.created(frame,true);
  assert.equal(g.finish(true).fixes.length,1);
  assert.deepEqual([dot.layoutPositioning,dot.x,dot.y,text.layoutPositioning,text.x,text.y],['ABSOLUTE',13,4,'ABSOLUTE',23,5]);
}
for(const single of [false,true]){
  const {frame,bg,dot,text}=fixture(),g=guard();
  bg.name='Overlay';
  frame.children=single?[bg]:[dot,text,bg];
  g.created(frame,true);
  assert.equal(g.finish(true).fixes.length,0);
  assert.ok(!bg.removed);
  const update=guard();update.watch(frame);
  update.preflight(bg,{layoutPositioning:'ABSOLUTE'},null,'update');
  update.preflight(frame,{width:90},null,'update');
  assert.equal(update.finish(true).fixes.length,0);
}
console.log('Layout policy passed: absolute content, overlays, badges, nested variants, idempotence, artwork, conflicts, existing layers and custom spacing.');
