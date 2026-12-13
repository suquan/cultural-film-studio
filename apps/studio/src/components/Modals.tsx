import React, { useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { BRAND_CONFIG } from "@shared/brand.config";
import { VISUAL_STYLE_IDS, VISUAL_STYLES, type VisualStyleId } from "@shared/visualStyles";
import { PRESET_KEYS, TIMELINE_PRESETS, type PresetKey } from "@shared/presets";

interface LicenseModalProps {
  onClose: () => void;
}

export const LicenseModal: React.FC<LicenseModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={BRAND_CONFIG.licenseTitle}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-row" style={{ justifyContent: "space-between" }}>
          <div className="flex-row" style={{ gap: 10 }}>
            <img src="/shared-assets/brand/logo_white.svg" alt="庆一 AI Logo" className="brand-logo-img" />
            <div>
              <strong style={{ fontSize: 15 }}>{BRAND_CONFIG.productName} · 开源使用与版权声明</strong>
              <div style={{ fontSize: 11.5, color: "var(--text-2)" }}>{BRAND_CONFIG.copyrightNotice}</div>
            </div>
          </div>
          <button className="btn btn-ghost btn-icon" aria-label="关闭弹窗" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="info-box" style={{ borderColor: "var(--jade-border)" }}>
          <div className="flex-row" style={{ justifyContent: "space-between" }}>
            <strong style={{ fontSize: 13, color: "var(--jade)", display: "inline-flex", alignItems: "center", gap: 6 }}>
              <ShieldCheck size={14} /> 允许做什么（免费开放使用）
            </strong>
            <span className="badge badge-jade">Source-Available Free Use</span>
          </div>
          <div style={{ fontSize: 12.5, color: "var(--text)", lineHeight: 1.65 }}>
            1. 任何个人及团队均可从 GitHub <strong>免费下载、安装并在本地使用</strong>本工作台、渲染引擎及内置 AI 导演 Skill（<code className="mono">skills/</code>）。<br />
            2. 你使用本工具及 Skill <strong>创作生成的视频成片 100% 归你本人所有</strong>，可自由发布到任意平台或用于商业变现，无需任何分成或授权费。
          </div>
        </div>

        <div className="info-box" style={{ borderColor: "var(--accent-border)" }}>
          <strong style={{ fontSize: 13, color: "var(--accent)" }}>明确禁止做什么（反换皮与防二次封装）</strong>
          <div style={{ fontSize: 12.5, color: "var(--text-2)", lineHeight: 1.65 }}>
            未经「{BRAND_CONFIG.ownerZh}」书面授权，严禁：<br />
            • 修改本项目代码或 Skill 后重新分发、镜像或对外提供衍生版本；<br />
            • 将本工作台、提示词方法论或 <code className="mono">skills/</code> 二次封装、换皮改名包装为他人产品 / Skill / 插件 / SaaS；<br />
            • 将本项目或基于本项目改编的 Skill 上架任何第三方 Skill 市场、商店或付费课程附件；<br />
            • 移除工作台内的「{BRAND_CONFIG.ownerZh}」Logo 与版权声明，或抽离 <code className="mono">projects/demo-china/</code> 演示素材转售。
          </div>
        </div>

        <div style={{ fontSize: 11.5, color: "var(--text-3)", lineHeight: 1.6 }}>
          第三方声明：内置 <span className="mono">Newsreader</span> 字体遵循 SIL OFL 1.1；底层视频渲染依赖 Remotion（个人及 ≤3 人团队免费，超过 3 人商业公司渲染请遵循 Remotion License）；中国演示包配乐为 100% 原创合成鼓点。完整条款见仓库根目录 <span className="mono">LICENSE</span>。
        </div>
      </div>
    </div>
  );
};

interface NewProjectModalProps {
  onClose: () => void;
  onCreate: (payload: { id: string; title: string; theme: string; presetId: PresetKey; styleId: VisualStyleId }) => Promise<void>;
}

export const NewProjectModal: React.FC<NewProjectModalProps> = ({ onClose, onCreate }) => {
  const [slug, setSlug] = useState("kyoto-film");
  const [title, setTitle] = useState("京都 · 文旅短片");
  const [theme, setTheme] = useState("Kyoto");
  const [styleId, setStyleId] = useState<VisualStyleId>("arc");
  const [presetId, setPresetId] = useState<PresetKey>("36");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await onCreate({ id: slug.trim(), title: title.trim(), theme: theme.trim(), presetId, styleId });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-label="新建文旅短片项目"
        style={{ maxWidth: 480 }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <div className="flex-row" style={{ justifyContent: "space-between" }}>
          <strong>新建文旅短片项目</strong>
          <button type="button" className="btn btn-ghost btn-icon" aria-label="关闭弹窗" onClick={onClose}>
            <X size={15} />
          </button>
        </div>

        <div className="field">
          <label>项目目录名（英文 / 数字 / 连字符，将创建于 projects/ 下）</label>
          <input className="input mono" value={slug} onChange={(e) => setSlug(e.target.value)} required />
        </div>
        <div className="field">
          <label>项目显示名称</label>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </div>
        <div className="field">
          <label>终幕落版标题（如 Hangzhou / Kyoto / China）</label>
          <input className="input" value={theme} onChange={(e) => setTheme(e.target.value)} required />
        </div>
        <div className="field">
          <label htmlFor="project-style">视觉风格</label>
          <select id="project-style" className="select" value={styleId} onChange={(e) => {
            const selected = e.target.value as VisualStyleId;
            setStyleId(selected);
          }}>
            {VISUAL_STYLE_IDS.map((id) => <option key={id} value={id}>{VISUAL_STYLES[id].label}</option>)}
          </select>
          <div className="panel-sub">{VISUAL_STYLES[styleId].description}</div>
          <div className="panel-sub">制作技能 <code className="mono">${VISUAL_STYLES[styleId].skillName}</code></div>
        </div>
        <div className="field">
          <label htmlFor="project-template">节奏模板</label>
          <select id="project-template" className="select" value={presetId} onChange={(e) => setPresetId(e.target.value as PresetKey)}>
            {PRESET_KEYS.map((k) => (
              <option key={k} value={k}>
                {TIMELINE_PRESETS[k].label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex-row" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="btn" onClick={onClose}>取消</button>
          <button type="submit" className="btn btn-accent" disabled={busy}>
            {busy ? "创建中..." : "创建独立项目目录"}
          </button>
        </div>
      </form>
    </div>
  );
};
