---
name: cultural-film
description: 为本地文旅宣传片策划分镜、准备静图或动效，并使用文旅宣传片工作台审图、卡点和导出。适用于横向宽弧和中央圆形接镜。
license: Qingyi AI Source-Available Free-Use License (No Derivatives / No Repackaging / No Third-Party Marketplace Listing — see ../../LICENSE)
copyright: Copyright (c) 2026 庆一 AI (Qingyi AI). All Rights Reserved.
---

# 文旅宣传片（cultural-film）· 庆一 AI 导演技能包

> **版权与授权提示**：本 Skill 归 **© 2026 庆一 AI（Qingyi AI）** 所有，遵循本仓库根目录 [LICENSE](../../LICENSE)。你可以免费安装到自己的 Claude Code / Cursor / Codex / Antigravity 中用于创作（你产出的视频成片 100% 归你所有并可商用）；**严禁修改后再分发、二次封装换皮，或上架任何第三方 Skill / 插件市场**。

## 先确认任务和风格

1. 用户只要元素梳理、分镜方案或单张样图时，交付这一阶段的内容。用户要改已有项目时，先重新读取磁盘最新的 `projects/<slug>/project.json` 和审图意见，保留已选素材、音轨和节奏。

2. 按工程的 `styleId` 选择构图方法。旧工程通过已有圆形标记识别中央圆形接镜，其余沿用横向宽弧。节奏独立取自 `audio.activePresetId` 和 `slots`。36 镜只是其中一种节奏。

3. 从 [提示词手册](references/prompt-playbook.md) 读取当前风格的示例。为单个镜头写清地域依据、主体物件、机位、比例、光线和文字留白，并保留 `imagePrompt`。新增风格的目标与人工审图项见工作台 `shared/visualStyles.ts`。

4. 用户给出一种新的参考风格时，先说明它的镜头组织方法、建议的样片和审图要点。经用户确认后才把它加入工作台选项。

## 准备工程和素材

- 工作台默认地址为 `http://127.0.0.1:3456`。需要本地部署时，在用户选定的仓库安装依赖，运行 `npm run doctor`，用 `npm run studio` 启动。继续制作时使用现有工作台和工程目录。

- 整片策划写入 `directorPlan`，镜头题材和构图依据写入 `assets[].shotBrief`，并按 `shared/schema.ts` 校验。最终图片存入相应的 `stills/` 目录。新图或重绘后的图设为 `pending`，已通过的旧图沿用审核记录。

- 使用用户选定的实景参考约束比例和形制，使用自然光线与机位组织构图。图片保持无字，排字由工作台负责。成片水印使用用户明确提供并要求添加的标志。

- 用户要动效时，按镜头准备固定机位图生视频提示词和无字首帧，在 `tab=motion` 打包、上传或扫描收片。如果当前没有生图或图生视频模型，说明具体能力，先交付可完成的策划、首帧或提示词。

## 检查和审图

在工作台根目录运行以下命令检查引用文件、更新图片亮暗标记、生成当前风格的两套审图材料。

```bash

npm run check-project -- --project <slug> --fix-polarity

npm run audit-sheets -- --project <slug>

```

- 查看 `work/audit_blind_*.jpg` 的主体辨识度，再看对应的 `audit_arc_*.jpg` 或 `audit_circle_*.jpg`。核对项目风格的参考线、实际排字位置和连续切换的视线。 `audit_report.json` 记录生成时的工程与审图状态。

- 拼图成功代表审图材料已准备好。把看到的问题和建议标到对应镜头，供用户审片拍板。用户给出修改清单后定向重绘，不替用户批量把待审镜头改为通过。

## 调序和导出

- 策划及配乐交付入口为 `/?project=<slug>&tab=project`，审图用 `tab=stills`，实时调序用 `tab=sorter`。从新版工程读取起止帧和顺序，先听拍点再检查字和画面。

- 待审阶段在 `tab=render` 导出「审片稿」，命令是 `npm run render -- --project <slug>`。MP4 保存为 `out/<slug>_preview.mp4`。交付时清楚写明审图状态和仍需修改的镜头。

- 用户确认在用镜头后，运行 `npm run check-project -- --project <slug> --require-approved`，再用「导出正式版」或 `npm run render -- --project <slug> --final`。正式版保存为 `out/<slug>_master.mp4`。检查真实导出文件的开头、字幕和动态镜头抽帧。
