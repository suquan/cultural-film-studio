# 锁弧文旅宣传片 · 黄金 Prompt 范例与避坑手册（Prompt Playbook）

本手册配套 [SKILL.md](../SKILL.md) 使用，专治 AI 生图时最容易出现的「普通旅游照、跟半圆毫无关系、建筑/人像刺破叠字带、AI 塑料感」四大顽疾。

---

## 按工程选择构图提示词

后面的八类例子属于横向宽弧。中央圆形接镜和三分构图分别用下面的骨架，按当地实景和当前镜头补足细节。

### 中央圆形接镜

写清圆是什么、它在画幅中的圆心、当前是全景还是近景，以及它与前后镜的关系。例子是俯拍装有地方小吃的圆盘，接正对灯笼的镜头。两个圆心可以对在同一位置，直径可随景别变化。开场地标和结尾城市全景由故事决定构图。中心出现短句的镜头给文字留下明度对比。

### 三分构图叙事

写清主体在右侧哪一个三分交点，人物的目光或动作指向哪里，以及能识别地点的环境。例子是手艺人在右侧操作，前景能辨认器物，左侧用一面素墙留出排字空间。地平线位置随景别决定，物件和地标按实景保持比例。

## 一、为什么容易画偏？（5 种真实破圆反例 → 正确天然借弧改法）

| 常见翻车镜头（Gate 2 一律判死刑） | 为什么废了？ | ✅ 正确天然借弧改法（不畸变、秒贴 `R=2200px` 黄弧） |
| :--- | :--- | :--- |
| **平铺满屏壁画 / 书画 / 工艺纹样** | 整个画面塞满图案，没有天际线也没有半圆，切进片子像 PPT 幻灯片 | 改为**有真实弧边的载体**：如仰拍**圆形藻井穹顶弧沿**、低机位俯看**圆形绘瓷大盘/圆竹匾/圆绷刺绣**的上沿弧，上半幅留纯暗室或纯素桌影 |
| **正中直挺方塔 / 楼阁 / 摩天楼全景** | 建筑笔直向上刺破 `y=52%` 甚至顶到画面最上沿，彻底切断全片半圆连贯感 | **两条解法**：① 选该城市**本身带圆穹/拱桥/曲檐**的地标；② 对必须出场的直立/方正地标，用 **600mm 超长焦拍一轮巨大圆日或满月在建筑正后方缓缓升落**，用日月大圆盘承弧（建筑保持笔直低位，绝不鱼眼掰弯） |
| **舞者/人物靠左站立 + 右边整片黑幕** | 画面只是一条竖直人形，跟半圆毫无视觉呼应 | **借动作与道具成 `∩` 宽凸弧**：如舞者**居中低位挥起整条宽长彩绸/披帛/折扇**在 `y=52%` 形成宏大饱满拱弧，或非遗传人**居中双手捧圆器/戴宽檐大圆帽/圆银冠** |
| **俯拍 `∪` 形凹山谷或游客密布观景点** | 两边山坡往左右上角翘起是**凹弧（与全片凸弧相反！）**，且游客栏杆像随手手机照 | 换低机位长焦**只取一道平滑凸起的沙脊/山肩/拱桥/水面半圆倒影**，彻底清掉栏杆与杂乱人群，保证弧面是向中间隆起的 `∩` 凸弧 |
| **斜铺满屏的卷纸 / 桌面特写** | 倾斜直线切分画面，既无半圆又破坏中央叠字区亮度均匀度 | 机位回正对称，用**圆口瓷碗/圆陶碟/竹蒸笼/圆木印章/卷纸筒圆弧顶沿**撑满下半幅 `x=0%→100%`，上半幅给均匀纯色暗影或亮窗光 |

---

## 二、8 大品类黄金锁弧英文 Prompt 范例（可直接套改地域元素）

每条 Prompt 生成时**必须先在开头拼上 `SKILL.md` 第三节的 `ANTI_AI_ARC_STYLE` + `UPPER_LIGHT` 或 `UPPER_DARK`**，再接下面对应的具体场景描述：

### 1. 自然山河凸弧（沙脊 / 茶山 / 雪坡 · 亮底或暗底）
```text
SUBJECT (NATURAL RIDGE ARC — LIGHT):
200mm telephoto sunrise documentary photograph of sweeping golden desert sand dunes along an ancient silk road ridge.
Sweeping 100% edge-to-edge across the lower half along the exact wide convex arc (apex x=50%, y=52%; edges y=72%) is ONE silk-smooth, sunlit warm amber-gold sand dune crest with wind-rippled shaded sand slope below.
Walking peacefully in tiny authentic telephoto silhouette right along the central ridge crest (occupying ONLY 6-8% of frame height so they NEVER break the sweeping half-circle!) are three Bactrian camels and a guide, with gossamer wisps of golden windblown sand drifting off the ridge.
Filling y=0%-48% is a calm, pale dusty-apricot and muted mist-ivory pre-dawn sky completely uncluttered.
```

### 2. 天然圆穹 / 拱桥建筑（绝不掰弯直线 · 亮底/暗底皆宜）
```text
SUBJECT (ARCHITECTURAL DOME / ARCH — DARK):
Architectural Digest blue-hour telephoto photograph of a monumental curved brushed-titanium and warm-lit glass cultural dome rising calmly above a dark glassy reflection pool.
Rising organically 100% edge-to-edge across the lower half along the exact wide convex arc (apex y=51%, edges y=74%) is the seamless curved dome crown in 100% truthful proportions, with warm subtle interior gallery light glowing along its lower base — ZERO vertical spires stabbing above y=52%.
Filling y=0%-48% is a pure, velvety midnight-navy twilight sky completely uncluttered.
```

### 3. 非遗手作与圆器（竹蒸笼 / 刺绣圆绷 / 陶碗 / 铜锅 · 极强电影质感）
```text
SUBJECT (HERITAGE CRAFT VESSEL — LIGHT):
Low eye-level 85mm f/1.4 Kodak Portra 400 morning documentary photograph inside a sunlit traditional teahouse.
Sweeping cleanly edge-to-edge across the lower half along the exact wide convex arc (apex y=53%, edges y=72%) is the weathered circular woven-bamboo rim of a large dim sum steamer basket holding handcrafted translucent shrimp dumplings, while delicate backlit wisps of white morning steam curl gently upward.
Filling y=0%-48% is airy, luminous, pale warm-ivory frosted morning window daylight completely uncluttered.
```

### 4. 文物珍宝与圆心图腾（藻井 / 铜镜 / 瓦当 / 银冠 · 0.2s 闪切王牌）
```text
SUBJECT (ARTIFACT / RELIC ARC — DARK):
Museum-grade 85mm cinema close-up photograph of an ancient patinated bronze circular relic disc / ornate silver phoenix crown emerging solemnly from shadow.
Rising symmetrically 100% edge-to-edge across the lower half along the exact wide convex arc (apex y=52%, edges y=72%) is the authentic aged metallic circular outer rim and intricate relief craftsmanship catching restrained warm gallery directional side-light.
Filling y=0%-48% is pure, velvety pitch-black museum darkroom void completely uncluttered.
```

### 5. 瞬间动态自然弓弧（抛圆网 / 展翼 / 浪唇 / 甩彩绸 · I2V 必做王炸）
```text
SUBJECT (DYNAMIC MOTION ARC — LIGHT):
35mm coastal documentary photograph at pale misty daybreak. On a weathered wooden fishing boat in calm silver-blue water, a traditional fisherman in a woven bamboo hat throws a large circular cast net into the air.
At the peak of its flight, the taut circular mesh blooms open into ONE sweeping organic convex dome arc spanning edge-to-edge across the lower-middle frame (upper net crest at y=51%-53%, sloping naturally down to y=70% left and right), tiny glistening water droplets catching pale morning sun.
Filling y=0%-48% is calm, pale cool-ivory morning mist sky completely uncluttered.
```

### 6. 长焦 600mm 超级日月借圆（让平直地标/跨海大桥优雅入弧！）
```text
SUBJECT (TELEPHOTO SOLAR/LUNAR BORROWED ARC — LIGHT):
600mm super-telephoto dusk documentary photograph capturing a gigantic, softly glowing pale amber-crimson setting sun disc rising smoothly behind a straight modern cross-sea viaduct / historic city skyline silhouette.
The gigantic authentic circular upper rim of the telephoto sun itself forms the sweeping wide convex arc across the frame (cresting cleanly at y=52%, sloping gently to y=72% left and right), while the strictly straight, undistorted bridge deck and tiny vehicle silhouettes slice horizontally across the lower third below y=65% — ZERO fisheye distortion!
Filling y=0%-48% is calm, hazy pale golden-ivory atmospheric dusk sky completely uncluttered.
```

### 7. 当代科创与精密智造（晶圆 / 3D 打印半球 / 光学环形灯）
```text
SUBJECT (MODERN TECH PRECISION ARC — LIGHT):
Ultra-clean 85mm industrial macro documentary photograph inside a bright semiconductor cleanroom.
Rising 100% edge-to-edge across the lower half along the exact wide convex arc (apex y=52%, edges y=72%) is the razor-sharp circular upper arc of a real 12-inch photolithography silicon wafer shimmering with restrained subtle iridescent micro-die grid patterns under clean diffused overhead lab light.
Filling y=0%-48% is spotless, calm, softly bright pure-white cleanroom negative space completely uncluttered.
```

### 8. 终幕 4 秒宁静落版（`#36` 专用：低弧静水 + 50% 以上纯净天光）
```text
SUBJECT (CLOSING SERENE LOCKUP — LIGHT OR DARK):
Serene, poetic wide-angle 35mm cinema twilight photograph of an iconic single-arch ancient stone bridge / tranquil crescent bay water horizon.
Positioned calmly in the lower half along a gentle, peaceful wide convex arc (apex slightly lower around y=55%-58%, edges y=74%) are the weathered stone arch and its quiet glassy water reflection (with a tiny wooden boat gliding peacefully below).
Filling the ENTIRE upper half (y=0%-50%) is a vast, breathtakingly serene, spotless pale twilight sky with subtle film grain — perfectly balanced for a quiet, horizontally centered 0-degree closing title lockup.
```

---

## 三、图生视频（I2V）锁机位英文 Prompt 模板（Veo 3.1 / 可灵 / 即梦 / Runway 通用）

> 核心原则：**机位绝对死锁（Zero camera pan, tilt, or zoom）**，否则视频一推拉就把我们严丝合缝锁好的 `R=2200px` 半圆弧线全毁了！同时所有运动幅度保持克制自然，**严禁飞溅物/手臂/旗帜冲进上半幅叠字区**。

标准模板：
```text
Locked-off static tripod cinema camera, 24fps, 35mm film grain.
Keep the exact framing, upper negative space, and the sweeping lower convex arc strictly locked in place from frame 1.
[Describe ONE single, physically natural, continuous local motion already underway at frame 1 — e.g., gentle silk steam curling softly upward / calm water ripples gliding under the bridge / camels walking two slow paces right along the crest / dancer's silk ribbon drifting subtly below y=54%].
Keep all architecture, horizon lines, and upper sky/backdrop completely stable and uncluttered.
Zero camera pan, tilt, dolly, or zoom.
```

---

## 四、硬瞬态配乐 Prompt 避坑规范（Lyria 3.5 / Suno / Udio）

- **必写要素**：`116–118 BPM`、`dry acoustic percussion`、`tight crisp transients`、`clear silence between hits`、明确四幕加速时间节点（如 `0–6.4s slow spacious pulse → 6.5–11.6s doubled pulse with single dry gong at 10.6s → 11.6–19.8s escalating staccato ticks → 19.9–24.0s abrupt silence with single delicate bell decay`）、`no vocals / instrumental only`。
- **永久禁词（写必翻车，导致全曲糊成一团卡不上点）**：
  - ❌ `cinematic orchestral`
  - ❌ `sweeping strings`
  - ❌ `ambient pads`
  - ❌ `lush reverb wash` / `epic trailer buildup`
