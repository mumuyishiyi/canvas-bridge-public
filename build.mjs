import fs from 'node:fs';
import vm from 'node:vm';

const at = name => new URL(name, import.meta.url);
const read = name => fs.readFileSync(at(name), 'utf8');
const target = at('plugin/manifest.json');
const manifest = JSON.parse(read('plugin/manifest.template.json'));
const id = process.argv[2] ?? (fs.existsSync(target) ? JSON.parse(read('plugin/manifest.json')).id : '');
if (typeof id !== 'string' || !/^[0-9]{1,32}$/.test(id)) {
  throw Error('首次构建需要本机 Figma 开发插件的数字 ID。请参阅 README.md，运行 npm run build -- <ID>。');
}
manifest.id = id;
const bundle = ['layout','base','read','assets','edit','main'].map(f => read('src/' + f + '.js')).join('\n\n');
new vm.Script(bundle);
new vm.Script(read('plugin/ui.template.html').split('<script>')[1].split('</script>')[0]);
await import('./setup.mjs');
fs.writeFileSync(at('plugin/code.js'), bundle);
fs.writeFileSync(target, JSON.stringify(manifest, null, 2) + '\n');
console.log('Built Canvas Bridge. Import plugin/manifest.json in Figma Desktop.');
