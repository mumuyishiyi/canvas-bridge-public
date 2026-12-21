import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

// Persist bounded, resumable JSON segments. No caller-provided filesystem paths.
export async function snapshot(p,request){
 const start=Date.now();
 const meta=await request('read',{mode:'document',session:p.session});
 const pages=meta.pages.filter(v=>!p.pageId||p.pageId===v.id);
 if(!pages.length)throw Error('不存在指定页面');
 const includeAssets=p.includeAssets!==false;
 const detailed=p.detailed!==false;
 const tasks=pages.map(v=>({mode:'tree',id:v.id}));
 if(includeAssets)tasks.push({mode:'styles'},{mode:'variables'});
 let i=p.cursor?.index||0,offset=p.cursor?.offset||0;
 if(i>=tasks.length)throw Error('无效的续读位置');
 if(p.cursor&&(p.cursor.id!==(tasks[i].id||tasks[i].mode)))throw Error('页面顺序或导出范围已变化，请重新开始');
 const chunks=[];
 let count=0,incomplete=0,length=0;
 while(i<tasks.length){
   const t=tasks[i],tree=t.mode==='tree';
   const params={...t,session:p.session,offset,limit:tree?300:100};
   if(tree)Object.assign(params,{depth:2147483647,detailed});
   const data=await request(tree?'read':'assets',params);
   const rows=tree?data.nodes:data.items;
   if(data.session!==p.session||!Array.isArray(rows))throw Error('文件连接已变更，已停止导出');
   count+=rows.length;
   incomplete+=rows.filter(row=>row.truncatedFields?.length||row.unavailableFields?.length).length;
   const chunk={...t,offset,rows};
   chunks.push(chunk);
   length+=JSON.stringify(chunk).length;
   if(data.nextOffset==null){i++;offset=0;}
   else if(data.nextOffset>offset)offset=data.nextOffset;
   else throw Error('导出分页无进展');
   if(length>5000000||Date.now()-start>28000)break;
 }
 const nextCursor=i<tasks.length?{index:i,id:tasks[i].id||tasks[i].mode,offset}:null;
 const record={schema:'canvas-bridge/1',document:meta.document,pages:pages,includeAssets,detailed,chunks,nextCursor};
 const dir=new URL('exports/',import.meta.url);
 fs.mkdirSync(dir,{recursive:true});
 const path=fileURLToPath(new URL('structure-'+randomUUID()+'.json',dir));
 fs.writeFileSync(path,JSON.stringify(record,null,2),{flag:'wx'});
 return {path,records:count,partialFields:incomplete,nextCursor,
   note:'按顺序读取的结构记录，图片只记录哈希。nextCursor 非空时用相同参数与 cursor 继续。'};
}
