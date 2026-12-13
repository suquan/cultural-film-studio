---
name: cultural-film
description: 庆一 AI 文旅宣传片工作台的横向宽弧导演技能。用于指定物理锁弧半圆、横向宽弧或解析为 arc 的工程，负责 35mm 胶片分镜、无字生图、定向重绘、宽弧审片与硬鼓点卡点成片。
license: Qingyi AI Source-Available Free-Use License (No Derivatives / No Repackaging / No Third-Party Marketplace Listing — see ../../LICENSE)
metadata:
  copyright: Copyright (c) 2026 庆一 AI (Qingyi AI). All Rights Reserved.
---

# 文旅宣传片（cultural-film）· 庆一 AI 导演技能包

> **版权与授权提示**：本 Skill 归 **© 2026 庆一 AI（Qingyi AI）** 所有，遵循本仓库根目录 `LICENSE`。你可以免费安装到自己的 Claude Code / Cursor / Codex / Antigravity 中用于创作（你产出的视频成片 100% 归你所有并可商用）；**严禁修改后再分发、二次封装换皮，或上架任何第三方 Skill / 插件市场**。

> **生图前必读参考手册**：确认宽弧风格后，执行分镜策划、出图与定向重绘前，**必须同时阅读** [references/prompt-playbook.md](references/prompt-playbook.md)（内含 8 大品类黄金锁弧英文 Prompt 范例、破圆反例对照、I2V 锁机位模板与配乐提示词模板）。

---

## 一、识别宽弧项目和本次任务

- 优先打开工作台指令指向的仓库和 `projects/<slug>/project.json` 最新版本。工程的显式 `styleId` 优先，本技能只处理 `arc`。仅在字段缺失时，`canvas.guide === "circle"` 或 `typography.roundMatch === true` 表示旧圆形项目，其余旧工程按宽弧处理。音乐、节奏名和镜头数不决定构图。
- 如果工程为 `round-match`，改用同一工作台的 `skills/cultural-film-round-match/SKILL.md`，不拼接本手册的提示词。若工作台指令和磁盘工程指向不同风格，先核实最新项目和用户意图，保留已有素材。遇到未知风格不默认套用宽弧。本机安装版与工作台版本不一致时，以目标工作台仓库内的 `skills/cultural-film/` 主文件和同目录手册为一套。
- 用户指定先列元素、只写分镜、只做样图、单独检查、同步配乐、补图或定向重绘时，仅完成该阶段。用户要求制作整片时，一次完成该项目的策划、分镜、实际出图与自检。每一种任务都保留下面的宽弧创作约束。
- 继续使用已运行的工作台。需要本机部署时在用户选定的仓库检查依赖，运行 `npm run doctor` 和 `npm run studio`。默认地址为 `http://127.0.0.1:3456`。工程数据统一写入工作台，不另建审图网页。
- 新建宽弧工程写 `styleId: "arc"`。节奏由用户选择的时间线决定，可选 36、28、26、24 卡。已有工程以实际 `slots`、`order` 为准。界面第 N 槽用 `order[N - 1]` 的 ID 查找 `assets`，时长取 `slots[N - 1].durationFrames / canvas.fps`。素材 ID 与槽号可能不同。下文中的固定镜号、数量和时间是经典 36 卡示例。

## 二、灵魂制作铁律（四条不可妥协的红线）

> 普通旅游风景照、壁画平拍、站立人像、方正建筑即使画质很好，缺少承弧物也不能直接入片。每镜都须满足以下约束。

### 铁律 1：严锁宽凸半圆，绝不破圆，绝不畸变
- **精确几何落位**：每镜主体自身的真实物理轮廓，必须从画面最左侧到最右侧撑满下半幅，形成一道**连贯、宽阔、平缓的凸起半圆弧（`∩` 形）**：
  - 弧线最高顶点严格居中在 **`x = 50%`, `y = 50%–54%`**（对应 1080p 主参考弧 `cx=960, apexY=560, R=2200px`）；
  - 向左右两侧平滑自然下降至 **`y = 68%–76%`**（绝不是画幅中间孤零零的小圆球！）；
  - **禁止破圆**：绝不允许塔尖、高楼、树干、旗杆、站立人物或平铺画面刺穿 `y = 52%` 冲进上半幅；
  - **上半幅留白（`y = 0%–48%`）**：必须是平静、干净、无杂物的呼吸感负空间（亮空/浅雾/素墙，或深蓝调夜空/纯黑暗幕），确保经典 36 卡第三幕 `#16–#35` 青色叠字带（`y = 42%–52%`）与终幕 `#36`（`y = 31%–40%`）100% 干净可读！
  - **实际排字**按当前槽位 `textGroup` 检查，`closing` 对应终幕。开启 `typography.shotTitles` 时检查逐镜标题框、`titlePosition`、双语副标题和终幕签名。所有底图保持无字，辅助线只供审片。
- **绝不强行掰弯**：只通过**选材**与**机位**获得天然半圆；严禁把人脸、直屋脊、方形古建做鱼眼扭曲，也绝不凭空 P 假水池或假拱桥。

### 铁律 2：只选「天然带大凸弧」的地域基因（白名单 vs 破圆黑名单）
每镜在 0.3 秒免标题状态下必须一眼认出地域基因，且**必须能答出“究竟是哪一个真实物体撑起下半幅宽凸半圆”**：

| ✅ 天然带大凸弧白名单（优先选） | ❌ 破圆黑名单（直接枪毙，严禁入选） |
| :--- | :--- |
| **自然凸弧**：沙漠沙脊、圆丘茶山、雪坡山脊、翻涌浪唇、垂弯果枝 | **平铺满屏画幅**：整幅壁画平拍、满屏书画、铺满桌面的斜纸卷 |
| **天然圆穹与拱建**：单孔石拱桥、城门砖券、大剧院/体育场穹顶、土楼瓦顶、天文台半球、凉亭圆顶、锅耳山墙 | **突兀直立建筑**：正中直挺拔起的方城、多层高塔、常规摩天大楼群游客全景照 |
| **圆器、圆盘与非遗器物**：竹蒸笼、大圆瓷盘/漆盘/陶盘、刺绣圆绷、圆形藻井/瓦当/铜镜/印章、圆顶银冠、180° 折扇、大红灯笼顶弧、铜锅沿、12 英寸硅晶圆 | **靠边直立人像**：人站在左侧/右侧 + 大片空黑幕布（毫无半圆关系） |
| **瞬间动作弧 & 长焦借圆**：空中张开的圆渔网、展翼成 `∩` 的大鸟、**600mm 长焦超级巨日/巨月做半圆背景**（让平直大桥/城市天际线自然横切大圆） | **凹形视角 & 游客照**：俯拍两边山坡向上翘的 `∪` 形凹山谷、密密麻麻游客与栏杆、抽象微距、廉价青橙 HDR |

### 铁律 3：Gate 1（出图前拆雷）+ Gate 2（拼图肉眼自检并当场重绘）
- **Gate 1（出图前）** 每镜都必须写清承弧物理对象（`arcSource`）、具体承弧边缘、实景依据、机位和大小参照。规划明暗交替（`polarity: L/D`，36 卡争取 ≥30/35，其他时间线按同等比例安排）。破圆题材在策划阶段直接更换。已指定的题材优先调整机位或选择合理载体。用户未授权换题材时，列明问题并给出替代方案。
- **Gate 2（出图后）** 在工作台根目录依次运行以下两条命令，核实退出码与输出。

```bash
npm run check-project -- --project <slug> --fix-polarity
npm run audit-sheets -- --project <slug>
```

在工作台审片页可点「检查并生成拼图」核对引用文件和时间线，生成盲审与构图拼图。这个按钮保留明暗标记及用户的审片状态。只审图或同步配乐时运行同样的两条命令，去掉 `--fix-polarity`，不重绘。若本轮命令失败，报告缺项，避免把旧拼图误作本轮结果。需要局部试镜时使用 `npm run audit-sheets -- --project <slug> --partial`，单独查看 `work/partial/` 下的报告和拼图。

1. 检查引用文件和像素明暗校准结果。按本轮 `work/audit_report.json` 核对 `styleId: "arc"`、时间线提示、素材顺序与拼图清单。完整工程必须无缺图、无空槽。命令成功不代表视觉合格。
2. **亲眼查看本轮全部** `work/audit_blind_*.jpg` 和 `work/audit_arc_*.jpg`。经典 36 卡共 6 张。先用 0.3 秒免标题盲辨，再逐镜看主体能否贴住亮黄 `R=2200px` 弧线，弧顶和两肩能否接住前后镜，标题是否避开主体。默认弧字参考线为 `y=454/562`，终幕为 `y=340/430`，逐镜标题按实际青色框和工作台排字复核。
3. **本次制作范围内**凡是破圆、不贴黄弧、压青线、0.3 秒认不出或出现明显 AI 畸变的图，当场重绘，重跑两条命令并重新目视检查。只审图时，或问题出在范围外的其他镜头时，报告对应槽号、素材 ID 和问题，保留原图。单张试镜、备选素材或缺图导致整片拼图不可用时，单独核对原图与实际参考线，说明未完成的检查。未能查看图片时不声称已目检。

### 铁律 4：槽位锁死节奏，先跑真视频再终排
- 时长、重拍爆点（经典 36 卡的 `#14` 强锣、`#23` 主高潮）与四幕弧字绑定实际槽位。
- 需要动效且静图全过后，经典 36 卡的 8–12 个真视频名额全部集中投向 1s+ 长镜、强重拍与 4s 终幕，经工作台收片解锁 `elst` 隐藏帧后再定终排；0.2s 闪切永远放锋利静图。

---

## 三、强制英文生图 Prompt 骨架（每镜必带，严禁删减！）

生成每一张 16:9 静图时，**必须把以下几何与胶片骨架直接拼进英文 Prompt 头部**（完整 8 大品类示范见 [references/prompt-playbook.md](references/prompt-playbook.md)）：

```text
MANDATORY 35MM CINEMA & ARC-LOCK STANDARD (Opus 5.5 / A24 / Leica SL2 / Kodak Vision3 500T or Portra 400):
Authentic 16:9 documentary film still with organic real-world texture, restrained muted natural colors, soft highlight roll-off, delicate 35mm film grain.
STRICT ANTI-AI-SLOP: ZERO oversaturated HDR, ZERO cyan-orange glow, ZERO glossy plastic CGI, ZERO fake circular ponds or invented arches, ZERO distorted/fisheye faces or bent straight roofs, ZERO text, logos, watermarks, or borders.
STRICT UNBROKEN WIDE CONVEX HALF-CIRCLE GEOMETRY (NON-NEGOTIABLE):
ONE dominant, natural, continuous wide gentle convex circular arc ("∩" dome silhouette) formed by the subject's OWN authentic physical shape, spanning 100% edge-to-edge from far left to far right across the lower half:
- Smooth highest apex strictly centered horizontally at x=50%, y=50%-54% from top;
- Sloping gently and symmetrically downward to y=68%-76% at the far left and far right frame edges (NEVER a tiny isolated circle, NEVER flat full-bleed, NEVER pushed to one side, NEVER concave "∪").
- CRITICAL: NOTHING tall may stab vertically upward above y=52% into the upper half! Keep the entire upper half (y=0%-48%) calm, clean, breathing negative space.
```

以上为 `ANTI_AI_ARC_STYLE`。按每镜明暗极性追加以下一段，再接手册里的具体场景描述。
- **亮底镜 `UPPER_LIGHT`（`polarity: "L"`，配黑字）**：
  `UPPER NEGATIVE SPACE (LIGHT): Fill the entire upper half above the arc (y=0%-48%) with calm, luminous, completely uncluttered bright negative space (pale overcast mist, soft dawn sky, pale snow haze, or clean warm ivory plaster) for crisp dark serif typography.`
- **暗底镜 `UPPER_DARK`（`polarity: "D"`，配白字）**：
  `UPPER NEGATIVE SPACE (DARK): Fill the entire upper half above the arc (y=0%-48%) with deep, quiet, completely uncluttered dark negative space (velvety twilight navy, pitch-black night sky, or deep matte darkroom shadow) for crisp warm-white serif typography.`

---

## 四、`project.json` v1.1 写入规范

严格遵守 `shared/schema.ts` 的 `ProjectSchema`：
1. **`directorPlan`（展示在工作台「01 项目与配乐」顶部）**：写入 `logline`、`visualTone`、`acts[]`（四幕）和 `musicPrompts[]`（整片首轮默认 3 条本片定制 116–118 BPM 硬瞬态配乐 Prompt，**禁写** `cinematic orchestral`、`sweeping strings`、`ambient pads`、`reverb wash`）。
2. **`assets[]` 字段分工**：
   - `shotBrief` 内记下分镜画面说明与承弧物理对象（`arcSource`），不额外添加未声明字段。
   - `imagePrompt`：保存该镜完整英文锁弧生图 Prompt（方便后续定点微调重绘）；
   - `qcStatus`：新图与刚重绘好的图**一律设为 `"pending"`（待审）**，严禁设成 `"redraw"`；
   - `qcNote` 新建时留空 `""`，重绘保留用户已经填写的意见。
   - `polarity`：写入初判 `"L"` / `"D"`，随后必跑 `--fix-polarity` 自动按实测像素亮度校准。
3. **`typography.acts`**：支持纯中文（如 `进了门 / 就是 / 自家人 / 山西`）或纯英文（如 `There’s / more to / discover / China`）。
4. **`exportWatermark`（成片右上角水印，严格默认关闭）**：新建项目必须写入 `"enabled": false, "lightBgLogo": "", "darkBgLogo": ""`。本工作台**不内置任何默认成片水印 Logo**，**严禁** Agent 擅自开启成片水印，也**严禁**将工作台界面自用的图标（`shared/assets/brand/`）复制到 `projects/<slug>/brand/`；仅当用户自行在工作台「01 项目与配乐」开启开关并上传自己的透明底 SVG/PNG（或明确提供自己的 Logo 文件）时才启用。

---

## 五、按任务范围交付

### 首次制作整片

1. 新项目用工作台初始化目录和节奏。读取最新分镜与配乐，按实际时间线补齐 `directorPlan`、`assets` 和 `order`。给每个新素材分配唯一 `id`、`zhTitle` 和相对工程目录的 `stillFile`。逐镜完成 Gate 1。需要动效时为强拍和长镜候选记录 `motion.tier`、`motion.motionIdea`、`motion.prompt`，经典方案选 8–14 镜候选。
2. 以第三节完整骨架、明暗片段和该镜场景组成最终提示词。用当前环境真实可用的生图工具（如 Codex 的 `image_gen`）生成全部 16∶9 无字静图，按工具能力分批处理。若提供了当地实景参考，核验形制、比例和细节后用于生成。按 `stillFile` 验证图片实际可解码、比例正确、内容与分镜相符。经典 36 卡通常为 `stills/shot_01.jpg` 至 `stills/shot_36.jpg`。
3. 逐镜保存实际投给工具的完整英文 `imagePrompt`，将成功生成的图片标为 `pending`。工具不可用或生成失败时明确列出未完成的镜头，保留已有图片和审核状态，不以占位图替代。
4. 完成 Gate 2 的两项技术检查和人工目检后，交付 `http://127.0.0.1:3456/?project=<slug>&tab=stills` 与 `?project=<slug>&tab=project` 供用户审图、查看策划与配乐。保留人工通过权。

### 补图、重绘与同步

- 写图前核对目录名、`meta.id` 与目标素材 ID。若其他素材 ID 共用同一张图片，给重绘目标分配新的独立 `stillFile`，保留原文件。已挂接 `motion.videoFile` 的镜头在成片中优先播放该视频。需核对新图和视频是否一致，报告需要更新的动效，保留现有视频与关联关系，除非用户要求更换。

- 每次重新读取磁盘工程，按素材 ID、文件是否存在和最新意见核对范围。只补缺图时仅生成缺失文件。指令还包含空槽时优先匹配已有分镜或备选素材，缺少合适素材才按该槽补分镜、图片和 `order`。已有图、时间线、音轨和工作台里已通过的内容保持不变。新工程尚无分镜时按用户要求的范围先补分镜。
- 处理修改清单时仅改清单所列且仍待处理的素材。对 `redraw` 保留题材并修正画面，对 `replace` 换用符合选材要求的题材。用户明确点名的单镜按指定范围处理。检查相邻镜头和同一素材的其他在用槽。成功后更新对应图、`shotBrief` 和 `imagePrompt`，仅这次出图的素材回到 `pending`，再执行 Gate 2。写回前复核工作台最新数据，避免覆盖并发修改。
- 只同步音乐或调整时间线时，核对新音轨、切点、时长和排字，按实际播放顺序复查亮暗与接镜。若需补画另列建议。

### 动效、调序与导出

- 需要动效时在 `tab=motion` 打包无字首帧和手册中的锁机位提示词，用用户选定的图生视频工具制作并收片。到 `tab=sorter` 按真实鼓点和动效调序，检查切点、标题及画面稳定性。
- 用户要预览时在 `tab=render` 导出审片稿，或运行 `npm run render -- --project <slug>`，输出 `out/<slug>_preview.mp4`。
- 用户已确认在用镜头且要正式导出时，先运行 `npm run check-project -- --project <slug> --require-approved`。通过后运行 `npm run render -- --project <slug> --final`，输出 `out/<slug>_master.mp4`。核对真实首帧、字幕和动态镜头起中尾抽帧。不要替用户批量标为通过。
