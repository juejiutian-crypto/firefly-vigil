// tests/run-tests.js
// 运行：node tests/run-tests.js
// 不依赖任何测试框架。覆盖核心工具、数据表的一致性，以及模拟层的关键规则。
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { loadSim, listAssets, root } = require('./load-sim');

const FV = loadSim();
const E = FV.E;
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed++;
    console.log('  ✗ ' + name + '\n    ' + (err && err.stack ? err.stack.split('\n').slice(0, 3).join('\n    ') : err));
  }
}

function newWorld(seed) {
  const bus = new FV.EventBus();
  const world = new FV.World(bus);
  world.start(seed || 7);
  return world;
}

function run(world, seconds, onFrame) {
  const dt = 1 / 60;
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) {
    if (onFrame) onFrame(world, i);
    world.update(dt);
  }
}

console.log('核心工具');

test('EventBus：订阅、取消、emit 中途取消不乱序', () => {
  const bus = new FV.EventBus();
  const log = [];
  const offA = bus.on('x', (v) => { log.push('a' + v); offA(); });
  bus.on('x', (v) => log.push('b' + v));
  bus.emit('x', 1);
  bus.emit('x', 2);
  assert.deepStrictEqual(log, ['a1', 'b1', 'b2']);
  assert.strictEqual(bus.count('x'), 1);
});

test('EventBus：once 只触发一次，ctx 生效', () => {
  const bus = new FV.EventBus();
  const obj = { n: 0, inc() { this.n++; } };
  bus.once('y', obj.inc, obj);
  bus.emit('y');
  bus.emit('y');
  assert.strictEqual(obj.n, 1);
});

test('StateMachine：enter/exit 顺序、time 重置、未知状态报错', () => {
  const log = [];
  const states = {
    a: { enter: () => log.push('enter a'), exit: () => log.push('exit a'), update: (o, dt) => { o.t += dt; } },
    b: { enter: (o, ctx, prev) => log.push('enter b from ' + prev) },
  };
  const owner = { t: 0 };
  const sm = new FV.StateMachine(owner).configure(states, 'a', null);
  sm.update(0.5);
  assert.strictEqual(sm.time, 0.5);
  sm.set('b');
  assert.strictEqual(sm.time, 0);
  assert.deepStrictEqual(log, ['enter a', 'exit a', 'enter b from a']);
  assert.throws(() => sm.set('nope'));
});

test('Pool：取满返回 null，回收后可复用，count 准确', () => {
  const pool = new FV.Pool(3, () => ({}));
  const a = pool.spawn();
  const b = pool.spawn();
  const c = pool.spawn();
  assert.strictEqual(pool.spawn(), null);
  assert.strictEqual(pool.count, 3);
  pool.release(b);
  pool.release(b); // 重复回收无副作用
  assert.strictEqual(pool.count, 2);
  assert.strictEqual(pool.spawn(), b);
  assert.deepStrictEqual([a.slot, b.slot, c.slot], [0, 1, 2]);
});

test('SpatialHash：查询结果与暴力法一致（含负坐标）', () => {
  const rng = new FV.Rng(42);
  const hash = new FV.SpatialHash(80);
  const objs = [];
  for (let i = 0; i < 400; i++) {
    const o = { x: rng.range(-1500, 1500), y: rng.range(-1500, 1500) };
    objs.push(o);
    hash.insert(o);
  }
  const out = [];
  for (let k = 0; k < 50; k++) {
    const x = rng.range(-1500, 1500);
    const y = rng.range(-1500, 1500);
    const r = rng.range(10, 200);
    hash.query(x, y, r, out);
    const got = new Set(out);
    for (const o of objs) {
      const inside = (o.x - x) ** 2 + (o.y - y) ** 2 <= r * r;
      if (inside) assert.ok(got.has(o), '漏掉了范围内的对象');
    }
  }
  hash.clear();
  assert.strictEqual(hash.query(0, 0, 3000, out).length, 0);
});

test('Rng：同种子同序列，weighted 遵守权重', () => {
  const a = new FV.Rng(5);
  const b = new FV.Rng(5);
  for (let i = 0; i < 20; i++) assert.strictEqual(a.float(), b.float());
  const counts = { x: 0, y: 0 };
  for (let i = 0; i < 4000; i++) counts[a.weighted({ x: 3, y: 1 })]++;
  assert.ok(counts.x > counts.y * 2.3 && counts.x < counts.y * 3.9, JSON.stringify(counts));
});

console.log('数据表');

test('index.html 引用的脚本和样式文件都存在', () => {
  for (const f of listAssets()) {
    assert.ok(fs.existsSync(path.join(root, f)), '缺文件: ' + f);
  }
});

test('敌人：behavior 都有对应状态机，数值为正', () => {
  for (const id in FV.EnemyDefs) {
    const d = FV.EnemyDefs[id];
    assert.ok(FV.EnemyBehaviors[d.behavior], id + ' 的 behavior 不存在');
    assert.ok(d.hp > 0 && d.speed > 0 && d.radius > 0 && d.damage > 0, id + ' 数值异常');
    assert.ok(d.radius <= 50, 'maxEnemyR 需要覆盖 ' + id);
  }
});

test('武器：levels / notes 长度等于 maxLevel，都有开火逻辑', () => {
  for (const id in FV.WeaponDefs) {
    const d = FV.WeaponDefs[id];
    assert.strictEqual(d.levels.length, d.maxLevel, id);
    assert.strictEqual(d.notes.length, d.maxLevel, id);
    assert.strictEqual(typeof FV.WeaponSystem.Behaviors[id], 'function', id);
    if (id === 'orbit') {
      for (const L of d.levels) assert.ok(L.count <= FV.Config.MAX_ORBS);
    }
  }
  assert.ok(FV.WeaponDefs[FV.START_WEAPON]);
});

test('刷怪表：时间递增，引用的敌人存在，首领事件时间与配置一致', () => {
  const W = FV.Waves;
  for (let i = 1; i < W.segments.length; i++) assert.ok(W.segments[i].from > W.segments[i - 1].from);
  for (const s of W.segments) for (const id in s.mix) assert.ok(FV.EnemyDefs[id], id);
  for (let i = 1; i < W.events.length; i++) assert.ok(W.events[i].at >= W.events[i - 1].at);
  for (const ev of W.events) assert.ok(FV.EnemyDefs[ev.enemy], ev.enemy);
  const boss = W.events.find((e) => e.type === 'boss');
  assert.strictEqual(boss.at, FV.Config.BOSS_TIME);
  assert.strictEqual(FV.Director.segmentIndexAt(0, W.segments), 0);
  assert.strictEqual(FV.Director.segmentIndexAt(61, W.segments), 2);
  assert.strictEqual(FV.Director.segmentIndexAt(9999, W.segments), W.segments.length - 1);
});

test('经验曲线单调递增', () => {
  for (let l = 1; l < 60; l++) assert.ok(FV.Config.xpFor(l + 1) > FV.Config.xpFor(l));
});

console.log('模拟层');

test('开局状态：playing、1 把初始武器、满血', () => {
  const w = newWorld();
  assert.ok(w.flow.is('playing'));
  assert.strictEqual(w.weapons.length, 1);
  assert.strictEqual(w.player.hp, FV.Config.PLAYER.hp);
  assert.strictEqual(w.enemies.count, 0);
});

test('移动：斜向不加速，被竞技场边界挡住', () => {
  const w = newWorld();
  w.input.x = 1;
  w.input.y = 1;
  run(w, 1);
  const dist = Math.hypot(w.player.x, w.player.y);
  assert.ok(Math.abs(dist - FV.Config.PLAYER.speed) < 6, '1 秒位移 ' + dist);
  run(w, 30);
  assert.ok(w.player.x <= FV.Config.ARENA_W / 2 && w.player.y <= FV.Config.ARENA_H / 2);
});

test('冲刺：进入 dash 状态、期间无敌、有冷却', () => {
  const w = newWorld();
  w.dir.timer = 999; // 这条测试里不刷怪
  let dashed = 0;
  w.bus.on(E.PLAYER_DASH, () => dashed++);
  w.input.x = 1;
  w.input.dash = true;
  w.update(1 / 60);
  assert.ok(w.player.sm.is('dash'));
  assert.strictEqual(FV.Combat.damagePlayer(w, 10), false);
  run(w, 0.4);
  assert.ok(w.player.sm.is('normal'));
  w.input.dash = true;
  w.update(1 / 60);
  assert.ok(w.player.sm.is('normal'), '冷却中不能再冲刺');
  assert.strictEqual(dashed, 1);
});

test('受伤：有无敌帧；血量归零进入 gameover', () => {
  const w = newWorld();
  let died = 0;
  w.bus.on(E.PLAYER_DIED, () => died++);
  assert.strictEqual(FV.Combat.damagePlayer(w, 30), true);
  assert.strictEqual(FV.Combat.damagePlayer(w, 30), false);
  assert.strictEqual(w.player.hp, 70);
  w.player.invuln = 0;
  FV.Combat.damagePlayer(w, 999);
  w.update(1 / 60);
  assert.ok(w.flow.is('gameover'));
  assert.strictEqual(died, 1);
  const t = w.time;
  w.update(1 / 60);
  assert.strictEqual(w.time, t, 'gameover 后模拟停止');
});

test('萤光弹要自己开火：不按不打，按住朝瞄准方向打', () => {
  const w = newWorld();
  w.dir.timer = 999;
  w.player.invuln = 99;
  FV.EnemySystem.spawn(w, 'moth', 150, 0);
  let fired = 0;
  w.bus.on(E.WEAPON_FIRED, (id) => { if (id === 'bolt') fired++; });
  run(w, 2);
  assert.strictEqual(fired, 0, '不按开火键时不发射，即使敌人就在旁边');
  assert.strictEqual(w.projectiles.count, 0);

  // 朝正下方瞄准并按住：冷却早就好了，第一帧就出弹
  w.input.aimX = 0;
  w.input.aimY = 5; // 不必是单位向量
  w.input.fire = true;
  run(w, 1 / 60);
  assert.strictEqual(fired, 1, '按下的第一帧立刻发射');
  const shot = w.projectiles.items.find((s) => s.active);
  assert.ok(shot && Math.abs(shot.vx) < 1e-6 && shot.vy > 0, '子弹沿瞄准方向飞');
  assert.ok(Math.abs(w.player.aimX) < 1e-9 && Math.abs(w.player.aimY - 1) < 1e-9, '玩家身上记的是归一化后的方向');
  run(w, 1);
  const def = FV.WeaponDefs.bolt.levels[0];
  assert.ok(fired >= 2 && fired <= Math.ceil(1 / def.cd) + 2, '按住时按冷却连发: ' + fired);

  // 松开就停
  w.input.fire = false;
  const n = fired;
  run(w, 1);
  assert.strictEqual(fired, n, '松开后不再发射');
});

test('萤光弹瞄准了能打死敌人并掉落光尘，瞄歪了打不中', () => {
  const w = newWorld();
  w.dir.timer = 999;
  w.player.invuln = 99;
  const e = FV.EnemySystem.spawn(w, 'moth', 150, 0);
  e.speed = 0;
  let killed = 0;
  w.bus.on(E.ENEMY_KILLED, () => killed++);
  w.input.fire = true;
  w.input.aimX = -1; // 背对着敌人打
  w.input.aimY = 0;
  run(w, 2);
  assert.strictEqual(killed, 0, '朝反方向打不中');
  w.input.aimX = 1;
  run(w, 3);
  assert.strictEqual(killed, 1);
  assert.strictEqual(w.stats.kills, 1);
  assert.ok(w.pickups.count >= 1 || w.stats.xpCollected >= 1);
});

test('穿透弹不会对同一只敌人重复结算', () => {
  const w = newWorld();
  w.dir.timer = 999;
  w.weapons.length = 0;
  const e = FV.EnemySystem.spawn(w, 'brute', 60, 0);
  e.speed = 0;
  w.update(1 / 60); // 建立空间哈希
  const hp0 = e.hp;
  FV.ProjectileSystem.spawn(w, 'bolt', 0, 0, 300, 0, 7, 5, 9, 1, false, 0);
  run(w, 0.5);
  assert.strictEqual(hp0 - e.hp, 5);
});

test('升级流程：经验够了给出三选一但不暂停，选完立即生效', () => {
  const w = newWorld();
  w.dir.timer = 999;
  let offered = null;
  let levels = 0;
  w.bus.on(E.UPGRADE_OFFERED, (choices) => { offered = choices; });
  w.bus.on(E.LEVEL_UP, () => levels++);
  FV.Progression.addXp(w, FV.Config.xpFor(1));
  assert.strictEqual(levels, 1);
  w.update(1 / 60);
  assert.ok(w.flow.is('playing'), '升级不改变流程状态');
  assert.strictEqual(offered.length, 3);
  assert.strictEqual(new Set(offered.map((c) => c.kind + c.id)).size, 3, '三个选项互不相同');
  const t = w.time;
  w.update(1 / 60);
  assert.ok(w.time > t, '有选项挂着时游戏照常进行');
  assert.strictEqual(w.choices, offered, '没选之前选项不会被重抽');
  const pick = offered[0];
  assert.ok(!w.chooseUpgrade(7), '无效的序号被拒绝');
  w.pause();
  assert.ok(!w.chooseUpgrade(0), '暂停时不能选');
  w.resume();
  assert.ok(w.chooseUpgrade(0));
  assert.strictEqual(offered, null, '选完后通知界面收起');
  assert.strictEqual(w.choices, null);
  assert.ok(!w.chooseUpgrade(0), '没有选项时不能选');
  if (pick.kind === 'weapon') assert.strictEqual(FV.Progression.weaponLevel(w, pick.id), pick.level);
  else assert.strictEqual(w.passives[pick.id], pick.level);
});

test('连升多级会一组接一组给出，全部升满后给保底选项', () => {
  const w = newWorld();
  w.dir.timer = 999;
  FV.Progression.addXp(w, FV.Config.xpFor(1) + FV.Config.xpFor(2));
  w.update(1 / 60);
  assert.strictEqual(w.pendingLevels, 2);
  w.chooseUpgrade(0);
  assert.ok(w.choices && w.pendingLevels === 1, '还有一级没用掉，接着给下一组');
  w.chooseUpgrade(0);
  assert.ok(!w.choices && w.pendingLevels === 0);
  // 升满所有项目
  let guard = 0;
  while (FV.Progression.candidates(w).length > 0 && guard++ < 200) {
    FV.Progression.apply(w, FV.Progression.candidates(w)[0]);
  }
  const choices = FV.Progression.rollChoices(w, 3);
  assert.strictEqual(choices.length, 1);
  assert.strictEqual(choices[0].kind, 'heal');
  for (const id in FV.WeaponDefs) assert.strictEqual(FV.Progression.weaponLevel(w, id), FV.WeaponDefs[id].maxLevel);
});

test('被动加成按表生效', () => {
  const w = newWorld();
  const base = FV.Config.PLAYER;
  w.passives = { vitality: 2, swift: 1, might: 3, haste: 2, regen: 1, magnet: 1 };
  FV.Progression.recompute(w);
  const s = w.player.stats;
  assert.strictEqual(s.maxHp, base.hp + 40);
  assert.ok(Math.abs(s.speed - base.speed * 1.07) < 1e-9);
  assert.ok(Math.abs(s.damageMul - 1.36) < 1e-9);
  assert.ok(Math.abs(s.cdMul - 0.93 * 0.93) < 1e-9);
  assert.ok(Math.abs(s.regen - 0.6) < 1e-9);
});

test('暂停 / 继续只在合法状态下生效', () => {
  const w = newWorld();
  assert.ok(w.pause());
  assert.ok(!w.pause());
  const t = w.time;
  w.update(1 / 60);
  assert.strictEqual(w.time, t);
  assert.ok(w.resume());
  assert.ok(!w.resume());
});

test('疾影状态机：接近 → 蓄力 → 冲撞 → 恢复', () => {
  const w = newWorld();
  w.dir.timer = 999;
  w.weapons.length = 0;
  const e = FV.EnemySystem.spawn(w, 'dasher', 400, 0);
  const seen = new Set();
  run(w, 6, () => { seen.add(e.sm.name); w.player.invuln = 1; });
  for (const s of ['approach', 'windup', 'charge', 'recover']) assert.ok(seen.has(s), '缺少状态 ' + s);
});

test('孢影会开火，光脉冲能抹掉敌方子弹', () => {
  const w = newWorld();
  w.dir.timer = 999;
  w.weapons.length = 0;
  FV.EnemySystem.spawn(w, 'spitter', 320, 0);
  let shots = 0;
  w.bus.on(E.ENEMY_SHOT, () => shots++);
  run(w, 3, () => { w.player.invuln = 1; });
  assert.ok(shots >= 1);
  // 放一颗敌弹在身边，再装上光脉冲
  FV.ProjectileSystem.spawn(w, 'ebullet', 40, 0, 0, 0, 7, 5, 0, 5, true, 0);
  const before = w.projectiles.count;
  const nova = FV.WeaponSystem.createInstance('nova');
  nova.t = 0;
  w.weapons.push(nova);
  w.update(1 / 60);
  assert.ok(w.projectiles.count < before);
});

test('首领按时登场，撑到时间进入 victory 且清场', () => {
  const w = newWorld(3);
  let boss = 0;
  w.bus.on(E.BOSS_SPAWNED, () => boss++);
  // 无敌挂机跑完整局
  run(w, FV.Config.RUN_SECONDS + 1, (world) => {
    world.player.invuln = 1;
    if (world.choices) world.chooseUpgrade(0);
  });
  assert.strictEqual(boss, 1);
  assert.ok(w.flow.is('victory'), '当前流程: ' + w.flow.name);
  assert.strictEqual(w.enemies.count, 0);
  assert.ok(w.stats.won);
});

test('池不会被撑爆，实体坐标始终是有限数', () => {
  const w = newWorld(11);
  let maxE = 0;
  run(w, 200, (world, i) => {
    world.player.invuln = 1;
    world.input.x = Math.cos(i / 90);
    world.input.y = Math.sin(i / 70);
    world.input.fire = i % 240 < 200;
    world.input.aimX = Math.cos(i / 37);
    world.input.aimY = Math.sin(i / 37);
    if (world.choices) world.chooseUpgrade(i % 3) || world.chooseUpgrade(0);
    if (i % 30 === 0) {
      maxE = Math.max(maxE, world.enemies.count);
      for (const e of world.enemies.items) {
        if (e.active) assert.ok(Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp));
      }
      assert.ok(Number.isFinite(world.player.x) && Number.isFinite(world.player.hp));
    }
  });
  assert.ok(maxE <= FV.Config.MAX_ENEMIES);
  assert.ok(w.projectiles.count <= FV.Config.MAX_PROJECTILES);
  assert.ok(w.pickups.count <= FV.Config.MAX_PICKUPS);
});

console.log('\n' + passed + ' 通过，' + failed + ' 失败');
process.exit(failed ? 1 : 0);
