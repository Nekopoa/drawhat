// 卡片解析：真格式 / 空格分隔 / 残缺格式
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./harness');

const app = loadApp();
const { ctx } = app;

test('解析真格式四段卡：标题/钩子/画面/原文齐全', () => {
  const text = `### 卡1·雨夜机械师
钩子｜雨夜里独行的机械师
画面｜她收起伞站在便利店门口，玻璃门后是暖黄的货架光
标签｜风格：写实、色调：冷
原文｜A mechanic folds a wet umbrella under warm store light at night.`;
  const r = ctx.parseCards(text, 'generic', '');
  assert.equal(r.cards.length, 3); // 补位到批大小 3
  const c = r.cards[0];
  assert.equal(c.title, '雨夜机械师');
  assert.match(c.layers.hook, /机械师/);
  assert.match(c.layers.image, /便利店/);
  assert.match(c.promptText, /mechanic folds/);
  assert.ok(c.machine && c.machine.subject);
});

test('解析空格分隔格式：钩子/画面用冒号也识别', () => {
  const text = `卡1：雨中的猫
钩子: 一只淋湿的猫蹲在台阶上
画面: 雨水顺着台阶往下流，路灯把影子拉长
原文｜A wet cat crouches on the steps in rain.`;
  const r = ctx.parseCards(text, 'generic', '');
  assert.ok(r.cards[0].layers.image.includes('台阶'));
  assert.ok(r.cards[0].promptText.includes('wet cat'));
});

test('解析残缺格式：无钩子无画面仍能兜底产出结构', () => {
  const text = `### 卡1·一句话
就一段自由文本，没有钩子画面标签行，只有画面描述站在窗边的人。`;
  const r = ctx.parseCards(text, 'generic', '');
  const c = r.cards[0];
  assert.ok(c.layers && typeof c.layers.image === 'string');
  assert.ok(c.promptText && c.promptText.length > 0);
  assert.ok(c.machine);
});

test('解析空文本：全部走本地补位且标 _fallback', () => {
  const r = ctx.parseCards('', 'generic', '');
  assert.equal(r.realCount, 0);
  assert.equal(r.filled, true);
  assert.ok(r.cards.every(c => c._fallback));
});
