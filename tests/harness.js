// 零依赖测试夹具：用 node:vm + 最小 DOM/localStorage/fetch 桩，在"无浏览器、无网络"环境加载构建产物 script。
// 全部桩都是内存实现；fetch 一律拒绝（测试里再按需覆盖为抓请求桩）。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function makeEl() {
  const t = {
    style: {}, dataset: {}, children: [], _listeners:{},
    classList: { add(){}, remove(){}, toggle(){}, contains(){return false} },
    // v3.17.1：记录监听器并支持派发，供「真点击」回归测试走真实事件委托
    addEventListener(type,fn){(this._listeners[type]=this._listeners[type]||[]).push(fn)},
    removeEventListener(type,fn){const a=this._listeners[type]||[];const i=a.indexOf(fn);if(i>=0)a.splice(i,1)},
    dispatch(type,ev){(this._listeners[type]||[]).slice().forEach(fn=>fn(ev));return true},
    appendChild(x){this.children.push(x)},
    querySelector(){return makeEl()}, querySelectorAll(){return []},
    getContext(){return {drawImage(){}}}, toDataURL(){return 'data:image/jpeg;base64,x'},
    setAttribute(){}, getAttribute(){return null}, focus(){}, remove(){}, click(){},
    getBoundingClientRect(){return {width:1,height:1,right:1,bottom:1,left:0,top:0}},
    insertAdjacentHTML(){}, scrollIntoView(){}, closest(){return null}
  };
  return new Proxy(t, {
    get(o,k){ if(k in o)return o[k]; if(['innerHTML','textContent','value','src','href','title'].includes(k))return ''; return makeEl() },
    set(o,k,v){o[k]=v;return true}
  });
}

function makeLocalStorage() {
  return {
    _d:{},
    getItem(k){return Object.prototype.hasOwnProperty.call(this._d,k)?this._d[k]:null},
    setItem(k,v){this._d[k]=String(v)},
    removeItem(k){delete this._d[k]},
    key(i){return Object.keys(this._d)[i]||null},
    clear(){this._d={}},
    get length(){return Object.keys(this._d).length}
  };
}

// opts: { htmlPath, storageSeed, fetchImpl, onLoad }
function loadApp(opts = {}) {
  const htmlPath = opts.htmlPath || path.join(__dirname, '..', 'index.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const scripts = html.match(/<script>([\s\S]*?)<\/script>/g) || [];
  const script = scripts[scripts.length - 1].replace(/^<script>/, '').replace(/<\/script>$/, '');

  const storage = makeLocalStorage();
  if (opts.storageSeed) Object.assign(storage._d, opts.storageSeed);

  const requests = [];
  const defaultFetch = () => Promise.reject(new Error('network disabled in test'));

  // 元素按 id 缓存：产品代码绑定 click 委托拿到的 #cards，与测试派发事件拿到的是同一节点
  const _els={};
  const document = {
    getElementById(id){return _els[id]||(_els[id]=makeEl())}, querySelector(){return makeEl()}, querySelectorAll(){return []},
    createElement(){return makeEl()}, addEventListener(){}, removeEventListener(){},
    body:makeEl(), documentElement:makeEl()
  };
  const ctx = {
    console, document, localStorage:storage,
    window:{addEventListener(){}, innerWidth:1360, innerHeight:900},
    navigator:{clipboard:{writeText(){return Promise.resolve()}}},
    Image:function(){this.src=''; this.onload=null; this.onerror=null},
    setTimeout, clearTimeout, setInterval, clearInterval,
    Promise, JSON, Math, Date, Set, Map, WeakMap, Array, Object, String, Number, Boolean,
    RegExp, Error, TypeError, structuredClone, parseInt, parseFloat, isNaN, isFinite,
    encodeURIComponent, decodeURIComponent, URL, TextEncoder, TextDecoder,
    alert(){}, confirm(){return true}, prompt(){return ''},
    fetch: opts.fetchImpl || defaultFetch,
    FileReader:function(){}, DataTransfer:function(){}, Blob:function(){},
    requestAnimationFrame(f){ if(typeof f==='function') f(0) }
  };
  ctx.globalThis = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  // 顶层 let/const（S/ui/POOL/SCHEMA_VERSION 等）是词法声明，不会自动挂到 context 对象。
  // 在末尾追加桥接，把它们暴露为同名全局属性；getter 返回同一对象引用，测试可改其内部属性。
  const bridge = `
    ;(function(){
      const def=(k,g,s)=>{try{Object.defineProperty(globalThis,k,{get:g,set:s,configurable:true})}catch(e){}};
      def('S',()=>S,v=>{S=v});
      def('ui',()=>ui);
      def('SCHEMA_VERSION',()=>SCHEMA_VERSION);
      def('POOL',()=>POOL);
      def('DEFAULT',()=>DEFAULT);
      def('CHECK_RULES',()=>CHECK_RULES);
      // v3.12 Roll：仅词法 const 需要桥接。函数声明本身已是 globalThis 属性，
      // 若也用 getter 桥接会让 getter 的 ()=>fn 解析回自身而无限递归——切勿桥接函数名。
      def('ROLL_SLOT_DEFS',()=>ROLL_SLOT_DEFS);
      def('ROLL_WORDS',()=>ROLL_WORDS);
      def('ROLL_BY_SLOT',()=>ROLL_BY_SLOT);
      def('ROLL_BY_WORD',()=>ROLL_BY_WORD);
      def('ROLL_GRAPH',()=>ROLL_GRAPH);
      def('ROLL_MUTEX',()=>ROLL_MUTEX);
      def('ROLL_SKELETON',()=>ROLL_SKELETON);
      def('ROLL_DETAIL',()=>ROLL_DETAIL);
      def('ROLL_SEED_RULE',()=>ROLL_SEED_RULE);
      // v3.13：新增词法常量桥接（供 DIALECT/DIRECTOR/DIM_GROUPS/体检测试断言）
      def('DIM_GROUPS',()=>DIM_GROUPS);
      def('WN',()=>WN);
      def('DIRECTOR_PROMPT',()=>DIRECTOR_PROMPT);
      def('NO_TEXT_RULE',()=>NO_TEXT_RULE);
      def('DETAIL_RULES',()=>DETAIL_RULES);
      def('VERSION_CARDS',()=>VERSION_CARDS);
      // v3.14：候选/用途常量（词法 const）；函数声明自动挂 globalThis，无需桥接。
      def('PURPOSE_OPTIONS',()=>PURPOSE_OPTIONS);
      def('CANDIDATE_SEEDS',()=>CANDIDATE_SEEDS);
      // v3.15：生成行为常量（词法 const）；函数声明自动挂 globalThis，无需桥接。
      def('COMPLEXITY',()=>COMPLEXITY);
      def('AVOID_SCENE_WORDS',()=>AVOID_SCENE_WORDS);
      def('AVOID_DESIGN_WORDS',()=>AVOID_DESIGN_WORDS);
      def('AVOID_ELEMENT_LEX',()=>AVOID_ELEMENT_LEX);
      def('BIAS_POOL',()=>BIAS_POOL);
      def('FAR_SCENE',()=>FAR_SCENE);
      def('DIM_MUTATION',()=>DIM_MUTATION);
      def('SURPRISE_SRC_CN',()=>SURPRISE_SRC_CN);
    })();
  `;
  vm.runInContext(script + bridge, ctx, { filename: 'index.html<script>' });
  if (typeof opts.onLoad === 'function') opts.onLoad(ctx);
  return { ctx, storage, requests };
}

module.exports = { loadApp, makeLocalStorage, makeEl };
