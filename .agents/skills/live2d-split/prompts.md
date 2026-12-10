# Live2D 拆件提示词（Nano Banana 3，gemini-nano-banana-3:image）

调用方式：`lh generate image "<prompt>" -m gemini-nano-banana-3:image -p lobehub --param 'imageUrls=["<url>"]' --param aspectRatio=2:3 --param resolution=2K --json`，再 `lh generate download <generationId> <asyncTaskId> -o out.png`。参考图必须是数组 `imageUrls`（不是 `imageUrl`）。封装见 `scripts/nanobanana/generate.py`。

## 通用前缀 T（整图层和眼睛层）
```
Output ONE transparent PNG layer of this illustration for a Live2D rig, same canvas, same position and scale as the input, fully transparent everywhere except the layer, no background. The layer is:
```

## 底图
- 去背景：
```
Remove the entire background and all scenery (window, buildings, haze, floor, shadows on the background). Keep the girl exactly as she is, same pose, same position, same scale, same lighting, same face, same line art and colours, including all of her hair, twin tails with long loose strands, arms, legs and shoes. Put her on a plain flat pure white background. Do not redraw or alter the character.
```
- 脸部重新打光（只动脸，衣服头发保持原样；出 3 个候选给用户选）：
```
Edit this illustration. Keep EVERYTHING exactly the same: the pose, camera angle, composition, the hair with its highlights and pink inner streaks, the ribbons, and the clothes with their dramatic cast shadows, soft fold shading and pink rim light, the stockings and shoes, line art and the plain white background. Change ONLY the face and neck: remove the dark cast shadow and grey tint from the face and neck so the skin is bright, fair and evenly lit with soft pink blush; make the eyes a little bigger and rounder with the full pink iris and bright highlights visible, and give her a gentle, slightly shy, cute expression instead of a glare. Same anime art style, crisp line art.
```
（不要写“让衣服也均匀受光”：会把衣服阴影抹平，用户明确不要。）

## 整图层（`T + ...`，2:3，2K）
- 后发：`the back hair only: the hair mass behind the head with both twin tails, their ribbons and the long loose strands, WITHOUT the front bangs; where the face and neck were, draw the hair mass as a solid shape. No face, no skin, no clothes.`
- 刘海：`the front hair only: the crown with its parting, the bangs, and the locks of hair that frame the face. No ribbons, no twin tails, no loose strands below the shoulders, no face, no skin, no clothes.`
- 左/右双马尾：`only the twin tail on the LEFT|RIGHT side of the image, complete from its black ribbon at the root to the tips, including the pink inner streaks. Nothing else.`
- 躯干：`the torso and legs only: frilled collar, blouse body, suspenders, belt, neck, choker, stockings, legs and shoes. No head, no hair, no arms or sleeves, no skirt, no bow. Paint the blouse sides and shoulders and thighs that those covered, naturally and completely.`
- 裙子：`the black skirt with its lace hem and the bows on it only. Nothing else.`
- 左/右手臂：`only the arm on the LEFT|RIGHT side of the image, complete as one piece: the whole puffy pink sleeve from the shoulder to the cuff, and the hand on the hip. Nothing else.`
- 领结：`only the black ribbon bow with the heart brooch and its hanging ribbon tails at the chest. Nothing else.`

## 脸部特写（3:4，把脸裁成特写再传）
- 脸底（`T + ...`）：`the bare face only, keeping the exact face outline, width and proportions of the picture: skin, blush, nose, chin and ears. Do NOT widen or fatten the cheeks, do NOT round it into a bun or circle; where hair covered the cheeks or jaw, continue the visible jawline and a slim tapered chin naturally. No hair, no eyes, no eyebrows, no mouth, no neck accessories, no clothes; paint smooth skin where they were and complete the forehead and temples.`
- 嘴（`T + ...`）：`only the closed mouth line. Nothing else.`
- 变体前缀：
```
Edit this close-up anime face illustration. Keep EVERYTHING identical (hair, bangs, face shape, skin, blush, line art, colours, position, scale) and change ONLY:
```
  - 闭眼：`both eyes are gently CLOSED: relaxed closed eyelids showing a curved dark lash line, no iris visible.`
  - 笑眼：`both eyes are closed in a happy smiling arc shape (like ^ ^), joyful, curved upward lash lines.`
  - 半张嘴（え）：`the mouth is open as if saying 'eh': a small open mouth with a pink tongue and a hint of upper teeth.`
  - 大张嘴（あ）：`the mouth is opened WIDE as if shouting 'ahh': a large open mouth with a visible pink tongue and upper teeth.`
  - 龇牙（い）：`the mouth is wide and stretched sideways as if saying 'eee': lips pulled wide showing clenched upper and lower teeth.`
  - 圆口（う/お）：`the mouth is a small round 'o' shape, as if saying 'oh'.`
  - 微笑：`the mouth is a gentle closed-lip smile, corners turned up.`

## 眼睛特写（16:9，双眼裁出后放大 2 倍）
- 眼球：`T + only the white of each eye (sclera): the complete eyeball shape of BOTH eyes, painting the part that the iris and the upper eyelid cover as the same eyeball shading. No iris, no highlights, no lashes, no skin.`
- 虹膜：`T + only the iris and pupil of BOTH eyes, each as a complete round disc (paint the part hidden under the upper eyelid), with the pink iris colour and dark pupil. No white sclera, no sparkles, no lashes, no skin.`
- 高光：`T + only the small bright white highlight sparkles inside the irises of BOTH eyes. Nothing else.`
- 睫毛：`T + only the dark eyelashes, upper eyelid line and eyeliner of BOTH eyes and the lower lash line. No sclera, no iris, no skin.`
- 星星眼：`Edit this close-up of two anime eyes. Keep everything identical (same position, scale, line art, colours) and change ONLY: both eyes are wide open and sparkling, with big bright star-shaped highlights and extra small sparkles inside the irises, shiny excited eyes.`

## 光头素体（4–6 层方案，社区做法，未实测）
推文配图的拆法：后发 / 光头素体（脸、眼睛、身体和内搭连在一起）/ 衣服 / 前发 / 小物，外加背景。作者的原提示词未公开，下面是按这个思路写的起点，需要实测：
- 光头素体：`T + the bald body base only: the face with eyes, eyebrows and mouth, the neck, the bare body and the inner bodysuit. No hair, no hair accessories, no outer clothes; paint the scalp smooth where hair was.`
- 后发：`T + the back hair only, as one complete hair mass; fill in the part hidden behind the head and shoulders.`
- 前发：`T + the front hair only: the bangs and the locks framing the face.`
- 衣服：`T + the outer clothes only, including the sleeves and gloves, without the head, hair or the bodysuit underneath.`
- 小物：`T + only the headgear / hair accessories. Nothing else.`

## 旧方案（不要再用）：纯绿幕抠色
```
This is a pixel-exact layer extraction for a Live2D rig: copy the kept pixels exactly, never redraw, restyle or invent strands. Keep the same canvas, position and scale. Everything NOT listed must be flat pure chroma green (#00FF00). Output only this layer: ...
```
在 Nano Banana Pro 上结果不稳定，在 3 上也没必要，直接要透明通道。

## 社区提示词（供参考，未实测）
一份社区 Live2D 零件图集提示词的思路：把立绘转成“头、发、颈、肩、胸”分区的零件图集，透明 4096×4096 画布，正交平铺，零件间留 40–80px 空隙，被遮挡部分补全；再用连通域分析自动切成单个 PNG。作者自己也怀疑输出只是“看起来像”。出处：proto_jp 的 X 帖、mlabo.org 的 Nano Banana 3 实测文章。
