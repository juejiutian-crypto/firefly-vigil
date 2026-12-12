// src/ui/Screens.js
// 全屏界面（DOM）：主菜单、暂停、结算，跟着流程状态切换；另外管屏幕顶部的升级提醒条（不暂停游戏）。
// 按钮只发 UI 意图事件。
(function (FV) {
  'use strict';
  const E = FV.E;
  const $ = (id) => document.getElementById(id);

  class Screens {
    constructor(bus, world, storage) {
      this.bus = bus;
      this.world = world;
      this.storage = storage;
      this.menu = $('screen-menu');
      this.upgradeBar = $('upgrade-bar');
      this.pause = $('screen-pause');
      this.result = $('screen-result');
      this.cards = $('cards');

      $('btn-start').addEventListener('click', () => bus.emit(E.UI_START));
      $('btn-resume').addEventListener('click', () => bus.emit(E.UI_RESUME));
      $('btn-restart').addEventListener('click', () => bus.emit(E.UI_RESTART));
      $('btn-quit').addEventListener('click', () => bus.emit(E.UI_QUIT));
      $('btn-again').addEventListener('click', () => bus.emit(E.UI_RESTART));
      $('btn-menu').addEventListener('click', () => bus.emit(E.UI_QUIT));

      // 卡片用事件委托，三张卡共用一个监听
      this.cards.addEventListener('click', (ev) => {
        const card = ev.target.closest('.card');
        if (!card) return;
        bus.emit(E.UI_CHOOSE, parseInt(card.dataset.index, 10));
      });

      bus.on(E.FLOW_CHANGED, this.onFlow, this);
      bus.on(E.UPGRADE_OFFERED, this.onUpgradeOffered, this);
      bus.on(E.RUN_STARTED, () => this.onUpgradeOffered(null), this);

      this.renderBest();
    }

    onFlow(next) {
      this.menu.hidden = next !== 'idle';
      // 提醒条只在对局里出现；暂停时留着但变暗（暂停中不能选）
      if (next !== 'playing' && next !== 'paused') this.upgradeBar.hidden = true;
      this.upgradeBar.classList.toggle('dim', next === 'paused');
      this.pause.hidden = next !== 'paused';
      this.result.hidden = !(next === 'gameover' || next === 'victory');
      if (next === 'idle') this.renderBest();
      else if (next === 'paused') this.renderPause();
      else if (next === 'gameover' || next === 'victory') this.renderResult(next === 'victory');
    }

    renderBest() {
      const d = this.storage.data;
      $('best-text').textContent = d.bestTime > 0
        ? '最好成绩：坚持 ' + FV.Hud.formatTime(d.bestTime) + ' · 击退 ' + d.bestKills + (d.wins > 0 ? ' · 守到天亮 ' + d.wins + ' 次' : '')
        : '';
    }

    /** 有新的三选一（choices 为 null 表示选完了）。游戏不停，只在顶部挂出提醒条。 */
    onUpgradeOffered(choices, level, pending) {
      if (!choices) {
        this.upgradeBar.hidden = true;
        this.cards.innerHTML = '';
        return;
      }
      $('upgrade-level').textContent = '等级 ' + level;
      const more = $('upgrade-more');
      more.hidden = pending <= 1;
      more.textContent = '还能再选 ' + (pending - 1) + ' 次';
      const html = [];
      for (let i = 0; i < choices.length; i++) {
        const c = choices[i];
        html.push(
          '<button class="card' + (c.isNew ? ' new' : '') + '" type="button" data-index="' + i + '">' +
          '<span class="card-key">' + (i + 1) + '</span>' +
          '<span class="card-icon" style="color:' + c.color + '">' + c.icon + '</span>' +
          '<span class="card-name">' + c.name + '</span>' +
          '<span class="card-tag">' + c.tag + '</span>' +
          '<span class="card-desc">' + c.desc + '</span>' +
          '</button>'
        );
      }
      this.cards.innerHTML = html.join('');
      this.upgradeBar.hidden = false;
    }

    renderPause() {
      const world = this.world;
      const rows = [];
      for (let i = 0; i < world.weapons.length; i++) {
        const w = world.weapons[i];
        const def = FV.WeaponDefs[w.id];
        rows.push(Screens.row(def, w.level, def.maxLevel));
      }
      for (const id in world.passives) {
        const def = FV.PassiveDefs[id];
        rows.push(Screens.row(def, world.passives[id], def.maxLevel));
      }
      $('pause-loadout').innerHTML = rows.join('');
    }

    static row(def, level, max) {
      return '<div class="row"><i style="color:' + def.color + '">' + def.icon + '</i><span>' + def.name +
        '</span><b>Lv ' + level + (level >= max ? ' 满' : '') + '</b></div>';
    }

    renderResult(won) {
      const s = this.world.stats;
      const better = this.storage.record(s);
      $('result-title').textContent = won ? '天亮了' : '光熄灭了';
      $('result-sub').textContent = won
        ? (s.bossKilled ? '你守住了这一夜，还击败了夜魇。' : '你守住了这一夜。')
        : '你坚持了 ' + FV.Hud.formatTime(s.time) + '，离天亮还差 ' + FV.Hud.formatTime(FV.Config.RUN_SECONDS - s.time) + '。';
      $('result-stats').innerHTML =
        Screens.stat('坚持时间', FV.Hud.formatTime(s.time)) +
        Screens.stat('击退', s.kills) +
        Screens.stat('等级', s.level) +
        Screens.stat('造成伤害', Math.round(s.damageDealt)) +
        (better ? '<div class="record">新纪录！</div>' : '');
    }

    static stat(label, value) {
      return '<div class="stat"><span>' + label + '</span><b>' + value + '</b></div>';
    }
  }

  FV.Screens = Screens;
})((globalThis.FV = globalThis.FV || {}));
