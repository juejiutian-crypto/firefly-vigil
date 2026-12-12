// src/app/main.js
// 应用入口：把各层装配起来，并把界面意图（UI_*）翻译成对模拟层的调用。
// 依赖方向：app → ui / view → sim → core，反向只通过事件。
(function (FV) {
  'use strict';
  const E = FV.E;

  function showFatal(message) {
    const el = document.getElementById('fatal');
    if (!el) return;
    el.hidden = false;
    el.textContent = '游戏出错了：' + message;
  }

  window.addEventListener('error', (ev) => {
    showFatal((ev.message || '未知错误') + (ev.filename ? ' @ ' + ev.filename.split('/').pop() + ':' + ev.lineno : ''));
  });

  function boot() {
    if (typeof Phaser === 'undefined') {
      showFatal('没有加载到引擎文件 vendor/phaser.min.js，请确认整个文件夹都在。');
      return;
    }

    const bus = new FV.EventBus();
    const world = new FV.World(bus);
    const storage = new FV.Storage();
    const audio = new FV.AudioSystem(bus);
    const root = document.getElementById('app');
    const input = new FV.InputController(bus, root);
    const hud = new FV.Hud(bus, world);
    const screens = new FV.Screens(bus, world, storage);
    const app = { bus, world, storage, audio, input, hud, screens, game: null };

    audio.setMuted(storage.data.muted);

    // ---- 界面意图 → 游戏动作 ----
    let offeredAt = 0;
    const startRun = () => {
      audio.unlock();
      world.start();
    };
    bus.on(E.UI_START, startRun);
    bus.on(E.UI_RESTART, startRun);
    bus.on(E.UI_QUIT, () => world.stop());
    bus.on(E.UI_RESUME, () => world.resume());
    bus.on(E.UI_PAUSE_TOGGLE, () => {
      if (!world.pause()) world.resume();
    });
    bus.on(E.UPGRADE_OFFERED, (choices) => {
      if (choices) offeredAt = performance.now();
    });
    bus.on(E.UI_CHOOSE, (index) => {
      // 新的一组选项刚出现的一瞬间不接受输入，防止连按把下一组也误选了
      if (performance.now() - offeredAt < 250) return;
      world.chooseUpgrade(index);
    });
    bus.on(E.UI_CONFIRM, () => {
      const flow = world.flow.name;
      if (flow === 'idle' || flow === 'gameover' || flow === 'victory') startRun();
      else if (flow === 'paused') world.resume();
    });
    bus.on(E.UI_MUTE_TOGGLE, () => {
      audio.unlock();
      audio.setMuted(!audio.muted);
      storage.data.muted = audio.muted;
      storage.save();
    });

    // 切走标签页或窗口失焦时自动暂停
    const autoPause = () => world.pause();
    window.addEventListener('blur', autoPause);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) autoPause();
    });

    // ---- Phaser ----
    // 画布按设备像素比渲染（最高 2 倍，再高只是白白增加填充开销），再用 CSS 缩回视口大小
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const parent = document.getElementById('game');
    const size = () => ({
      w: Math.max(320, Math.floor(root.clientWidth * dpr)),
      h: Math.max(240, Math.floor(root.clientHeight * dpr)),
    });
    const first = size();

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: first.w,
      height: first.h,
      backgroundColor: '#04060e',
      banner: false,
      disableContextMenu: true,
      scale: { mode: Phaser.Scale.NONE, autoCenter: Phaser.Scale.NO_CENTER },
      render: { antialias: true, powerPreference: 'high-performance' },
      // 输入和声音都由自己的 DOM / WebAudio 代码处理，关掉引擎自带的
      input: { keyboard: false, mouse: false, touch: false, gamepad: false },
      audio: { noAudio: true },
      scene: [new FV.GameScene(app)],
    });
    app.game = game;

    // 画布的 CSS 尺寸由 style.css 固定为铺满容器，这里只负责让渲染分辨率跟上
    const fit = () => {
      if (!game.canvas) return;
      const s = size();
      if (s.w !== game.scale.width || s.h !== game.scale.height) game.scale.resize(s.w, s.h);
    };
    game.events.once('ready', fit);
    window.addEventListener('resize', fit);
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(fit).observe(root);

    FV.app = app; // 方便在浏览器控制台里调试，例如 FV.app.world.player
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})((globalThis.FV = globalThis.FV || {}));
