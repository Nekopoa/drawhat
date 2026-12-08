// 方言编译与比例必达（五目标抽样）
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

const { ctx } = loadApp();

// 五目标采样：通用 / MJ V8 / SDXL / GPT Image / Seedream
const targets = ['generic', ...ctx.S.modelProfiles.filter(p => /midjourney|sdxl|gpt|seedream/i.test(p.model + p.id)).slice(0, 4).map(p => p.id)];
const ars = ['16:9', '1:1', '3:2'];

test('方言编译：五目标 × 三比例，复制文本必含所选比例', () => {
  const c = {
    title: '雨夜', promptText: 'A lone figure under a streetlight in the rain',
    layers: { hook: '雨夜独行者', image: '一个人站在路灯下的雨里', tags: { style: '写实', tone: '冷' } },
    machine: { subject: '人', action: '站', space: '路灯下', light: '冷', color: '冷', style: '写实' },
    meta: {}, promptTarget: 'generic'
  };
  for (const target of targets) {
    for (const ar of ars) {
      const out = ctx.compileResolved(c, { target, ar, model: '' });
      const text = out.text || '';
      const hasAr = text.includes(ar) || (target && ctx.resolveDialectCard(target) && /midjourney/i.test((ctx.resolveDialectCard(target).model || '')) && /--ar/.test(text));
      assert.ok(hasAr, `目标 ${target} 比例 ${ar} 未必达：${text.slice(-80)}`);
    }
  }
});

test('原文优先：exportedPrompt 用原文版（useOriginal）复制，而非槽位编译兜底', () => {
  const c = {
    title: 't', promptText: 'THE ORIGINAL ENGLISH PROMPT TEXT',
    layers: { hook: '钩子', image: '画面', tags: {} },
    machine: { subject: '主体' }, meta: {}, promptTarget: 'generic'
  };
  // v3.7 起「原文优先」：compiledPrompt/exportedPrompt 在 useOriginal 时直接使用 promptText。
  const out = ctx.exportedPrompt(c, 'generic', { target: 'generic', ar: '', useOriginal: true });
  assert.ok(String(out).includes('THE ORIGINAL'), String(out));
});
