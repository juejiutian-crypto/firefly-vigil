// src/ui/Hud.js
// 战斗中的抬头显示（DOM）。数值变化靠事件驱动；只有冲刺冷却和首领血条是低频轮询。
// DOM 只在值真的变了才写，避免每帧触发重排。
(function (FV) {
  'use strict';
  const E = FV.E;
  const $ = (id) => document.getElementById(id);

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  class Hud {
    constructor(bus, world) {
      this.bus = bus;
      this.world = world;
      this.el = $('hud');
      this.app = $('app');
      this.hpFill = $('hp-fill');
      this.hpText = $('hp-text');
      this.xpFill = $('xp-fill');
      this.levelText = $('level-text');
      this.timerText = $('timer-text');
      this.killsText = $('kills-text');
      this.loadout = $('loadout');
      this.banner = $('banner');
      this.bossBar = $('boss-bar');
      this.bossFill = $('boss-fill');
      this.dashBtn = $('btn-dash');
      this.dashCd = $('dash-cd');
      this.muteBtn = $('btn-mute');

      this.boss = null;
      this._kills = -1;
      this._dashPct = -1;
      this._bossPct = -1;
      this._poll = 0;
      this._bannerT = 0;
      this._hurtT = 0;

      $('btn-pause').addEventListener('click', () => bus.emit(E.UI_PAUSE_TOGGLE));
      this.muteBtn.addEventListener('click', () => bus.emit(E.UI_MUTE_TOGGLE));

      bus.on(E.FLOW_CHANGED, this.onFlow, this);
      bus.on(E.HP_CHANGED, this.onHp, this);
      bus.on(E.XP_CHANGED, this.onXp, this);
      bus.on(E.TIME_TICK, this.onTick, this);
      bus.on(E.LOADOUT_CHANGED, this.onLoadout, this);
      bus.on(E.SWARM_WARNING, this.onWarning, this);
      bus.on(E.BOSS_SPAWNED, this.onBossSpawned, this);
      bus.on(E.BOSS_KILLED, this.onBossGone, this);
      bus.on(E.PLAYER_HURT, this.onHurt, this);
      bus.on(E.MUTE_CHANGED, this.onMute, this);
      bus.on(E.FRAME, this.onFrame, this);
    }

    onFlow(next) {
      const show = next === 'playing' || next === 'paused';
      this.el.hidden = !show;
      if (next === 'idle' || next === 'gameover' || next === 'victory') {
        this.onBossGone();
        this.banner.hidden = true;
        this.app.classList.remove('hurt');
      }
      // 天亮：把夜色的暗角撤掉
      this.app.classList.toggle('dawn', next === 'victory');
    }

    onHp(hp, maxHp) {
      this.hpFill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, hp / maxHp)).toFixed(3) + ')';
      this.hpText.textContent = hp + ' / ' + maxHp;
      this.hpFill.classList.toggle('low', hp / maxHp < 0.3);
    }

    onXp(xp, xpNext, level) {
      this.xpFill.style.transform = 'scaleX(' + Math.max(0, Math.min(1, xp / xpNext)).toFixed(3) + ')';
      this.levelText.textContent = level;
    }

    onTick(left) {
      this.timerText.textContent = formatTime(left);
      this.timerText.classList.toggle('soon', left <= 30);
    }

    onLoadout(world) {
      const parts = [];
      for (let i = 0; i < world.weapons.length; i++) {
        const w = world.weapons[i];
        const def = FV.WeaponDefs[w.id];
        parts.push(Hud.chip(def, w.level));
      }
      for (const id in world.passives) {
        parts.push(Hud.chip(FV.PassiveDefs[id], world.passives[id]));
      }
      this.loadout.innerHTML = parts.join('');
    }

    // 名称、图标都来自自家数据表，不含用户输入
    static chip(def, level) {
      return '<span class="chip" title="' + def.name + '"><i style="color:' + def.color + '">' + def.icon +
        '</i><b>' + level + '</b></span>';
    }

    onWarning(text, type) {
      this.banner.textContent = text;
      this.banner.hidden = false;
      this.banner.classList.toggle('boss', type === 'boss');
      this._bannerT = 2.6;
    }

    onBossSpawned(e) {
      this.boss = e;
      this._bossPct = -1;
      this.bossBar.hidden = false;
    }

    onBossGone() {
      this.boss = null;
      this.bossBar.hidden = true;
    }

    onHurt() {
      this.app.classList.add('hurt');
      this._hurtT = 0.25;
    }

    onMute(muted) {
      this.muteBtn.classList.toggle('off', muted);
    }

    onFrame(dt) {
      if (this._bannerT > 0) {
        this._bannerT -= dt;
        if (this._bannerT <= 0) this.banner.hidden = true;
      }
      if (this._hurtT > 0) {
        this._hurtT -= dt;
        if (this._hurtT <= 0) this.app.classList.remove('hurt');
      }

      this._poll -= dt;
      if (this._poll > 0) return;
      this._poll = 0.1;
      const world = this.world;

      const kills = world.stats.kills;
      if (kills !== this._kills) {
        this._kills = kills;
        this.killsText.textContent = kills;
      }

      const cd = FV.Config.PLAYER.dashCooldown;
      const pct = Math.round(Math.max(0, world.player.dashCd / cd) * 20) * 5;
      if (pct !== this._dashPct) {
        this._dashPct = pct;
        this.dashCd.style.height = pct + '%';
        this.dashBtn.classList.toggle('ready', pct === 0);
      }

      const boss = this.boss;
      if (boss) {
        if (!boss.active || !boss.def.boss) {
          this.onBossGone();
        } else {
          const bp = Math.round(Math.max(0, boss.hp / boss.maxHp) * 100);
          if (bp !== this._bossPct) {
            this._bossPct = bp;
            this.bossFill.style.transform = 'scaleX(' + bp / 100 + ')';
          }
        }
      }
    }
  }

  Hud.formatTime = formatTime;
  FV.Hud = Hud;
})((globalThis.FV = globalThis.FV || {}));
