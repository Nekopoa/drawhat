#!/usr/bin/env node
// Roll 关联图建图脚本（离线、可重跑、零依赖）。
// 读 src/25-roll-data.js 的自有词库 + 人工成套搭配组，生成运行时紧凑邻接表 src/26-roll-graph.js。
//
// 数据来源全部为自有词库内的词面；不读取、不输出任何受限原始数据源。
// 共现边（co）：来自人工成套搭配组（组内两两同框）+ 同簇近邻补全；权重为归一化共现强度。
// 语义近邻边（near）：同簇词互为近邻（词义近），用于连贯模式的槽内细化。
// 两套边分开存；每词每类保留 top-N，控制体积。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const DATA_FILE = path.join(ROOT, 'src', '25-roll-data.js');
const OUT_FILE = path.join(ROOT, 'src', '26-roll-graph.js');
const TOP_CO = 12;   // 每词共现边上限（附录建议 top-12）
const TOP_NEAR = 8;  // 每词语义近邻上限
const GROUP_WEIGHT = 3; // 同组共现权重基数

// ---- 用 vm 载入词库数据片段（纯数据，无 DOM 依赖） ----
const code = fs.readFileSync(DATA_FILE, 'utf8');
const sandbox = { console, parseInt, String, Array, Object, Number };
vm.createContext(sandbox);
vm.runInContext(code + '\n;globalThis.__X={ROLL_WORDS,ROLL_BY_SLOT,ROLL_BY_WORD,ROLL_GROUPS,ROLL_MUTEX,ROLL_SLOT_IDS};', sandbox, { filename: '25-roll-data.js' });
const { ROLL_WORDS, ROLL_BY_WORD, ROLL_GROUPS, ROLL_SLOT_IDS } = sandbox.__X;

const WORDS = ROLL_WORDS.map((w, i) => ({ ...w, i }));
const allWords = new Set(WORDS.map(w => w.w));
const slotOf = w => ROLL_BY_WORD[w] && ROLL_BY_WORD[w][0] && ROLL_BY_WORD[w][0].s;
const clusterOf = w => ROLL_BY_WORD[w] && ROLL_BY_WORD[w][0] && ROLL_BY_WORD[w][0].c;

// ---- 共现边：人工成套组内两两连边 ----
// 采用词面为键（同一词面落多槽时，共现按词面合并，运行时查任一实例即可）。
const coRaw = Object.create(null); // word -> Map(word -> weight)
function addCo(a, b, w) {
  if (!allWords.has(a) || !allWords.has(b) || a === b) return;
  (coRaw[a] || (coRaw[a] = new Map())).set(b, (coRaw[a].get(b) || 0) + w);
  (coRaw[b] || (coRaw[b] = new Map())).set(a, (coRaw[b].get(a) || 0) + w);
}
ROLL_GROUPS.forEach(line => {
  const ws = [...new Set(String(line).trim().split(/\s+/).filter(x => allWords.has(x)))];
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) addCo(ws[i], ws[j], GROUP_WEIGHT);
});
// 同簇近邻也计入共现（弱权）：同一语义小类常可替换同框，保证每个词都有边、连贯采样不会卡死。
const byCluster = Object.create(null);
WORDS.forEach(w => { (byCluster[w.c] || (byCluster[w.c] = [])).push(w.w); });
Object.keys(byCluster).forEach(c => {
  const ws = [...new Set(byCluster[c])];
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) addCo(ws[i], ws[j], 1);
});

// ---- 语义近邻边：同簇互为近邻（权重=1，仅结构） ----
const nearRaw = Object.create(null);
function addNear(a, b) {
  if (!allWords.has(a) || !allWords.has(b) || a === b) return;
  (nearRaw[a] || (nearRaw[a] = new Map())).set(b, 1);
  (nearRaw[b] || (nearRaw[b] = new Map())).set(a, 1);
}
Object.keys(byCluster).forEach(c => {
  const ws = [...new Set(byCluster[c])];
  for (let i = 0; i < ws.length; i++) for (let j = i + 1; j < ws.length; j++) addNear(ws[i], ws[j]);
});

// ---- 截断 top-N，导出为词面邻接表 ----
function topN(map, n) {
  return [...map.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n);
}
const co = Object.create(null), near = Object.create(null);
allWords.forEach(w => {
  if (coRaw[w]) co[w] = topN(coRaw[w], TOP_CO);
  if (nearRaw[w]) near[w] = topN(nearRaw[w], TOP_NEAR);
});

// ---- 互斥对：归一化到词面、校验两端在库且不同槽 ----
const mutex = [];
sandbox.__X.ROLL_MUTEX.forEach(([a, b]) => {
  if (!allWords.has(a) || !allWords.has(b) || a === b) return;
  if (slotOf(a) === slotOf(b)) return; // 同槽天然互斥，不入跨槽互斥表
  mutex.push([a, b]);
});

// ---- 写出紧凑邻接表数据片段 ----
const header = `// 本文件由 tools/build-roll-graph.js 生成，请勿手改；重跑脚本覆盖。
// 共现边（co）与语义近邻边（near）分开存；值为 [相邻词面, 权重]。互斥对两端跨槽。
// 数据只来自自有词库词面，未引入任何受限数据源。gzip 后目标 ≤200KB 量级。
`;
const body = 'const ROLL_GRAPH=' + JSON.stringify({ co, near, mutex }) + ';\n';
fs.writeFileSync(OUT_FILE, header + body, 'utf8');

// ---- 体积与完整性报告 ----
const rawBytes = Buffer.byteLength(header + body, 'utf8');
const { gzipSync } = require('zlib');
const gzBytes = gzipSync(Buffer.from(header + body, 'utf8')).length;
let edgeCount = 0;
Object.values(co).forEach(a => edgeCount += a.length);
let nearCount = 0;
Object.values(near).forEach(a => nearCount += a.length);
console.log('建图完成:', path.basename(OUT_FILE));
console.log('  词汇节点:', allWords.size);
console.log('  共现边(有向条):', edgeCount, ' 近邻边(有向条):', nearCount);
console.log('  互斥对:', mutex.length);
console.log('  原始字节:', rawBytes, ' gzip字节:', gzBytes, '(目标 ≤200KB:', gzBytes <= 204800 ? '达标' : '超标', ')');
// 完整性自检：所有边两端都在库
const bad = [];
Object.entries(co).forEach(([w, arr]) => arr.forEach(([v]) => { if (!allWords.has(w) || !allWords.has(v)) bad.push('co:' + w + '->' + v); }));
Object.entries(near).forEach(([w, arr]) => arr.forEach(([v]) => { if (!allWords.has(w) || !allWords.has(v)) bad.push('near:' + w + '->' + v); }));
console.log('  边引用完整性:', bad.length ? '失败 ' + bad.slice(0, 5).join(',') : '通过（两端词都在库）');
if (bad.length) process.exit(1);
