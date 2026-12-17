const fs = require('node:fs');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,name),'utf8');
const data = name => fs.readFileSync(path.join(__dirname,name)).toString('base64');
const live = process.argv.includes('--live');
const files = ['ui-picker-v2/effects.js','ff-themes.js','desktop-release/FocusFortress/extension/wait-art.js',
  'ff-nature.js','ff-print.js','ff-pop.js','ff-motion.js','ff-obsidian.js',
  'ff-fronts.js','ff-edges.js','ff-window.js','ff-policy.js','ff-views.js'];
if (live) files.push('ff-catalog.js','ff-live.js');
else files.push('ui-picker-v2/data.js','ff-app.js');
const script = files.map(read).join('\n;\n');
new Function(script);
const html = read('ff.html').replace('/*STYLE*/',()=>read('ff.css')+'\n'+read('ff-window.css')+(live?'\n'+read('ff-live.css'):''))
  .replace('/*CODE*/',()=>script)
  .replaceAll('@ICON@',data('desktop-release/FocusFortress/extension/icon48.png'))
  .replace('@DM@',data('vendor/fonts/dm-sans/files/dm-sans-latin-wght-normal.woff2'))
  .replace('@SERIF@',data('vendor/fonts/bodoni-moda/files/bodoni-moda-latin-wght-normal.woff2'));
const file=path.resolve(__dirname,live?'ff-live.html':'FocusFortress-Themes.html');
fs.writeFileSync(file,live?html.replace('<title>FocusFortress 主题预览</title>','<title>FocusFortress</title>'):html);
console.log(file, Buffer.byteLength(html));
