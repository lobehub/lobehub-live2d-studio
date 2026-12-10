# 对标基线

每个改动 Live2D 拆件 / 绑定 / 动态的任务做完后，重跑一遍：

```bash
pnpm benchmark --label "T-xxxx 改了什么"        # 评分表 → latest.md / latest.json，并追加 history.jsonl
pnpm dev &                                      # 截图需要一个跑着的页面
scripts/benchmark-shots.sh docs/benchmark/shots/<label> http://127.0.0.1:5173/
```

- `latest.md`：当前评分表（美术网格、变形器、参数、物理链、表情、动作对 `docs/pro-model-gap.md` 里商用模型的得分）。
- `history.jsonl`：每次跑的记录，一行一次，用来看趋势。
- `shots/baseline/`：改动前基线截图（静止、转头、眨眼、口型、起风）。之后每次用同一脚本输出到 `shots/<label>/`，与 baseline 逐张对比。

口径：
- 参照数字从 `docs/pro-model-gap.md` 第 1 节表格解析，改表格式要同步改 `scripts/benchmark.ts`。
- 我们的数字由 `public/sample/nanobanana/` 实测（同一条 `assembleLayered` → `buildRig` 管线），表情、动作来自 `src/core/controller.ts`。
- 截图关闭自动眨眼 / 呼吸 / 跟随，状态由参数固定：转头 AngleX=28 / Y=-12 / Z=8，眨眼 眼开闭=0，口型 MouthOpenY=0.95 / Form=0.45 / Funnel=0.15，起风 Wind=1 且物理开启、等待 2.5 秒。

## 改动前基线（2026-12-10，提交 2647797）

评分表见 [latest.md](./latest.md)（总分：对大肥鱼 HD 27，对 Hiyori 59）。五种状态截图：

| 状态 | 触发方式（`window.__live2d.controller`） | 截图 |
| --- | --- | --- |
| 静止 | 全部参数默认，自动眨眼 / 呼吸 / 跟随 / 物理全关 | [1-rest.png](./shots/baseline/1-rest.png) |
| 转头 | `setBase('ParamAngleX',28)`、`ParamAngleY=-12`、`ParamAngleZ=8` | [2-turn.png](./shots/baseline/2-turn.png) |
| 眨眼 | `ParamEyeLOpen=0`、`ParamEyeROpen=0` | [3-blink.png](./shots/baseline/3-blink.png) |
| 口型 | `ParamMouthOpenY=0.95`、`ParamMouthForm=0.45`、`ParamMouthFunnel=0.15` | [4-mouth.png](./shots/baseline/4-mouth.png) |
| 起风 | 物理开启，`ParamWind=1`，等 2.5 秒 | [5-wind.png](./shots/baseline/5-wind.png) |

复跑整个基线：`pnpm benchmark`，再 `pnpm dev` 后跑 `scripts/benchmark-shots.sh docs/benchmark/shots/<label>`。本基线的运行日志在 [shots/baseline/run.log](./shots/baseline/run.log)。
