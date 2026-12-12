# 架构说明

## 总览

纯原生 ES Modules，无构建、无依赖。逻辑与渲染分离：

```
src/
├── main.js        装配层：创建相机/循环/世界，绑定输入
├── core/
│   ├── loop.js    固定步长循环（60Hz update + rAF render）
│   └── camera.js  世界↔屏幕坐标、缩放/平移
├── render/        纯渲染器（接收相机，画到 ctx）
│   ├── starfield.js
│   └── earth.js
├── game/          纯逻辑（不接触 DOM/Canvas，可单测）
│   ├── world.js   实体容器 + 模拟步进 + 事件总线（emit/drainEvents）
│   ├── turret.js  塔：冷却、转向、威胁优先目标选择、提前量、3 种类型
│   ├── enemy.js   敌舰：5 种舰型（raider/line/tank/elite/boss）、护甲
│   ├── projectile.js 弹道：脉冲/导弹（溅射），磁暴为即时链式
│   ├── particles.js 粒子与飘字
│   ├── save.js    localStorage 存档 + 离线收益（schema 版本化）
│   ├── meta.js    跨局 Meta：暗物质/科技/工坊/武器/无人机
│   ├── tech.js    科技树定义 + computeBonuses 汇总
│   ├── workshop.js 工坊抽卡（F~SSSR 权重表 + 幸运偏移）
│   ├── weapon.js  铸造武器（随机评级/参数/强化/百级升评）
│   ├── orbital.js 轨道武器平台（部署武器参战）
│   └── drone.js   无人机编队（三种编队几何 + 自动交战）
├── audio/
│   └── sfx.js     程序化 WebAudio 音效（无素材）
├── utils/
│   └── num.js     中文四位数字单位（万亿兆京垓…）
└── ui/            HUD（DOM，轻量）：研发面板（科技/快乐抽/铸造/编队/地产/人才）、
                   单位状态面板、横幅、结算、Toast
```

## 约定

- **世界坐标**：地球中心为 (0,0)，单位约为"米"；屏幕坐标由相机换算。
- **实体协议**：`{ x, y, radius, hp, dead }` + `update(dt, world)` + `draw(ctx, camera, ...)`。
- **game/ 不 import DOM**：所有逻辑可在 Node 中单测（tests/）。
- **单一数据源**：波次、能量、护盾都在 `world` 上，UI 只读取。

## 数据流

```
input → camera
loop.step: world.update(dt)  →  turret/enemy/projectile 交互
loop.frame: 各 renderer 按 camera 绘制 world 实体
```