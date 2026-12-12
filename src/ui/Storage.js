// src/ui/Storage.js
// 本地存档（最好成绩、静音设置）。localStorage 在隐私模式或内嵌页面里可能不可用，全部做了兜底。
(function (FV) {
  'use strict';
  const KEY = 'firefly-vigil-v1';

  class Storage {
    constructor() {
      this.data = { bestTime: 0, bestKills: 0, wins: 0, muted: false };
      try {
        const raw = window.localStorage.getItem(KEY);
        if (raw) Object.assign(this.data, JSON.parse(raw));
      } catch (err) {
        /* 读不到就用默认值 */
      }
    }

    save() {
      try {
        window.localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (err) {
        /* 存不了就算了，不影响游戏 */
      }
    }

    /** 记录一局成绩，返回是否刷新了纪录。 */
    record(stats) {
      const d = this.data;
      let better = false;
      if (stats.time > d.bestTime + 0.5) {
        d.bestTime = stats.time;
        better = true;
      }
      if (stats.kills > d.bestKills) {
        d.bestKills = stats.kills;
        better = true;
      }
      if (stats.won) d.wins++;
      this.save();
      return better;
    }
  }

  FV.Storage = Storage;
})((globalThis.FV = globalThis.FV || {}));
