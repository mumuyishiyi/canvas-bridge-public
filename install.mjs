// Invoked through npm run agent-setup. No dependency is needed before npm ci.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

const root = fileURLToPath(new URL('.', import.meta.url));
const local = name => path.join(root, name);
const node = process.execPath;
const server = local('server.mjs');
const name = 'canvas_bridge';
const options = {
  client: {type:'string'}, manifest: {type:'string'},
  check: {type:'boolean'}, config: {type:'boolean'}
};
function readId(file) {
  let id;
  try { id = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')).id; }
  catch { throw Error('无法读取 manifest.json，请核对文件路径及 JSON 格式。'); }
  if (typeof id !== 'string' || !/^\d{1,32}$/.test(id)) throw Error('需要 Figma 生成的字符串形式数字 ID。请勿使用模板或模拟 ID。');
  return id;
}
function run(...args) {
  const r = spawnSync(node, args, {cwd:root, stdio:'inherit', windowsHide:true});
  if (r.error || r.status !== 0) throw Error('本机安装步骤失败，请检查上方错误。');
}
function codex(...args) {
  const result = spawnSync('codex', ['mcp', ...args], {cwd:root, encoding:'utf8', windowsHide:true, timeout:30000});
  if (result.error) throw Error('无法启动 Codex CLI。检查 PATH，或使用 --client stdio 由 Agent 配置。');
  return result;
}
function same(a,b) {
  if (!a || !path.isAbsolute(a)) return false;
  const clean = v => process.platform === 'win32' ? path.normalize(v).toLowerCase() : path.normalize(v);
  return clean(a) === clean(b);
}
function registered() {
  const r = codex('get',name,'--json');
  if (r.status !== 0) {
    if (r.stderr.includes("No MCP server named 'canvas_bridge' found")) return false;
    throw Error('无法确定现有 Codex 登记，未写入。请检查 codex mcp get canvas_bridge。');
  }
  let config;
  try { config = JSON.parse(r.stdout); } catch { throw Error('无法识别 Codex 返回的配置。'); }
  const t = config.transport;
  if (!config.enabled || t?.type !== 'stdio' || !same(t.command,node) ||
      t.args?.length !== 1 || !same(t.args[0],server)) {
    throw Error('同名 MCP 已禁用或属于其他安装。保留原配置，先确认要使用哪个目录。');
  }
  return true;
}
function available() {
  return new Promise((resolve,reject)=>{
    const test=net.createServer();
    test.once('error',e=>e.code==='EADDRINUSE'?resolve(false):reject(e));
    test.listen(19763,'127.0.0.1',()=>test.close(()=>resolve(true)));
  });
}
async function main() {
  const {values:v} = parseArgs({options});
  if (Number(process.versions.node.split('.')[0]) < 22) throw Error('建议安装 Node.js 24 后重试。');
  const npm = process.env.npm_execpath;
  if (v.config) {
    console.log(JSON.stringify({mcpServers:{[name]:{command:node,args:[server]}}},null,2));
    return;
  }
  if (!['codex','stdio'].includes(v.client)) throw Error('指定 --client codex 或 --client stdio。');
  if (!npm || !fs.existsSync(npm)) throw Error('请使用 npm run agent-setup -- 启动安装。');
  const target = local('plugin/manifest.json');
  const existing = fs.existsSync(target) ? readId(target) : undefined;
  const id = v.manifest ? readId(path.resolve(root,v.manifest)) : existing;
  if (existing && existing !== id) throw Error('此目录已绑定其他插件 ID，未替换。');
  const paired = fs.existsSync(local('.local-keys.json'));
  if (paired) {
    let keys;
    try { keys = JSON.parse(fs.readFileSync(local('.local-keys.json'),'utf8')); } catch {}
    if (!keys || ![keys.plugin,keys.controller].every(k=>typeof k==='string' && /^[0-9a-f]{64}$/.test(k)) ||
        keys.plugin === keys.controller) throw Error('原配对文件异常，已停止。请按指南重新配对。');
  }
  const active = v.client === 'codex' && registered();
  console.log('Node',process.version,'| client',v.client,'| manifest',id?'ready':'required',
    '| MCP',active?'already registered':v.client==='codex'?'available':'manage in client');
  const free = await available();
  console.log('Local port 19763:',free?'available':'in use');
  if (v.check) return;
  if (!free) throw Error('端口已占用，请先核对是否已有正在使用的安装。未更改文件或配置。');
  if (!id) throw Error('首次安装请传 --manifest 参数，指向 Figma 新建开发插件的 manifest.json。');
  if (!paired && fs.existsSync(local('plugin/ui.html'))) throw Error('已有界面但缺少配对文件。请先核对安装目录。');
  run(npm,'ci','--ignore-scripts','--no-audit','--no-fund');
  run(local('build.mjs'),id);
  run(local('layout.test.mjs'));
  run(local('verify.mjs'));
  if (v.client === 'codex') {
    if (!active && !registered()) {
      if (codex('add',name,'--',node,server).status !== 0) throw Error('Codex 注册失败。请核对客户端设置。');
    }
    if (!registered()) throw Error('未验证到 Codex 配置。');
    console.log('Codex stdio registration verified.');
  } else {
    console.log('请由 Agent 将以下配置合并至目标客户端，再核验启用状态。');
    console.log(JSON.stringify({mcpServers:{[name]:{command:node,args:[server]}}},null,2));
  }
  console.log('下一步需在 Figma 导入或重新加载',target);
  console.log('尚未验证 Figma 连接。请在空白草稿运行插件，并按 AGENTS.md 验收。');
}
try { await main(); } catch (e) { console.error(e.message); process.exitCode = 1; }
