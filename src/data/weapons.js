// src/data/weapons.js
// 武器与被动的数据表。levels[i] 是第 i+1 级的数值，notes[i] 是升到该级时卡片上的说明。
// 武器的开火逻辑在 sim/WeaponSystem.js，按 id 对应。
(function (FV) {
  'use strict';

  FV.WeaponDefs = {
    bolt: {
      id: 'bolt', name: '萤光弹', icon: '✦', color: '#ffe27a', maxLevel: 5,
      speed: 540, range: 640, radius: 7, life: 1.3, knockback: 90,
      levels: [
        { cd: 0.5, damage: 10, count: 1, pierce: 0 },
        { cd: 0.47, damage: 13, count: 1, pierce: 1 },
        { cd: 0.44, damage: 16, count: 2, pierce: 1 },
        { cd: 0.42, damage: 20, count: 2, pierce: 2 },
        { cd: 0.36, damage: 25, count: 3, pierce: 2 },
      ],
      notes: [
        '按住开火，朝你瞄准的方向发射',
        '伤害提高，可穿透 1 个敌人',
        '一次发射 2 发',
        '伤害提高，可穿透 2 个敌人',
        '一次发射 3 发，射速更快',
      ],
    },
    orbit: {
      id: 'orbit', name: '环绕光羽', icon: '◎', color: '#8fd8ff', maxLevel: 5,
      rotSpeed: 3.3, orbRadius: 12, hitInterval: 0.42, knockback: 150,
      levels: [
        { count: 2, damage: 8, radius: 70 },
        { count: 3, damage: 10, radius: 78 },
        { count: 3, damage: 14, radius: 88 },
        { count: 4, damage: 17, radius: 96 },
        { count: 5, damage: 22, radius: 106 },
      ],
      notes: [
        '2 枚光羽绕身旋转，碰到敌人就造成伤害',
        '光羽增加到 3 枚',
        '伤害提高，环绕范围更大',
        '光羽增加到 4 枚',
        '光羽增加到 5 枚，伤害大幅提高',
      ],
    },
    nova: {
      id: 'nova', name: '光脉冲', icon: '✺', color: '#ffb37a', maxLevel: 5,
      knockback: 330,
      levels: [
        { cd: 3.2, damage: 18, radius: 130 },
        { cd: 2.9, damage: 25, radius: 150 },
        { cd: 2.6, damage: 33, radius: 172 },
        { cd: 2.3, damage: 43, radius: 196 },
        { cd: 2.0, damage: 56, radius: 222 },
      ],
      notes: [
        '定时向四周释放光环，击退敌人并抹掉敌方弹幕',
        '伤害和范围提高',
        '冷却缩短，范围更大',
        '伤害和范围提高',
        '冷却更短，伤害大幅提高',
      ],
    },
    chain: {
      id: 'chain', name: '连锁星火', icon: 'ϟ', color: '#c9a0ff', maxLevel: 5,
      range: 340, jumpRange: 190, knockback: 40,
      levels: [
        { cd: 1.6, damage: 16, jumps: 3 },
        { cd: 1.45, damage: 20, jumps: 4 },
        { cd: 1.3, damage: 25, jumps: 5 },
        { cd: 1.15, damage: 31, jumps: 6 },
        { cd: 1.0, damage: 38, jumps: 8 },
      ],
      notes: [
        '电光击中最近的敌人，并在敌群中弹跳 3 次',
        '伤害提高，弹跳 4 次',
        '冷却缩短，弹跳 5 次',
        '伤害提高，弹跳 6 次',
        '冷却更短，弹跳 8 次',
      ],
    },
  };

  // 被动：每级效果相同，叠加方式见 sim/Progression.js 的 recompute()
  FV.PassiveDefs = {
    vitality: { id: 'vitality', name: '生机', icon: '♥', color: '#ff7f96', maxLevel: 5, note: '最大生命 +20，并立即回复 20' },
    swift: { id: 'swift', name: '疾行', icon: '»', color: '#9be88a', maxLevel: 5, note: '移动速度 +7%' },
    magnet: { id: 'magnet', name: '聚光', icon: '◈', color: '#7fe6e0', maxLevel: 5, note: '拾取范围 +30%' },
    might: { id: 'might', name: '炽焰', icon: '▲', color: '#ff9a5c', maxLevel: 5, note: '所有伤害 +12%' },
    haste: { id: 'haste', name: '迅捷', icon: '◷', color: '#f3e58a', maxLevel: 5, note: '武器冷却 -7%' },
    regen: { id: 'regen', name: '复苏', icon: '✚', color: '#8ff0b4', maxLevel: 5, note: '每秒回复 0.6 点生命' },
  };

  FV.PassiveEffects = {
    vitalityHp: 20,
    swiftSpeed: 0.07,
    magnetRadius: 0.3,
    mightDamage: 0.12,
    hasteCd: 0.07,
    regenPerSec: 0.6,
  };

  FV.START_WEAPON = 'bolt';
})((globalThis.FV = globalThis.FV || {}));
