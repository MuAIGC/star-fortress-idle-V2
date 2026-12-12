# 星垒 · 守护地球 (Star Fortress Idle V2)

> 一款简洁的放置式塔防游戏：地球位于画布正中央，深空星野可缩放、可平移，
> 轨道炮塔自动拦截来袭敌舰，守护人类最后的家园。

**Current version: `v3.5.3`** (see [`version.json`](version.json) and [CHANGELOG.md](CHANGELOG.md))

## 特性

- 🌍 地球居中：程序化绘制的蓝色星球，自转 + 大气辉光 + 护盾环
- 🔭 自由视口：滚轮/双指缩放（0.25x–4x），拖拽平移，双击回中
- 🛰 三种炮塔：脉冲炮 / 导弹舱（溅射）/ 磁暴塔（链式闪电），点击即升级（Lv.5）
- 👾 五种敌舰：突击艇、标准舰、装甲舰、精英、旗舰（每 10 波 Boss）
- ⚙️ 固定步长循环（60Hz）+ 实体数量护栏，后台挂起不跳帧
- 💾 自动存档 + 离线收益（上限 8 小时）
- 🔊 程序化 WebAudio 音效（零素材），M 键静音
- 📦 GitHub 项目格式：README / LICENSE / CHANGELOG / docs / tests / CI

## 快速开始

```bash
npm start          # 在 http://localhost:8025 启动游戏
npm test           # 运行单元测试
npm run lint       # 语法检查（node --check 全部模块）
```

无需任何构建步骤或第三方依赖 —— 纯原生 ES Modules。

## 操作

| 输入 | 行为 |
| --- | --- |
| 滚轮 / 双指捏合 | 缩放（以光标/手势中点为中心） |
| 拖拽 | 平移星图 |
| 双击 | 视角回中地球 |
| 点击已有炮塔 | 消耗能量升级（最高 Lv.5），悬停显示射程 |
| 右键点击炮塔 | 回收炮塔，返还 60% 已投入能量 |

炮塔由**人才自动部署**（权限 ≥2 解锁），无需手动建造。
| M | 声音开关 |
| 右下「研发」 | 打开基地面板（科技/工坊/铸造/编队） |

## 项目结构

```
├── index.html          # 入口页面
├── styles.css          # 极简 HUD 样式
├── server.mjs          # 静态服务器（端口 8025）
├── src/
│   ├── main.js         # 装配：相机、输入、主循环
│   ├── core/           # 相机、循环等引擎层
│   ├── render/         # 星空、地球等渲染器
│   ├── game/           # 游戏逻辑（炮塔、敌人、经济）
│   └── ui/             # HUD 组件
├── docs/               # 设计文档、架构、迭代日志
└── tests/              # node:test 单元测试
```

## 文档

- [docs/DESIGN.md](docs/DESIGN.md) — 玩法与界面设计原则
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — 代码架构说明
- [docs/ITERATIONS.md](docs/ITERATIONS.md) — 迭代记录（版本、变更、审核）

## License

[MIT](LICENSE)