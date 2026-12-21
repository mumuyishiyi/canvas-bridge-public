import {WebSocketServer,WebSocket} from 'ws';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
const keys=JSON.parse(fs.readFileSync(new URL('.local-keys.json',import.meta.url)));
const host='127.0.0.1', port=19763, url='ws://'+host+':'+port;
const send=(s,m)=>{if(s.readyState===1)s.send(JSON.stringify(m))};
export function hostBridge(){
  return new Promise((resolve,reject)=>{
    let plugin;
    const pending=new Map();
    const hub=new WebSocketServer({host,port,maxPayload:20000000,perMessageDeflate:false});
    hub.on('error',e=>e.code==='EADDRINUSE'?resolve(null):reject(e));
    hub.on('listening',()=>resolve(hub));
    function complete(id,reply){
      const job=pending.get(id);
      if(!job)return;
      pending.delete(id);
      clearTimeout(job.timer);
      send(job.socket,reply);
    }
    hub.on('connection',(socket,req)=>{
      if(![host+':'+port,'localhost:'+port].includes(req.headers.host)) return socket.close(1008);
      let role;
      const timeout=setTimeout(()=>socket.terminate(),3500);
      socket.on('error',()=>socket.terminate());
      socket.on('close',()=>{
        clearTimeout(timeout);
        if(plugin===socket){
          plugin=null;
          for(const id of pending.keys()) complete(id,{error:'插件已断开，请检查画布后再试'});
        }
      });
      socket.on('message',raw=>{
        let m;
        try{m=JSON.parse(raw)}catch{return socket.close(1003)}
        if(!m || typeof m!=='object')return socket.close(1003);
        if(!role){
          if(m.type!=='hello'|| !['plugin','controller'].includes(m.role) || m.token!==keys[m.role] ||
            (m.role==='controller' && req.headers.origin)) return socket.close(1008);
          if(m.role==='plugin'){
            if(plugin && plugin.readyState===1){
              send(socket,{type:'error',error:'另一个文件已连接'});
              return socket.close();
            }
            plugin=socket;
          }
          role=m.role;
          clearTimeout(timeout);
          return send(socket,{type:'ready'});
        }
        if(role==='plugin'){
          if(socket===plugin && m.type==='response')complete(m.id,{result:m.result,error:m.error});
          return;
        }
        if(m.method==='status') return send(socket,{result:{connected:plugin?.readyState===1}});
        if(!['selection','preview','demo','read','write','assets','export'].includes(m.method))return socket.close(1008);
        if(plugin?.readyState!==1)return send(socket,{error:'请在 Figma 桌面版中运行 Canvas Bridge，等待“本机已连接”后再试。'});
        if(pending.size>=10)return send(socket,{error:'等待当前操作完成后再试'});
        const id=randomUUID();
        pending.set(id,{socket,timer:setTimeout(()=>complete(id,{error:'插件超时，请先检查画布，避免重复创建'}),48000)});
        send(plugin,{type:'request',id,method:m.method,params:m.params||{}});
      });
    });
  });
}
export async function call(method,wait=0,params={}){
  const until=Date.now()+wait;
  do{
    try{
      return await new Promise((resolve,reject)=>{
        const ws=new WebSocket(url,{handshakeTimeout:2000,maxPayload:20000000});
        const timer=setTimeout(()=>ws.terminate(),52000);
        ws.on('open',()=>send(ws,{type:'hello',role:'controller',token:keys.controller}));
        ws.on('message',raw=>{
          let m;
          try{m=JSON.parse(raw)}catch{return ws.terminate()}
          if(m.type==='ready'){if(Buffer.byteLength(JSON.stringify(params))>19000000){reject(Error('请求过大，请拆分后重试'));return ws.close();}return send(ws,{method,params});}
          ws.close();
          if(m.error)reject(new Error(m.error));else resolve(m.result);
        });
        ws.on('error',reject);
        ws.on('close',()=>{clearTimeout(timer);reject(new Error('本机连接不可用，检查端口或配对配置'))});
      });
    }catch(e){
      if(Date.now()>=until || !/请在 Figma/.test(e.message))throw e;
      await new Promise(r=>setTimeout(r,350));
    }
  }while(true);
}
