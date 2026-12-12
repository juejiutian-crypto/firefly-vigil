# 萤火守夜（Firefly Vigil）v1.2.0

一款原创的俯视角生存小游戏：你是黑夜里的一只萤火虫，用鼠标瞄准、自己发射萤光弹，捡光尘升级、三选一拿强化，撑过 5 分钟等到天亮。3 分 55 秒时首领“夜魇”登场。

升级不会暂停游戏：屏幕顶部会出现三个强化选项，边打边选；不选它就一直挂着，连升几级会一组接一组给出。

## 在线玩

直接打开 https://juejiutian-crypto.github.io/firefly-vigil/ 就能玩，不用下载。

## 下载到本地玩

在仓库页点 Code，再点 Download ZIP。解压后双击 `index.html`，用 Chrome、Edge、Safari 或 Firefox 打开即可。不需要安装任何东西，也不需要本地服务器或联网。

## 操作

| | 键鼠 | 触屏 |
|---|---|---|
| 移动 | WASD 或方向键 | 在左半屏按住拖动 |
| 射击（萤光弹） | 鼠标瞄准，按住左键发射 | 在右半屏按住拖动，朝拖的方向发射 |
| 冲刺（冲刺中无敌） | 空格 | 右下角按钮 |
| 选强化（不暂停） | 按 1 / 2 / 3，或点顶部的选项 | 点顶部的选项 |
| 暂停 / 静音 | Esc 或 P / M | 右上角按钮 |

萤光弹不按不打；后面拿到的环绕光羽、光脉冲、连锁星火仍然自动生效。身前的小箭头指着子弹会飞去的方向。

## 目录结构

```
index.html            页面骨架，按依赖顺序加载脚本
css/style.css         界面样式
vendor/phaser.min.js  Phaser 3.90.0
src/
  core/   EventBus 事件总线、StateMachine 状态机、Pool 对象池、SpatialHash 空间哈希、Rng 可复现随机数
  data/   纯数据表：config 全局数值、enemies 敌人、weapons 武器和被动、waves 波次时间线
  sim/    玩法模拟：World（总调度 + 流程状态机）、Player / Enemy / Projectile / Pickup / Weapon 各系统、
          EnemyBehaviors（敌人行为状态机）、Director（刷怪）、Progression（升级）、Combat（伤害结算）
  view/   Phaser 表现层：GameScene、Textures（程序生成贴图）、SpritePool、FxSystem、AudioSystem（合成音效）
  ui/     DOM 界面：Hud、Screens（菜单 / 顶部升级提醒 / 暂停 / 结算）、InputController（键盘 + 鼠标 + 触屏双摇杆）、Storage（最好成绩）
  app/    main.js 负责把以上各层接起来
tests/    自动测试（只在开发时用，游戏运行不需要）
```

## 架构要点

- **三层单向依赖**：`sim` 不认识 Phaser 和 DOM，只改数据、发事件；`view` 和 `ui` 只读模拟状态、监听事件；界面上的操作也只发“意图”事件，由 `main.js` 转成对 `World` 的调用。所以整个玩法可以脱离浏览器在 Node 里跑。
- **状态机**：游戏流程（idle / playing / paused / gameover / victory）、玩家（normal / dash / dead）、每种敌人的行为（比如疾影：接近 → 蓄力 → 冲撞 → 硬直）都是显式状态机，没有散落的布尔开关。
- **性能**：敌人、子弹、掉落物全部走固定容量的对象池，运行中不新建对象；碰撞和敌人互相推开用空间哈希；表现层的精灵按池的槽位复用。模拟层满场 340 个敌人时平均每帧约 0.16 毫秒。
- **素材**：贴图全部用 Canvas 程序绘制（按两倍分辨率超采样，`src/view/Textures.js` 里的 `SS`），音效用 WebAudio 合成，没有任何外部素材文件。
- **输入**：`InputController` 把键盘、鼠标、触屏统一成 `world.input`（移动向量、瞄准方向 `aimX/aimY`、是否开火 `fire`、冲刺）。模拟层不知道输入来自哪里；想把萤光弹改回自动，只要在 `WeaponSystem.js` 的 `bolt` 里换掉瞄准和开火条件。
- **升级不打断**：`World` 只把待选的三项放在 `world.choices` 里并发出 `upgrade:offered` 事件，流程状态一直是 playing；界面听到事件就在顶部显示，选完调用 `world.chooseUpgrade()`。

## 想改数值或加内容

- 调难度、时长、玩家属性：改 `src/data/config.js`（敌人随时间变强的幅度是 `HP_GROWTH` / `DMG_GROWTH` / `SPEED_GROWTH`，同屏上限是 `MAX_ENEMIES`）。觉得太难或太简单，先动这几个数和 `src/data/waves.js`。
- 加敌人：在 `src/data/enemies.js` 加一条数据，行为可以复用已有的（`chaser` / `dasher` / `spitter`），新行为写在 `src/sim/EnemyBehaviors.js`，贴图写在 `src/view/Textures.js`。
- 加武器：在 `src/data/weapons.js` 加定义，在 `src/sim/WeaponSystem.js` 的 `Behaviors` 里加对应的开火逻辑。
- 调刷怪节奏：改 `src/data/waves.js` 的时间段和事件。

## 自动测试（可选，需要 Node 18 以上）

```
node tests/run-tests.js          # 26 项玩法逻辑测试
node tests/soak.js 20 evade      # 机器人整局试玩 20 局，输出通关率和每帧耗时
npm install jsdom                # 只有下面这项需要
node tests/headless-smoke.js     # 在模拟的浏览器环境里加载真实的 Phaser 和界面，走完整流程
```

## 已验证和未验证

已验证：26 项逻辑测试全部通过；机器人试玩 60 局通关 11 局（v1.0 是 20 局通关 14 局；机器人一直按着开火、瞄最近的敌人，只会躲怪、随机选强化，不会躲子弹）；在无界面的模拟浏览器环境里，用 Phaser 的 Canvas 渲染器跑通了“开始 → 鼠标瞄准射击打满一局并在顶部选强化 → 结算 → 重开 → 触屏双摇杆 → 暂停 → 回主菜单”，没有报错。新贴图单独渲染成图片检查过。

未验证：没有在真实的浏览器和手机上打开过。所以整体画面效果、WebGL 渲染、声音、鼠标瞄准的准头（高分屏、窗口缩放下）、触屏双摇杆和真人手感都还没有人看过或试过；新难度对真人是否合适也只有机器人数据可参考。

## 更新记录

- v1.2.0：萤光弹改为玩家自己发射。键鼠用鼠标瞄准、按住左键开火；触屏改成双摇杆（左移动、右瞄准并开火）。萤火虫的身体朝瞄准方向，身前多了瞄准箭头。
- v1.1.0：升级改为不暂停、在屏幕顶部提醒；难度提高（敌人更多更快更硬，中途多了几波围攻，首领半血后狂暴）；画面重做（贴图两倍分辨率重画，地面加了草石花菇，新增扇翅、残影、光屑、烟团和星屑等效果）。
- v1.0.0：第一版。

## 许可

本项目的代码和设计为原创，以 MIT 许可证开源，全文见 `LICENSE`：可以自由使用、修改和分发，保留版权声明即可。

自带的 Phaser 3 由 Phaser Studio Inc. 以 MIT 许可发布（https://phaser.io），许可全文见 `vendor/phaser-LICENSE.md`。
