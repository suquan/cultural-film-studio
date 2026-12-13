import { AuditError, runCliAudit } from "./audit";

async function main() {
  const args = process.argv.slice(2);
  const pIdx = args.indexOf("--project");
  const slug = pIdx >= 0 ? args[pIdx + 1] : args.find((arg) => !arg.startsWith("-"));
  if (!slug) throw new Error("用法：npm run audit-sheets -- --project <slug> [--partial]");

  const report = await runCliAudit(slug, args.includes("--partial"));
  console.log(`${report.partial ? "局部试镜" : "整片审图"} · ${slug} · ${report.styleLabel} · $${report.skillName} · ${report.slots.length} 镜`);
  for (const sheet of report.sheets) console.log("   - " + sheet);
  console.log("已生成材料，仍需人工审图。");
  for (const item of report.reviewItems) console.log("   - " + item);
}

main().catch((err) => {
  console.error("拼图生成失败：", err instanceof Error ? err.message : String(err));
  if (err instanceof AuditError && err.status === 422 && !process.argv.includes("--partial")) {
    console.error("如需单独检查已有静图，请加 --partial，输出位于 work/partial/。");
  }
  process.exit(1);
});
