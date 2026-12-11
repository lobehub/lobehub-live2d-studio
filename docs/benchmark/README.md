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
- 我们的数字由 `public/sample/moon-pianist-ultra/` 实测（同一条 `assembleLayered` → `buildRig` 管线），表情、动作来自 `src/core/controller.ts`。
- 截图关闭自动眨眼 / 呼吸 / 跟随，状态由参数固定：转头 AngleX=28 / Y=-12 / Z=8，眨眼 眼开闭=0，口型 MouthOpenY=0.95 / Form=0.45 / Funnel=0.15，起风 Wind=1 且物理开启、等待 2.5 秒。

## 截图

截图不入库。需要比较前后效果时，`pnpm dev` 后跑 `scripts/benchmark-shots.sh <输出目录>` 生成五种状态（静止、转头、眨眼、口型、起风）的截图，触发方式见 `scripts/benchmark-shots.sh`。

评分表见 [latest.md](./latest.md)，复跑：`pnpm benchmark`。
