import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {fileURLToPath} from 'node:url';
import fs from 'node:fs';
const client=new Client({name:'canvas-bridge',version:'0.1.0'});
await client.connect(new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('server.mjs',import.meta.url))]}));
try{
  const actions=process.argv.slice(2);
  if(!actions.length)actions.push('status');
  for(const arg of actions){
    const obj=arg==='-'?JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,'')):{tool:arg};
    const action=obj.tool;
    if(action==='list'){console.log((await client.listTools()).tools.map(t=>t.name));continue}
    const r=await client.callTool({name:'canvas_bridge_'+action,arguments:obj.params||{}});
    const part=r.content[0];
    if(r.isError)throw Error(part.text);
    if(part.type==='image' && action==='preview'){
      const png=Buffer.from(part.data,'base64');
      if(png.toString('ascii',1,4)!=='PNG')throw Error('预览格式错误');
      fs.writeFileSync(new URL('preview.png',import.meta.url),png);
      console.log('preview.png',png.readUInt32BE(16),png.readUInt32BE(20));
    }else console.log(part.type==='image'?JSON.stringify(part):part.text);
  }
}finally{await client.close()}
