# 宫墙之内 · 三幕人生

Vite + TypeScript + 原生DOM/CSS，无运行时依赖。当前90条事件为第一幕26、第二幕45、第三幕19（15常规＋4称帝）。

## 运行与检查

需要Node.js 22.12+（或20.19+），在本目录执行：

```bash
npm ci
npm run dev
npm test
npm run build
npm run check:standalone
```

`dist/index.html`供静态服务器使用，`dist/standalone.html`内嵌全部资源，可双击离线游玩。依赖、缓存和构建产物不提交Git。

## 当前范围

- 四种出身、默认21点资质（每项创建上限8）、25种可抽性情；四点性情预算与互斥仍生效。
- 第一幕统一走满16季／熬得住20季，存活者在18／19岁兑现官女子资格，污点继承。
- 第二幕到45岁，一年一个主事件；同年跟进不多发俸银。年末最多升降一级；官女子不降回宫女。
- 25岁宫女选择放归或留宫，留宫后关闭妃嫔入口。生育可继续、终止或求第二意见；无子有独立关系线。
- 第三幕两年一回合、两次按实际名分发俸。默认50岁换朝，新帝独立于旧emperor；母后、册立与摄政授权分别建模。
- 幼帝到16岁后的第一个回合先处理交权，再处理主事件；成年独揽具有明确政治责任。
- 常规晚年、受限、退养、出家、野史女帝与各幕途中死亡均有唯一结尾。死亡后不领后续俸银、不跨幕或继续剧情；69岁存活收束不写享年。
- v3键`palace-life:run:v3`，读取优先v3→v2→v1；旧45岁待续继续第三幕，旧死亡／离宫不复活。

首版未实现完整女官、宫外人生、西井探案、全NPC自然寿命和全部皇后晋升前置。第二幕只保留E2038高危难产这一条显式死路，站队／清算不额外判死。

## 当前引擎校准

```bash
node scripts/calibrate.mjs --full --seeds 2000 --output /tmp/palace-lives.json
node scripts/calibrate.mjs --sweep --seeds 400 --output /tmp/palace-candidates.json
node scripts/calibrate.mjs --birth --seeds 400 --output /tmp/palace-birth.json
node scripts/calibrate.mjs --full --policy lineage --seeds 2000 --output /tmp/palace-lineage.json
node scripts/calibrate.mjs --full --risks --seeds 2000 --output /tmp/palace-risks.json
```

`--full`走到真实终局，否则观察到45岁；`--policy`指定策略，否则分别跑mixed／favor／care／charm／power。种子1–N按`seed % 4`轮换四出身。mixed为循环混合选择，不是均匀随机玩家；其他策略按实际可见、可付选项ID偏好选择。lineage用高心机与借势／福气，power_low用低运主动夺权；全部输入和回退策略定义在[scripts/simulate.ts](scripts/simulate.ts)。

输出分别计总局、进幕人数、死亡与非死亡终局、活产局数、实际生产产次、风险／体质／运／性情／照护分层、同一可付快照两种照护比较，以及政治各关分母、俸银时点和可用池。模拟直接调用`createGame/choose/advance`，不手改运行状态。

`--sweep`每次还原配置，再按获宠权重→衰减→休养→怀孕权重比较；`--birth`比较当前付费难度3.5下的休养权重5／8／12。历史试验快照及最终采用依据见[三幕实施与验收报告](../docs/三幕实施与验收报告.md)。

## 验证范围

56项Vitest测试包含200局第一幕、200局跨幕与9条真实人生轨迹，每一步校验存档。边界状态测试补充付款、成年交权、军权失败与命硬、末回合隐忍、旧v2迁移和全NPC已死的可执行性。

离线检查执行真实构建脚本，通过创建、三幕、刷新、回顾与重开；排版另用Chrome检查桌面1440×1000和手机390×844，开场、交权、宗室、早亡与女帝均无横向溢出、页面异常或未替换占位符。证据与样本边界见验收报告。

历史Python60,000局采用三档检定与简化性情，不能直接引用为当前四档、多幕引擎的成功率或死亡率。

## 部署

[GitHub Actions工作流](../.github/workflows/pages.yml)在推送main或手动触发后使用Node 22测试、构建、检查并发布`dist/`。在线版本以工作流成功部署为准。
