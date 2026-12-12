// tests/headless-smoke.js
// 可选的整合测试：在 Node 里用 jsdom 模拟浏览器环境，加载真正的 index.html 和 Phaser，
// 走“点开始 → 打完整局（边打边在顶部选强化）→ 结算 → 再来一局 → 暂停 → 回菜单”的完整流程，检查表现层和界面层有没有运行时错误。
// 画布用的是假的 2D 上下文，所以它验证的是“代码能跑通、引擎 API 用对了”，不是“画面好不好看”。
//
// 运行前需要 jsdom（游戏本身不需要）：
//   npm install jsdom
//   node tests/headless-smoke.js
// 也可以用环境变量 JSDOM_PATH 指向已安装的 jsdom 目录。
'use strict';
const path = require('path');

let JSDOM, VirtualConsole;
try {
  ({ JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || 'jsdom'));
} catch (err) {
  console.log('未安装 jsdom，跳过整合测试。（npm install jsdom 后再运行）');
  process.exit(0);
}

const root = path.join(__dirname, '..');
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 假的 Canvas 2D 上下文：任何方法都能调，少数有返回值的给出合理结果 ----
function makeContext(canvas) {
  const noop = () => {};
  const gradient = { addColorStop: noop };
  const target = {
    canvas,
    globalAlpha: 1, globalCompositeOperation: 'source-over',
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10,
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    shadowBlur: 0, shadowColor: 'rgba(0,0,0,0)', shadowOffsetX: 0, shadowOffsetY: 0,
    imageSmoothingEnabled: true,
    measureText: (t) => ({
      width: String(t).length * 9,
      actualBoundingBoxAscent: 12, actualBoundingBoxDescent: 4,
      actualBoundingBoxLeft: 0, actualBoundingBoxRight: String(t).length * 9,
    }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => ({ setTransform: noop }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    getContextAttributes: () => ({}),
    getLineDash: () => [],
    isPointInPath: () => false,
  };
  return new Proxy(target, {
    get(t, prop) {
      if (prop in t) return t[prop];
      return noop;
    },
    set(t, prop, value) {
      t[prop] = value;
      return true;
    },
  });
}

async function main() {
  const virtualConsole = new VirtualConsole();
  virtualConsole.on('jsdomError', (e) => {
    const msg = String((e && e.detail && e.detail.stack) || (e && e.stack) || e);
    if (/Not implemented: (HTMLCanvasElement|window\.(focus|scrollTo))/.test(msg)) return;
    errors.push('jsdomError: ' + msg.split('\n').slice(0, 4).join(' | '));
  });
  virtualConsole.on('error', (...a) => errors.push('console.error: ' + a.map(String).join(' ').slice(0, 400)));
  virtualConsole.on('warn', (...a) => console.log('  [页面 warn] ' + a.map(String).join(' ').slice(0, 200)));

  const dom = await JSDOM.fromFile(path.join(root, 'index.html'), {
    runScripts: 'dangerously',
    resources: 'usable',
    pretendToBeVisual: true,
    virtualConsole,
    beforeParse(window) {
      window.HTMLCanvasElement.prototype.getContext = function (type) {
        if (type !== '2d') return null; // 没有 WebGL，引擎会自动退回 Canvas 渲染
        if (!this.__ctx) this.__ctx = makeContext(this);
        return this.__ctx;
      };
      window.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,';
      // 引擎用这个全局名判断“浏览器支持 Canvas”
      if (!window.CanvasRenderingContext2D) window.CanvasRenderingContext2D = function CanvasRenderingContext2D() {};
      // jsdom 不解码图片：让引擎内置的几张 base64 小图“立刻加载完成”
      Object.defineProperty(window.HTMLImageElement.prototype, 'src', {
        configurable: true,
        get() { return this.__src || ''; },
        set(v) {
          this.__src = v;
          setTimeout(() => { if (typeof this.onload === 'function') this.onload({ target: this }); }, 0);
        },
      });
      Object.defineProperty(window.HTMLImageElement.prototype, 'width', { configurable: true, get: () => 32 });
      Object.defineProperty(window.HTMLImageElement.prototype, 'height', { configurable: true, get: () => 32 });
      window.addEventListener('error', (ev) => {
        errors.push('uncaught: ' + ((ev.error && ev.error.stack) || ev.message || '').split('\n').slice(0, 4).join(' | '));
      });
    },
  });

  const window = dom.window;
  const doc = window.document;
  const $ = (id) => doc.getElementById(id);
  const visible = (id) => !$(id).hidden;
  const key = (type, code) => window.dispatchEvent(new window.KeyboardEvent(type, { code, bubbles: true }));
  const click = (id) => $(id).dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
  // jsdom 不一定有 PointerEvent：用 MouseEvent 补上指针字段
  const pointer = (type, target, x, y, extra) => {
    const ev = new window.MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: (extra && extra.button) || 0 });
    Object.defineProperty(ev, 'pointerType', { value: (extra && extra.pointerType) || 'mouse' });
    Object.defineProperty(ev, 'pointerId', { value: (extra && extra.pointerId) || 1 });
    target.dispatchEvent(ev);
  };
  const check = (cond, msg) => { if (!cond) errors.push('检查失败: ' + msg); else console.log('  ✓ ' + msg); };

  // 等脚本加载完、引擎启动、场景创建
  let app = null;
  for (let i = 0; i < 200 && !(app && app.game && app.game.isRunning && app.game.scene.isActive('Game')); i++) {
    await sleep(25);
    app = window.FV && window.FV.app;
  }
  if (!app || !app.game || !app.game.scene.isActive('Game')) {
    errors.push('引擎或场景没有启动');
    return finish(dom);
  }
  const FV = window.FV;
  const game = app.game;
  const world = app.world;
  console.log('引擎已启动，渲染器: ' + (game.renderer.type === window.Phaser.CANVAS ? 'Canvas' : game.renderer.type) + '，Phaser ' + window.Phaser.VERSION);

  // 接管主循环：自己按固定步长喂帧，几秒钟跑完 5 分钟的对局
  game.loop.stop();
  let now = 1000;
  const frames = (n, each) => {
    for (let i = 0; i < n; i++) {
      if (each) each(i);
      now += 1000 / 60;
      game.step(now, 1000 / 60);
      if (errors.length) return false;
    }
    return true;
  };

  frames(30);
  check(visible('screen-menu') && !visible('hud'), '启动后停在主菜单');

  // ---- 第一局：无敌挂着跑到天亮，把所有武器、敌人、特效的渲染路径都走一遍 ----
  click('btn-start');
  check(world.flow.is('playing') && visible('hud') && !visible('screen-menu'), '点“开始守夜”进入对局，显示 HUD');

  // 萤光弹要自己打：先不按，确认不会自动发射；再用鼠标瞄准、按住左键
  let bolts = 0;
  app.bus.on(FV.E.WEAPON_FIRED, (id) => { if (id === 'bolt') bolts++; });
  frames(45, () => { world.player.invuln = 1; });
  check(bolts === 0 && world.projectiles.count === 0, '不按鼠标时萤光弹不会自动发射');
  check($('app').classList.contains('aiming'), '对局中鼠标显示为准星');
  const scene = game.scene.getScene('Game');
  const pc = scene.playerClient({ x: 0, y: 0 });
  pointer('pointermove', window, pc.x, pc.y + 300);
  frames(2, () => { world.player.invuln = 1; });
  check(world.player.aimY > 0.99 && bolts === 0, '鼠标移到玩家正下方，瞄准方向朝下，只移动不发射');
  pointer('pointerdown', $('game'), pc.x + 300, pc.y);
  frames(2, () => { world.player.invuln = 1; });
  const shot = world.projectiles.items.find((p) => p.active && p.kind === 'bolt');
  check(bolts === 1 && shot && shot.vx > 0 && Math.abs(shot.vy) < 1, '按下左键立刻朝鼠标方向（正右）发射');
  check(scene.aimMark.visible && scene.aimMark.x > world.player.x, '瞄准箭头在玩家身前');
  pointer('pointerup', window, pc.x + 300, pc.y);
  const fired = bolts;
  frames(60, () => { world.player.invuln = 1; });
  check(bolts === fired, '松开左键后停火');
  pointer('pointerdown', $('game'), pc.x + 300, pc.y); // 之后整局按住不放，每秒换个方向

  const dirs = ['KeyD', 'KeyS', 'KeyA', 'KeyW'];
  let held = null;
  let levelUps = 0;
  let sawBossBar = false;
  let maxSprites = 0;
  let guard = 0;
  let upgradeChecked = false;
  while (world.flow.is('playing')) {
    if (++guard > 400) { errors.push('第一局没有按时结束'); break; }
    if (world.choices) {
      // 升级不暂停：顶部出现三选一，对局照常进行
      if (!upgradeChecked) {
        upgradeChecked = true;
        const t0 = world.time;
        check(world.flow.is('playing') && visible('upgrade-bar') && $('cards').children.length === 3, '升级时顶部出现三选一，对局没有暂停');
        frames(20, () => { world.player.invuln = 1; });
        check(world.time > t0 && world.choices, '没选之前时间照常走，选项一直挂着');
      }
      await sleep(270); // 新选项出现后有 250ms 防误触
      const before = world.choices;
      if (levelUps % 2 === 0) $('cards').children[levelUps % $('cards').children.length].dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      else key('keydown', 'Digit1'), key('keyup', 'Digit1');
      if (world.choices === before) { errors.push('选强化没有生效'); break; }
      if (levelUps === 0) check(world.choices ? $('cards').children.length === 3 : !visible('upgrade-bar'), '选完后提醒收起（还有待选的就换下一组）');
      levelUps++;
      continue;
    }
    const ok = frames(60, (i) => {
      world.player.invuln = 1; // 这一局只测流程，不让它死
      if (i === 0) {
        if (held) key('keyup', held);
        held = dirs[Math.floor(world.time / 2) % 4];
        key('keydown', held);
      }
      if (i % 6 === 0) {
        // 鼠标指向最近的敌人（没有敌人就原地转圈）
        const c = scene.playerClient({ x: 0, y: 0 });
        const t = FV.Combat.nearestEnemy(world, world.player.x, world.player.y, 640, 0);
        const ax = t ? t.x - world.player.x : Math.cos(world.time);
        const ay = t ? t.y - world.player.y : Math.sin(world.time);
        const al = Math.hypot(ax, ay) || 1;
        pointer('pointermove', window, c.x + (ax / al) * 200, c.y + (ay / al) * 200);
      }
      if (i === 30) { key('keydown', 'Space'); key('keyup', 'Space'); }
    });
    if (!ok) break;
    if (visible('boss-bar')) sawBossBar = true;
    // 首领登场 20 秒后直接打掉它，走一遍“击败首领”的表现和界面
    if (world.bossAlive && world.time > FV.Config.BOSS_TIME + 20) {
      const boss = world.enemies.items.find((e) => e.active && e.def.boss);
      FV.Combat.damageEnemy(world, boss, 1e9, 0, 0);
      if (!frames(30, () => { world.player.invuln = 1; })) break;
      check(world.stats.bossKilled && !visible('boss-bar'), '击败首领后血条收起');
    }
    maxSprites = Math.max(maxSprites, game.scene.getScene('Game').children.length);
  }
  if (held) key('keyup', held);
  pointer('pointerup', window, 0, 0);
  frames(30);
  check(bolts > 200, '整局按住鼠标打出了 ' + bolts + ' 轮萤光弹');
  check(world.flow.is('victory'), '撑满 ' + FV.Config.RUN_SECONDS + ' 秒进入胜利（当前: ' + world.flow.name + '）');
  check(visible('screen-result') && $('result-title').textContent === '天亮了', '结算界面显示“天亮了”');
  check(levelUps >= 10, '整局升级了 ' + levelUps + ' 次');
  check(sawBossBar, '首领登场时出现血条');
  check(world.weapons.length >= 2, '拿到了多把武器: ' + world.weapons.map((w) => w.id + w.level).join(', '));
  check($('loadout').children.length >= 2, 'HUD 装备栏有内容');
  console.log('  场景对象峰值: ' + maxSprites + '，击退 ' + world.stats.kills);

  // ---- 第二局：站着不动等阵亡，测失败流程 ----
  click('btn-again');
  check(world.flow.is('playing') && world.time < 1 && world.enemies.count === 0, '“再来一局”重置了状态');
  guard = 0;
  while (world.flow.is('playing')) {
    if (++guard > 200) { errors.push('第二局没有阵亡'); break; }
    if (!frames(60)) break; // 不选强化也不动：升级提醒挂着，照样会被围死
  }
  frames(10);
  check(world.flow.is('gameover') && $('result-title').textContent === '光熄灭了', '站桩会阵亡并显示失败结算（' + world.stats.time.toFixed(0) + ' 秒）');
  check(!visible('upgrade-bar'), '结算时升级提醒已收起');

  // ---- 第三局：暂停 / 继续 / 静音 / 回主菜单 ----
  key('keydown', 'Enter'); key('keyup', 'Enter');
  check(world.flow.is('playing'), '回车键重新开始');
  frames(120, () => { world.player.invuln = 1; });
  // 触屏双摇杆：左半屏移动，右半屏瞄准并发射
  const W = window.innerWidth;
  const T1 = { pointerType: 'touch', pointerId: 11 };
  const T2 = { pointerType: 'touch', pointerId: 12 };
  const x0 = world.player.x;
  bolts = 0;
  pointer('pointerdown', $('game'), W * 0.2, 300, T1);
  pointer('pointermove', window, W * 0.2 - 50, 300, T1);
  frames(20, () => { world.player.invuln = 1; });
  check(world.player.x < x0 && !$('stick').hidden && bolts === 0, '触屏左半屏拖动：向左移动，不发射');
  pointer('pointerdown', $('game'), W * 0.8, 300, T2);
  frames(5, () => { world.player.invuln = 1; });
  check(bolts === 0 && !$('aim-stick').hidden, '右半屏只按下不拖：出现瞄准摇杆，还不发射');
  pointer('pointermove', window, W * 0.8, 300 - 50, T2);
  frames(20, () => { world.player.invuln = 1; });
  check(bolts >= 1 && world.player.aimY < -0.99, '右半屏向上拖：朝上瞄准并发射');
  pointer('pointerup', window, W * 0.8, 250, T2);
  pointer('pointerup', window, W * 0.2 - 50, 300, T1);
  const fired3 = bolts;
  frames(40, () => { world.player.invuln = 1; });
  check(bolts === fired3 && $('stick').hidden && $('aim-stick').hidden, '手指都抬起后停火，摇杆收起');
  key('keydown', 'Escape'); key('keyup', 'Escape');
  const t = world.time;
  frames(30);
  check(world.flow.is('paused') && visible('screen-pause') && world.time === t, 'Esc 暂停，时间停住');
  check(visible('hud'), '暂停时 HUD 还在');
  click('btn-resume');
  frames(10, () => { world.player.invuln = 1; });
  check(world.flow.is('playing') && world.time > t, '“继续”恢复对局');
  key('keydown', 'KeyM'); key('keyup', 'KeyM');
  check($('btn-mute').classList.contains('off') === app.audio.muted, 'M 键切换静音，按钮状态同步');
  window.dispatchEvent(new window.Event('blur'));
  check(world.flow.is('paused'), '窗口失焦自动暂停');
  click('btn-quit');
  frames(10);
  check(world.flow.is('idle') && visible('screen-menu') && !visible('hud'), '“回到主菜单”正常');
  check($('fatal').hidden, '没有弹出错误提示');
  check($('best-text').textContent.indexOf('最好成绩') === 0, '主菜单显示最好成绩: ' + $('best-text').textContent);

  finish(dom);
}

function finish(dom) {
  try { dom.window.close(); } catch (e) { /* 忽略 */ }
  if (errors.length) {
    console.log('\n整合测试失败（' + errors.length + '）:');
    for (const e of errors.slice(0, 12)) console.log('  ✗ ' + e);
    process.exit(1);
  }
  console.log('\n整合测试通过');
  process.exit(0);
}

main().catch((err) => {
  console.log('整合测试异常: ' + (err && err.stack ? err.stack : err));
  process.exit(1);
});
