#!/usr/bin/env node
// DrawHat 轻构建：零依赖，把 src/ 片段按 manifest.json 顺序拼回单文件 index.html。
// 发布形态不变——下载即开、GitHub Pages 照旧；构建工具只在开发期。
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const OUT = path.join(ROOT, 'index.html');

const shell = fs.readFileSync(path.join(ROOT, 'shell.html'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

if (!manifest.length) { console.error('manifest.json 为空'); process.exit(1); }

const parts = manifest.map(f => {
  const p = path.join(SRC, f);
  if (!fs.existsSync(p)) { console.error('缺少片段: ' + f); process.exit(1); }
  return fs.readFileSync(p, 'utf8'); // 精确保留每行，含空行
});
// 片段按原始顺序、原始行边界拼接（相邻片段间一个 \n），逐字节还原原 script 内容
const script = parts.join('\n');

const html = shell.replace('/*__BUILD_SCRIPT__*/', script);
if (html === shell) { console.error('骨架缺少占位标记 __BUILD_SCRIPT__'); process.exit(1); }

fs.writeFileSync(OUT, html, 'utf8');
console.log('built ' + path.basename(OUT) + ' (' + manifest.length + ' modules, ' + Buffer.byteLength(html) + ' bytes)');
