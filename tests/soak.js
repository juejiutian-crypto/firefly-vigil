// tests/soak.js
// 运行：node tests/soak.js [局数] [bot] [反应秒数]      bot = evade（默认，会走位）| idle（站桩）
// 用一个简单的机器人整局整局地跑模拟，用来调平衡、测性能、抓只在后期才出现的异常。
'use strict';
const { loadSim } = require('./load-sim');
const FV = loadSim();

const runs = parseInt(process.argv[2] || '20', 10);
const botName = process.argv[3] || 'evade';
const REACT = parseFloat(process.argv[4] || '1.2'); // 看到升级选项后多久才选（秒）

// 走位机器人：远离附近敌人的“压力中心”，安全时去捡最近的光尘；被近身就冲刺
function evadeBot(world, frame) {
  const p = world.player;
  let ax = 0;
  let ay = 0;
  let danger = 0;
  for (const e of world.enemies.items) {
    if (!e.active) continue;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 170) continue;
    const wgt = (170 - d) / 170;
    ax += (dx / d) * wgt * wgt;
    ay += (dy / d) * wgt * wgt;
    if (d < 70) danger++;
  }
  for (const s of world.projectiles.items) {
    if (!s.active || !s.hostile) continue;
    const dx = p.x - s.x;
    const dy = p.y - s.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d > 150) continue;
    ax += (dx / d) * 0.8;
    ay += (dy / d) * 0.8;
  }
  // 别被逼到墙角
  ax -= (p.x / (FV.Config.ARENA_W / 2)) * 0.6;
  ay -= (p.y / (FV.Config.ARENA_H / 2)) * 0.6;
  const press = Math.hypot(ax, ay);
  if (press < 0.45) {
    let best = null;
    let bd = 520 * 520;
    for (const k of world.pickups.items) {
      if (!k.active) continue;
      const d2 = (k.x - p.x) ** 2 + (k.y - p.y) ** 2;
      if (d2 < bd) { bd = d2; best = k; }
    }
    if (best) {
      const gd = Math.sqrt(bd) || 1;
      ax += ((best.x - p.x) / gd) * 0.9;
      ay += ((best.y - p.y) / gd) * 0.9;
    }
  }
  // 射击：一直按着开火，瞄最近的敌人（和真人一样只能朝一个方向打）
  const tgt = FV.Combat.nearestEnemy(world, p.x, p.y, 640, 0);
  if (tgt) {
    world.input.aimX = tgt.x - p.x;
    world.input.aimY = tgt.y - p.y;
  }
  world.input.fire = true;
  const len = Math.hypot(ax, ay);
  world.input.x = len > 0.01 ? ax / len : 0;
  world.input.y = len > 0.01 ? ay / len : 0;
  if (danger >= 2 && frame % 6 === 0) world.input.dash = true;
}

function idleBot(world) {
  world.input.x = 0;
  world.input.y = 0;
}

const bot = botName === 'idle' ? idleBot : evadeBot;
const dt = 1 / 60;
const results = [];
let worstFrameMs = 0;
let totalFrames = 0;
const t0 = process.hrtime.bigint();

for (let r = 0; r < runs; r++) {
  const world = new FV.World(new FV.EventBus());
  const pickRng = new FV.Rng(1000 + r);
  world.start(100 + r);
  let frame = 0;
  let maxEnemies = 0;
  let offeredFor = 0;
  while (world.flow.is('playing')) {
    // 升级不暂停：模拟真人要花一点时间看选项（REACT 秒后才选）
    if (world.choices) {
      offeredFor += dt;
      if (offeredFor >= REACT) {
        world.chooseUpgrade(pickRng.int(0, world.choices.length - 1));
        offeredFor = 0;
      }
    } else {
      offeredFor = 0;
    }
    bot(world, frame);
    const f0 = process.hrtime.bigint();
    world.update(dt);
    const ms = Number(process.hrtime.bigint() - f0) / 1e6;
    if (frame > 600 && ms > worstFrameMs) worstFrameMs = ms; // 跳过 JIT 预热
    frame++;
    totalFrames++;
    if (world.enemies.count > maxEnemies) maxEnemies = world.enemies.count;
    if (frame > 60 * 400) throw new Error('对局没有按时结束');
  }
  results.push({
    won: world.flow.is('victory'),
    time: world.stats.time,
    level: world.player.level,
    kills: world.stats.kills,
    boss: world.stats.bossKilled,
    taken: world.stats.damageTaken,
    maxEnemies,
  });
}

const elapsedMs = Number(process.hrtime.bigint() - t0) / 1e6;
const wins = results.filter((x) => x.won).length;
const avg = (f) => (results.reduce((s, x) => s + f(x), 0) / results.length).toFixed(1);
const deaths = results.filter((x) => !x.won).map((x) => Math.round(x.time)).sort((a, b) => a - b);

console.log('机器人: ' + botName + '，局数: ' + runs);
console.log('通关率: ' + wins + '/' + runs + '，击败首领: ' + results.filter((x) => x.boss).length + ' 局');
console.log('平均存活 ' + avg((x) => x.time) + ' 秒，平均等级 ' + avg((x) => x.level) + '，平均击杀 ' + avg((x) => x.kills) + '，平均承伤 ' + avg((x) => x.taken));
console.log('阵亡时间（秒）: ' + (deaths.join(', ') || '无'));
console.log('场上敌人峰值: ' + Math.max(...results.map((x) => x.maxEnemies)));
console.log('模拟耗时: 平均每帧 ' + (elapsedMs / totalFrames).toFixed(3) + ' ms，最慢一帧 ' + worstFrameMs.toFixed(2) + ' ms（60 帧预算 16.7 ms）');
