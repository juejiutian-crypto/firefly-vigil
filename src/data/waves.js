// src/data/waves.js
// 刷怪时间轴。segments 按时间段决定“多久刷一批、每批几只、什么比例、场上上限”；
// events 是定点事件（合围、首领登场）。全部以秒为单位。
(function (FV) {
  'use strict';

  FV.Waves = {
    segments: [
      { from: 0, interval: 0.9, batch: 2, cap: 45, mix: { moth: 1 } },
      { from: 15, interval: 0.75, batch: 3, cap: 80, mix: { moth: 6, dasher: 1 } },
      { from: 45, interval: 0.7, batch: 4, cap: 115, mix: { moth: 6, dasher: 2, spitter: 1 } },
      { from: 90, interval: 0.55, batch: 5, cap: 175, mix: { moth: 7, dasher: 2, spitter: 2, brute: 1 } },
      { from: 140, interval: 0.48, batch: 6, cap: 230, mix: { moth: 7, dasher: 3, spitter: 2, brute: 1 } },
      { from: 195, interval: 0.42, batch: 7, cap: 280, mix: { moth: 6, dasher: 3, spitter: 3, brute: 2 } },
      { from: 235, interval: 0.55, batch: 6, cap: 250, mix: { moth: 7, dasher: 3, spitter: 2, brute: 1 } },
      { from: 265, interval: 0.38, batch: 8, cap: 330, mix: { moth: 6, dasher: 3, spitter: 2, brute: 2 } },
    ],
    events: [
      { at: 30, type: 'ring', enemy: 'moth', count: 24, text: '影蛾合围！' },
      { at: 70, type: 'ring', enemy: 'dasher', count: 8, text: '疾影来袭！' },
      { at: 100, type: 'ring', enemy: 'moth', count: 32, text: '蛾群合围！' },
      { at: 130, type: 'ring', enemy: 'spitter', count: 10, text: '孢影齐射！' },
      { at: 160, type: 'ring', enemy: 'brute', count: 6, text: '噬光者逼近！' },
      { at: 190, type: 'ring', enemy: 'dasher', count: 18, text: '疾影围猎！' },
      { at: 215, type: 'ring', enemy: 'moth', count: 50, text: '蛾群合围！' },
      { at: 235, type: 'boss', enemy: 'boss', count: 1, text: '夜魇降临！' },
      { at: 262, type: 'ring', enemy: 'brute', count: 8, text: '噬光者逼近！' },
      { at: 282, type: 'ring', enemy: 'moth', count: 55, text: '黎明前的最后一波！' },
    ],
  };
})((globalThis.FV = globalThis.FV || {}));
