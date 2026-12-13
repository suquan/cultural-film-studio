import React, { useRef, useState } from "react";
import { Copy, FileCheck2 } from "lucide-react";
import { buildAgentBrief, type AgentContext } from "@shared/agentBrief";
import { getVisualStyle } from "@shared/visualStyles";
import { createAudit, projectAssetUrl, type StudioAudit } from "../lib/api";

export interface TaskState {
  studioRoot: string;
  saved: boolean;
  projectMtimeMs: number;
}

type Props = AgentContext & TaskState & { review?: boolean; onToast: (text: string) => void };

export function AgentTasks(props: Props) {
  const { project, saved, review, onToast, projectMtimeMs } = props;
  const style = getVisualStyle(project);
  const produce = buildAgentBrief(props, "produce");
  const revision = review && produce.revisionCount ? buildAgentBrief(props,"revise") : null;
  const canCheck = project.slots.length > 0 && !produce.vacantCount;
  const tasks = [
    ...(revision ? [revision] : []),
    ...(!review || produce.kind !== "sync" ? [produce] : []),
    ...(review && canCheck ? [buildAgentBrief(props,"review")] : []),
  ];
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [result,setResult] = useState<{ report: StudioAudit; version: string }>();
  const preview = useRef<HTMLDetailsElement>(null);
  const version = JSON.stringify([projectMtimeMs,props.fileMtimes]);
  const report = result?.version === version && saved ? result.report : undefined;

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`已复制 ${style.label} 指令，请粘贴到 Codex 或 Claude Code 执行`);
    } catch {
      if (preview.current) preview.current.open = true;
      onToast("浏览器未允许复制，已展开指令，请手动选取。");
    }
  }

  async function check() {
    setError("");
    setBusy(true);
    setResult(undefined);
    try {
      const report = await createAudit(project.meta.id, projectMtimeMs);
      if (report.styleId !== style.id || report.skillName !== style.skillName) {
        throw new Error("项目风格已变化，请刷新后重新检查。");
      }
      setResult({report,version});
    } catch (err) {
      setError(err instanceof Error ? err.message : "无法生成拼图");
    } finally {
      setBusy(false);
    }
  }

  const summary = produce.kind === "create" ? `待策划 ${project.slots.length} 镜`
    : produce.kind === "fill" ? [produce.missingCount && `缺 ${produce.missingCount} 张图`,
        produce.vacantCount && `${produce.vacantCount} 个空槽`].filter(Boolean).join(" · ")
    : `${project.slots.length} 个槽位已排满`;
  return (
    <section className="panel agent-tasks" aria-label="风格与制作指令">
      <div className="flex-row" style={{justifyContent:"space-between", gap:10}}>
        <div>
          <div className="flex-row">
            <strong>{style.label}</strong>
            <code className="badge badge-gold mono">${style.skillName}</code>
            <span className="panel-sub">{summary}</span>
          </div>
          <p className="panel-sub">{saved ? "复制后粘贴到 Codex 或 Claude Code 执行，结果会同步到工作台。" : "等待工程保存完成后再复制或检查。"}</p>
        </div>
        <div className="flex-row">
          {tasks.map((task, i) => (
            <button key={task.kind} disabled={!saved || !props.studioRoot} onClick={() => void copy(task.text)}
              className={`btn btn-xs ${i === 0 && task.kind !== "review" ? "btn-accent" : ""}`}>
              <Copy size={12}/> 复制{task.label}指令{task.kind === "revise" && ` (${task.revisionCount})`}
            </button>
          ))}
          {review && canCheck && (
            <button className="btn btn-xs btn-gold-active" disabled={busy || !saved} onClick={check}
              title="在本机核对时间线与在用文件，生成盲审图和构图参考图，保留审片状态">
              <FileCheck2 size={13}/> {busy ? "生成拼图中…" : "检查并生成拼图"}
            </button>
          )}
        </div>
      </div>
      <details ref={preview}>
        <summary>查看执行指令与审图标准</summary>
        {tasks.map(task => <div key={task.kind}>
          <strong>{task.label}指令</strong><pre>{task.text}</pre>
        </div>)}
      </details>
      {error && <div role="alert" className="panel-sub" style={{color:"var(--gold)"}}>{error}</div>}
      {report && <div className="flex-row" aria-live="polite">
        <span>拼图已生成，视觉效果待人工确认</span>
        {report.sheets.map(file => {
          const page = file.match(/_(\d+)\.jpg$/)?.[1];
          return <a className="btn btn-xs" key={file} href={projectAssetUrl(project.meta.id,file,Date.parse(report.generatedAt))}
            target="_blank" rel="noreferrer">{file.includes("audit_blind_") ? "盲审" : style.guideName} {page}</a>;
        })}
      </div>}
    </section>
  );
}
