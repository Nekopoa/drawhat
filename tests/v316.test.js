// v3.16 新增回归：披露层数（点名四件+17项落位）/ 可见文案黑话零命中 / 版本号三处一致 /
// 旧13页签全数可达可搜索 / 存档兼容。结构与文案以构建产物 index.html 与源码为准。
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadApp, makeLocalStorage } = require('./harness');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const html = () => read('index.html');
const shell = () => read('shell.html');
const src = f => read(path.join('src', f));

// 用户可见文案：从构建产物剥掉 <script>/<style>/注释后剩下的纯 HTML 文案。
// 这是界面静态文案的可靠代表；动态 toast 另在源码层逐条断言（见“黑话”用例下半段）。
function visibleHtmlText(){
  return html()
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');
}

// ============ 1. 披露层数 ============
test('1a 点名第一批：手动添加偏好常驻、提案箱同区闭环、磨的卡面直达、项目切换无双弹窗', () => {
  const s = shell();
  // 手动添加偏好按钮仍在偏好组（1 层设置页内常驻），不再藏在额外折叠容器里
  assert.ok(/id="addPref"/.test(s), '手动添加偏好入口仍在');
  // 提案箱与输入流水同属“灵感与提案”组，一组一屏同区呈现
  const flow = /flow:\['insp','log','prop','search'\]/.test(src('15-drawer.js')) ||
               /flow:\['insp','log','prop','search'\]/.test(src('31-v316.js'));
  assert.ok(flow, '输入流水与提案箱合并到同一分组');
  // 磨：卡面直达复盘/配图入口
  assert.ok(/data-v316="review"/.test(src('31-v316.js')), '卡面有直接复盘入口');
  assert.ok(/data-v316="attach"/.test(src('31-v316.js')), '卡面有配图入口');
  // 项目切换：页眉项目名绑定打开切换面，且改名是同面内联输入（不再 prompt）
  assert.ok(/getElementById\('curProjName'\)\.onclick=openProjSheet/.test(src('19-project.js')), '页眉项目名直达切换面');
  const projBlock = src('19-project.js').slice(src('19-project.js').indexOf("act==='rename'"), src('19-project.js').indexOf("act==='rename'")+420);
  assert.ok(!/\bprompt\(/.test(projBlock), '项目改名不再弹独立输入框');
  assert.ok(/pj-rename-form/.test(projBlock), '项目改名在切换面内完成');
});

test('1b 17 项深埋功能的新位置可达（入口/容器存在性断言）', () => {
  const s = shell(), d = src('15-drawer.js'), v = src('31-v316.js'), pj = src('19-project.js');
  // 分组设置页：5 个任务分组都在
  ['pref','flow','card','role','switch'].forEach(g=>{
    assert.ok(new RegExp('data-group="'+g+'"').test(s), '设置页分组 '+g+' 存在');
  });
  assert.ok(/id="settingsSearch"/.test(s), '设置页有搜索框（跨组定位）');
  // 13 个页签容器全部保留（治理内容一个不删）
  ['pref','mem','fav','insp','tired','log','prop','tag','search','role','bin','img','ctl']
    .forEach(t=>assert.ok(new RegExp('id="tab-'+t+'"').test(s), 'tab-'+t+' 保留'));
  // 语义检索入口升到卡流工具条
  assert.ok(/flowFindBtn/.test(v) && /switchDrawerTab\('search'\)/.test(v), '卡流工具条有找卡片入口');
  // 回收站直达入口
  assert.ok(/flowBinBtn/.test(v) && /switchDrawerTab\('bin'\)/.test(v), '卡流有回收站直达入口');
  // 模型档案/备用模型/上下文预算/严格程度仍在设置（连接弹窗一层内，取消嵌套折叠）
  ['profileGroup','ctxBudget','claimThreshold','apiBase2','imgBase2','rvReuse'].forEach(id=>{
    assert.ok(new RegExp('id="'+id+'"').test(s), id+' 可达');
  });
  assert.ok(!/class="backup-cfg"/.test(s), '备用模型不再嵌套折叠');
  assert.ok(/backup-cfg-flat/.test(s), '备用模型与主模型并列');
  // 存为方言卡：复制面板内直接存，确认同面板
  assert.ok(/cpQuickDialect/.test(src('11-cardactions.js')), '复制面板内直接存写法');
  assert.ok(/cpDialectBox/.test(src('11-cardactions.js')), '确认框在同一面板内');
});

// ============ 2. 可见文案黑话零命中 ============
const BLACKLIST = ['惊喜位','分歧源','近窗','口头禅档案','软提示','零注入','画像校准','封顶区间','分项配额',
  '导演','免疫','方言','编译版','原文版','待认领','槽位','高级维度','维度词','机器面','发散度',
  '治理抽屉','锚点','schema','BYOK','IndexedDB','localStorage'];
test('2 用户可见文案：14 条黑话 + 历史黑名单零命中', () => {
  const vis = visibleHtmlText();
  BLACKLIST.forEach(w=>{
    assert.ok(!vis.includes(w), '静态界面文案不应出现「'+w+'」');
  });
  // 动态可见文案（toast/徽标）逐条确认已换成新说法；先剥掉 // 行注释（注释不属于可见文案）
  const stripComments = t => t.split('\n').filter(l=>!/^\s*\/\//.test(l)).join('\n');
  const v21=stripComments(src('21-render.js')), v30=stripComments(src('30-genbehavior.js')), v11=stripComments(src('11-cardactions.js'));
  assert.ok(!/与近窗/.test(v21) && !/惊喜位分歧源/.test(v21), '卡面徽标无黑话');
  assert.ok(!/待认领/.test(v11) && !/治理抽屉/.test(v11), '卡片提示无黑话');
  assert.ok(/这些开关是怎么起作用的/.test(v30), '总说明已移入按需展开');
  assert.ok(!/避让与偏向都是软提示/.test(v30), '104 字总说明已拆解');
  // 动态可见文案里易回潮的黑话：档案页/体检/标签来源/版本 toast/相似范围
  const v14=stripComments(src('14-governance.js')), v04=stripComments(src('04-check.js'));
  const v08=stripComments(src('08-storage.js')), v17=stripComments(src('17-datachain.js'));
  const v23=stripComments(src('23-lineage.js'));
  assert.ok(!/方言段（出口）/.test(v14), '档案页无「方言段」黑话');
  assert.ok(!/槽位标签/.test(v04), '体检提示无「槽位标签」黑话');
  assert.ok(!/slot:'槽位'/.test(v08) && !/src:'维度词'/.test(v08), '标签来源/候选来源无黑话');
  assert.ok(!/（槽位\/模型/.test(v17), '标签空状态无「槽位」黑话');
  assert.ok(!/原文版本/.test(v23), '版本 toast 无「原文版本」黑话');
  assert.ok(!/scope='近窗'/.test(v30), '相似范围说明无「近窗」黑话');
});

// ============ 3. 版本号三处一致 ============
// v3.17.1 热修：版本号按例升到精确 3.17.1（原 v3.17 前缀断言同步收紧）
test('3 版本号三处一致：package / 页面标题 / 页眉小字 = v3.17.1（v3.17.1 热修）', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.version, '3.17.1', 'package 精确 3.17.1');
  const s = shell();
  assert.ok(/<title>DrawHat v3\.17\.1/.test(s), '页面标题 v3.17.1');
  assert.ok(/<small>v3\.17\.1<\/small>/.test(s), '页眉小字 v3.17.1');
  const h = html();
  assert.ok(/<title>DrawHat v3\.17\.1/.test(h), '构建产物标题 v3.17.1');
});

// ============ 4. 旧 13 页签内容全数可达 + 搜索定位 ============
test('4 旧13页签每组至少一个代表内容项存在且可被搜索索引定位', () => {
  // 每组一个代表控件 id + 一个搜索关键词（关键词落在对应 tab 的可见文本里）
  const reps = [
    ['tab-pref','addPref','偏好'],       // 偏好组
    ['tab-mem','addMemFail','记忆'],     // 记忆
    ['tab-fav','favExport','收藏'],      // 收藏夹
    ['tab-insp','inspAdd','灵感'],       // 灵感库
    ['tab-tired','tiredAdd','腻了'],     // 腻了
    ['tab-log','logReviewBtn','流水'],   // 输入流水
    ['tab-prop','propList','提案'],      // 提案箱
    ['tab-tag','tagList','标签'],        // 标签
    ['tab-search','searchQ','检索'],     // 语义检索
    ['tab-role','presetCreate','角色'],  // 角色预设
    ['tab-bin','binClearBtn','回收站'],  // 回收站
    ['tab-img','fileInput','图片'],      // 图片
    ['tab-ctl','whitespace','开关']      // 开关
  ];
  const s = shell();
  reps.forEach(([tab,id])=>{
    assert.ok(new RegExp('id="'+tab+'"').test(s), tab+' 存在');
    assert.ok(new RegExp('id="'+id+'"').test(s), id+' 存在');
  });
  // 搜索逻辑覆盖全部 13 个 tab 标签
  const v = src('31-v316.js');
  ['pref','mem','fav','insp','tired','log','prop','tag','search','role','bin','img','ctl']
    .forEach(t=>assert.ok(new RegExp("\\b"+t+":'").test(v), '搜索索引含 '+t));
});

// ============ 5. 存档兼容 ============
test('5 v3.15 形态存档可无损加载，schemaVersion 仍为 16', () => {
  const legacy = {
    schemaVersion:15,
    apiBase:'https://api.openai.com/v1', apiKey:'k', apiModel:'m',
    modelProfiles:[], favorites:[], presets:[], inspiration:[], tiredList:[],
    inputLog:[], proposalBox:[], collections:[],
    projects:[{id:'p',name:'旧项目',cards:[{
      id:'c',title:'旧卡',prose:'旧原文',promptText:'旧AI稿',
      layers:{hook:'h',image:'i',tags:{}},machine:{subject:'x'},tags:[],
      locks:[],meta:{},state:'used',createdAt:Date.now()
    }],images:[],memFails:[],memArchive:[],prefs:[],batchLog:[]}],
    current:0
  };
  const { ctx } = loadApp({ storageSeed:{ aigenlab_v0: JSON.stringify(legacy) } });
  assert.equal(ctx.S.schemaVersion, 16, '升到 16');
  assert.equal(ctx.S.projects.length, 1, '项目不丢');
  assert.equal(ctx.S.projects[0].cards[0].title, '旧卡', '卡片不丢');
  assert.equal(ctx.S.projects[0].cards[0].promptText, '旧AI稿', '原文不丢');
  // v3.15 生成行为字段补齐且不覆盖
  assert.equal(typeof ctx.S.avoidOn, 'boolean', '避让开关补齐');
  assert.equal(ctx.S.cxProfile.count, 0, '画像计数补齐');
  assert.equal(ctx.S.apiKey, 'k', '密钥不丢');
});
