# 宫墙之内 · Palace Life

一个清宫制度风格、虚构帝系的文字人生游戏。玩家从14岁入宫，在差事、人情、争宠与新朝之间做选择；死亡、离宫、幽禁、晚年安居和野史称帝都可以成为人生结尾。

当前本地版本包含完整三幕、90条事件、25种性情和v3存档。不是每一局都进入第三幕，69岁表示存活人生的叙事收束。

## 运行

需要 Node.js 22.12+（或20.19+）。

```bash
cd game
npm ci
npm run dev
```

生产构建与验证：

```bash
cd game
npm test
npm run build
npm run check:standalone
```

`game/dist/index.html`用于静态托管，`game/dist/standalone.html`内嵌资源，可双击离线游玩。浏览器自动保存当前人生，新人生正式开始后覆盖旧日记。构建产物不提交。

## 三幕内容

| 幕 | 时间 | 事件 | 主要选择 |
|---|---|---:|---|
| 入宫 | 14→18岁，16季；熬得住为20季至19岁 | 26 | 当差、前科、流言与官女子资格 |
| 后宫岁月 | 18／19→45岁，每步1年 | 45 | 争宠、孕育、站队、掌事；25岁宫女放归或留宫 |
| 晚年与归属 | 45岁起，每步2年，最多至69岁 | 19 | 换朝、成年交权、旧人和财物去向；含4条野史称帝事件 |

检定采用确定性四档，同状态与选择得到同结果；种子控制事件抽取。死亡依明确行为和结果，体质低、无子或未升位本身不致死。第二幕首版仅有高危难产一条显式死路，非孕角色的站队／清算失败仍按存活后果处理。

存档读取v3→v2→v1。旧v2的45岁待续日记可继续第三幕；旧死亡与离宫日记保持结束。

完整女官位阶、宫外人生、西井随机探案、NPC自然寿命和全部皇后晋升前置仍属于后续内容。

## 验证与校准

[三幕实施与验收报告](docs/三幕实施与验收报告.md)记录采用值、真实开局轨迹、产次与活产局数、途中终局以及界面验收。当前56项游戏测试和13项Python回归通过；Python历史第一幕统计不能替代当前多幕引擎统计。

直接复用浏览器引擎的校准工具：

```bash
cd game
node scripts/calibrate.mjs --full --seeds 2000 --output /tmp/palace-lives.json
node scripts/calibrate.mjs --sweep --seeds 400 --output /tmp/palace-candidates.json
node scripts/calibrate.mjs --birth --seeds 400 --output /tmp/palace-birth.json
```

选项策略与输入见[game/README.md](game/README.md)。路线见证来自真实创建和选择，未在途中手改资质、位分、孩子或银钱。

## 文档与目录

| 入口 | 用途 |
|---|---|
| [路线图](docs/路线图.md) | 决策台账与历史变更 |
| [后续实施计划](docs/后续实施计划.md) | P0–P5范围与验收要求 |
| [三幕实施与验收报告](docs/三幕实施与验收报告.md) | 当前实现、证据和限制 |
| [第三幕规划](docs/第三幕规划.md) | 15常规＋4称帝的剧情与制度取舍 |
| [第三幕数据契约](docs/第三幕数据契约.md) | v3、换朝、授权与唯一结尾 |
| [第三幕事件骨架](docs/第三幕事件骨架.md) | 19条事件的调度与分支 |
| [第三幕数值候选](docs/第三幕数值候选.md) | 采用值与未采用对照 |
| [第二幕数值候选](docs/第二幕数值候选.md) | 获宠、晋升与孕育校准 |
| [规则校准](docs/规则校准.md) | 历史第一幕60,000局验证 |
| [框架设计](docs/框架设计.md) | 首版与扩展范围 |

`game/content/`存放事件与规则，`game/src/`存放引擎、页面与存档，`game/tests/`存放回归与真实路线见证，`game/scripts/`包含构建和当前引擎校准；`sim/`保留Python第一幕模拟。

## 在线部署

[GitHub Pages试玩](https://wangx-wx.github.io/palace-life/)。在线内容以最后一次成功部署为准。

仓库Settings → Pages → Source选择GitHub Actions。推送到main后，[部署工作流](.github/workflows/pages.yml)使用Node 22运行测试、构建和离线检查，通过后发布`game/dist/`。Vite使用相对资源路径，无需gh-pages分支。
