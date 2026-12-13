<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="shared/assets/brand/logo_white.svg" />
  <source media="(prefers-color-scheme: light)" srcset="shared/assets/brand/logo_ink.svg" />
  <img src="shared/assets/brand/logo_ink.svg" alt="庆一 AI Logo" height="46" />
</picture>

# 文旅宣传片工作台

**简体中文** | [English](./README.en.md)

<p>
  <strong>面向 AI Agent 的 Opus 5.5 风格文旅 / 文创宣传片生产套件。</strong><br />
  内置横向宽弧和中央圆形接镜两套独立 Skill，配合本地审片与调序工作台使用。<br />
  <strong>AI 帮你写分镜、生图、写工程，你只需在浏览器里审图、听鼓点拖顺序、一键导出 1080p 大片。</strong>
</p>

<p>
  <a href="https://github.com/Qing1AI/cultural-film-studio/releases"><img src="https://img.shields.io/badge/版本-v1.2.1-E85D2F?style=for-the-badge" alt="v1.2.1" /></a>
  <img src="https://img.shields.io/badge/AI%20Agent-Claude%20Code%20%7C%20Cursor%20%7C%20Codex%20%7C%20Antigravity-9B7CE8?style=for-the-badge" alt="AI Agent 适配" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/免费自用-成片%20100%25%20归你可商用-2EAD7B?style=for-the-badge" alt="免费自用成片可商用" /></a>
</p>

<p>
  <img src="https://img.shields.io/badge/风格-Claude%20Opus%205.5%20同款锁弧卡点-D9A74A?style=flat-square" alt="Opus 5.5 同款锁弧卡点" />
  <img src="https://img.shields.io/badge/配套%20Skill-cultural--film（文旅宣传片）-5A9FD4?style=flat-square" alt="cultural-film Skill" />
  <img src="https://img.shields.io/badge/自带示例-《中国》完整工程开机即玩-1A1A20?style=flat-square" alt="自带中国示例" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/%C2%A9%202026-庆一%20AI%20版权所有-131317?style=flat-square" alt="庆一 AI 版权所有" /></a>
</p>

[先看效果](#-先看效果) · [一句话安装（发给 Agent）](#-怎么安装把这句话发给你的-ai-agent) · [人机协作怎么用](#-怎么用你当导演拍板agent-全自动干活) · [常见问题](#-常见问题) · [加入观众群](#-加入庆一-ai-观众交流群)

</div>

---

## 先看效果

Agent 把素材准备好后，会自动帮你打开下面这个**本地可视化工作台**。仓库里已经自带了一套完整的**《中国》示例工程**，装好打开按一下 **空格键**，就能直接听着鼓点试看完整 24 秒大片：

<p align="center">
  <img src="docs/images/studio-workbench.png" alt="文旅宣传片工作台界面" width="100%" />
</p>

工作台一键导出的 1080p 高清成片画面（Opus 5.5 同款弧形大字 + 35mm 电影胶片质感）：

| 第三幕随鼓点放大的弧形大字 | 终幕 4 秒安静居中落版（自动换成你的城市 / 品牌名） |
| :---: | :---: |
| <img src="docs/images/demo-frame-theres.jpg" alt="桂林漓江成片效果" width="100%" /> | <img src="docs/images/demo-frame-closing.jpg" alt="江南拱桥结尾成片效果" width="100%" /> |

---

## 本地多风格版本

本分支的工作台配套 [宽弧导演](skills/cultural-film/SKILL.md) 和 [中央圆形接镜导演](skills/cultural-film-round-match/SKILL.md) 两套技能。使用本分支时，在当前仓库运行 `npm install`、`npm run build:studio` 和 `npm run studio`。将 `skills/` 中的两个独立目录分别放到本机助手的技能目录，更新已有版本前先核对本机改动。下方原作者的安装链接仅适用上游版本。

在工作台选择视觉风格，在项目页或静图盲审页复制对应指令交给助手执行。在用素材齐全后可以直接在工作台生成审图拼图。详见[操作流程与两种技能的分工](docs/visual-styles.md)。

## 怎么安装？（把这句话发给你的 AI Agent）

本工具专为 **Claude Code / Cursor / Codex / Antigravity / OpenClaw** 等 AI Agent 设计，**不需要你手动折腾环境**。

### 方式一：一句话让 Agent 自动全装（最推荐）
直接把下面这段话复制发给你的 AI Agent：

```text
帮我安装「文旅宣传片工作台」和里面的 cultural-film Skill，并把本地工作台启动起来给我看：
https://github.com/Qing1AI/cultural-film-studio
```

你的 Agent 会自动读懂本页下方的部署指引，帮你完成：**下载工作台 → 安装依赖 → 检查 FFmpeg → 安装 `cultural-film` Skill → 启动 `http://127.0.0.1:3456`**。

### 方式二：只装 Skill（命令行一行）
如果你已经用过 `skills` CLI，也可以先装 Skill，再让 Agent 拉取工作台：
```bash
npx skills add Qing1AI/cultural-film-studio --skill cultural-film
```

<details>
<summary><b>给 AI Agent 执行的标准自动安装清单（Agent 自动读取，人类可跳过）</b></summary>

When a user asks you (the AI Agent) to install this repository, execute the following steps directly:

1. **Check prerequisites**: Verify `node -v` (requires Node.js ≥ 20) and `ffmpeg -version`. If FFmpeg is missing, instruct or install via `brew install ffmpeg` (macOS) / `winget install Gyan.FFmpeg` (Windows) / `sudo apt install ffmpeg` (Ubuntu).
2. **Clone & install the workbench**:
   ```bash
   git clone https://github.com/Qing1AI/cultural-film-studio.git
   cd cultural-film-studio
   npm install
   npm run doctor
   ```
3. **Register the `cultural-film` Skill**: Copy or symlink `skills/cultural-film/` into your Agent's skills directory (for example `~/.agents/skills/cultural-film`, `~/.claude/skills/cultural-film`, or `.cursor/skills/cultural-film`), and read `skills/cultural-film/SKILL.md`.
4. **Launch the local workbench**: Start `npm run studio` in the background and give the user the local URL `http://127.0.0.1:3456` so they can immediately preview the built-in `demo-china` project (press `Space` to play) or start creating their own city/cultural film.

</details>

---

## 怎么用？（你当导演拍板，Agent 全自动干活）

装好之后，以后每次想做新片子，**你只负责提需求和拍板，繁琐工作全部交给 AI Agent**：

| 阶段 | 你做什么（导演视角） | AI Agent + 工作台帮你做什么 |
| :---: | :--- | :--- |
| **1. 一句话开拍** | 对 Agent 说：<br />**「用 `cultural-film` 帮我做一部《杭州》的 Opus 5.5 风格文旅宣传片」** | 一口气完成：写四幕策划案 + 3 条定制配乐提示词 + **按工程选定的风格和节奏生成 16:9 静图** + 生成参考拼图放进工作台 |
| **2. 浏览器盲审 & 换配乐** | 打开工作台 **「02 静图盲审」** 看 36 张真图，打开黄弧+青色双线点「通过 / 重绘」，顺手在 **「01 项目与配乐」** 上传你刷好的正式配乐 | 传完音乐自动吸附真鼓点并落盘；点一键复制把修改清单或新配乐同步给 Agent，Agent 定点重绘后浏览器自动无缓存刷新 |
| **3. 加真视频动效**<br />*(可选)* | 在 **「03 动效体检」** 一键打包中文命名首帧图去 **Veo / 可灵 / 即梦 / Runway** 生成视频，回来点「扫描 Downloads 自动收片」 | 工作台自动把每个 MP4 匹配到对应照片、自动解锁隐藏帧并防止结尾定格，滑块微调起播秒数与倍速 |
| **4. 听鼓点调序 & 一键出片** | 在 **「04 实时调序」** 按空格听鼓点拖顺卡片（支持 36/28/26/24 卡、单镜构图微调、终幕锁定） → 点 **「05 渲染验收」** 一键导出 | 换新配乐可一键自动对齐真鼓点；自动导出 1080p 高清 MP4，并附上全部动态镜「起/中/尾」防撞字核验图 |

---

## 视觉风格与正式导出

新建项目时可以分别选择视觉风格与节奏模板。横向宽弧和中央圆形接镜分别生成参考拼图，并在工作台显示对应的人工审图要点。待审工程可以导出审片稿，在用镜头全部通过后可以导出正式版。命令与扩展方式见[视觉风格与审片](docs/visual-styles.md)。

## 常见问题

**Q：我该用哪款 AI Agent 来配这个工作台？**
> 只要支持 Skills 和本地命令的 Agent 都可以，推荐使用 **Claude Code / Cursor / Codex / Antigravity / OpenClaw**。

**Q：收费吗？做出来的视频能商用、发小红书和抖音吗？**
> 免费下载自用！你用这套工作台和 Skill 创作出来的视频成片 **100% 归你本人所有**，发任意平台、接商单变现都完全自由，无需任何分成。

**Q：必须全用 AI 视频吗？只有照片能不能直接出片？**
> 只有照片也能直接一键出片！如果顺手给开头、高潮和结尾的 8–10 张重点图配上 AI 动态视频（Veo / 可灵 / 即梦 / Runway 全支持），效果会更接近电影级大片。

**Q：没有配乐怎么办？**
> 工作台自带一段原创无版权 24 秒硬鼓点演示音轨，开箱就能试排；「01 项目与配乐」里也内置了现成的硬鼓点配乐提示词，方便你用 Lyria / Suno 刷出专属音乐后直接上传替换。

**Q：导出的视频会带默认 Logo 水印吗？可以加我自己的 Logo 吗？**
> **不会带任何默认水印！** 成片水印默认关闭且不内置默认 Logo。如果你想在视频右上角加上自己的品牌标识，只需在「01 项目与配乐」里打开「成片水印」开关并上传你自己的透明底 PNG / SVG（只传 1 张全片通用，传暗景白 + 亮景黑两版会自动按画面明暗切换）。

---

## 加入庆一 AI 观众交流群

装 Skill 遇到问题、交流各城市文旅选题与提示词，或者做好大片想来群里秀一下，欢迎扫码进群：

<p align="center">
  <img src="docs/images/community-qr.jpg" alt="庆一 AI 唠唠嗑观众群二维码" width="260" />
</p>

<p align="center">
  <sub>微信扫码入群 · 如二维码过期，欢迎在 Issues 里留言提醒更新</sub>
</p>

---

## 使用约定与版权声明

- **版权所有**：© 2026 **庆一 AI（Qingyi AI）** 版权所有。
- **免费自用 · 成片可商用**：任何个人与团队均可免费下载安装自用；**你创作出的视频成片 100% 归你所有，允许商业发布与变现**。
- **严禁抄袭换皮与上架第三方市场**：未经庆一 AI 书面授权，**禁止修改后二次分发、禁止换皮包装成你自己的工具/课程/插件、禁止把 `cultural-film` Skill 上架到任何第三方 Skill 市场**，也请保留工作台中的庆一 AI Logo 与版权声明。完整条款见 [LICENSE](./LICENSE) 与 [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)。

---

<div align="center">
  <sub>如果这个工作台帮到了你，欢迎点亮右上角 <b>⭐ Star</b> 支持 庆一 AI！</sub>
</div>
