import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const at = path => new URL(path, import.meta.url);
const manifest = JSON.parse(readFileSync(at('plugin/manifest.json')));
for (const file of [manifest.main, manifest.ui]) {
  const source = readFileSync(at('plugin/' + file), 'utf8');
  assert.ok(source.length && !source.includes('__LOCAL_TOKEN__'), 'Run npm run build first');
}

const client = new Client({name:'canvas-bridge-check', version:'1.0.0'});
try {
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(at('server.mjs'))]
  }));
  const tools = (await client.listTools()).tools.map(t => t.name).sort();
  const expected = ['assets','demo','export','help','preview','read','selection','snapshot','status','write'];
  assert.deepEqual(tools, expected.map(name => 'canvas_bridge_' + name));
  for (const [topic, file] of [['editing','EDITING.md'], ['resources','src/assets.md']]) {
    const result = await client.callTool({name:'canvas_bridge_help', arguments:{topic}});
    assert.ok(!result.isError);
    assert.equal(result.content[0].text, readFileSync(at(file), 'utf8'));
  }
  console.log('Build, 10 MCP tools and both help topics verified. No design accessed.');
} finally {
  await client.close();
}
