import { formatDate, formatDateTime, formatStatus } from "./formatters";
import { riskLevelLabel } from "./riskLevelHelper";

const REPORTS = {
  risks: { title: "Reporte de riesgos", filename: "riesgos", empty: "No hay riesgos registrados para este reporte." },
  mitigations: { title: "Reporte de mitigaciones", filename: "mitigaciones", empty: "No hay planes de mitigación para este reporte." },
  critical: { title: "Reporte de riesgos críticos", filename: "riesgos-criticos", empty: "No hay riesgos críticos para este reporte." },
};

const valueOr = (value, fallback = "No registrado") => value === null || value === undefined || value === "" ? fallback : String(value);
const field = (label, value) => `${label}: ${String(value).replace(/\r\n?|\n/g, "\n  ")}`;

function riskFields(risk) {
  return [
    ["ID del riesgo", valueOr(risk.id)],
    ["Título", valueOr(risk.title)],
    ["Descripción", valueOr(risk.description, "Sin descripción")],
    ["ID de categoría", valueOr(risk.category_id)],
    ["ID del responsable", valueOr(risk.responsible_user_id, "Sin asignar")],
    ["ID del creador", valueOr(risk.created_by)],
    ["Estado", formatStatus(risk.status)],
    ["Probabilidad", valueOr(risk.probability, "Sin evaluar")],
    ["Impacto", valueOr(risk.impact, "Sin evaluar")],
    ["Puntuación", valueOr(risk.risk_score, "Sin evaluar")],
    ["Nivel de riesgo", riskLevelLabel(risk.risk_level)],
    ["Fecha de creación", formatDateTime(risk.created_at)],
    ["Última actualización", formatDateTime(risk.updated_at)],
  ];
}

function mitigationFields(plan) {
  return [
    ["ID del plan", valueOr(plan.id)],
    ["ID del riesgo", valueOr(plan.risk_id)],
    ["Título", valueOr(plan.title)],
    ["Descripción", valueOr(plan.description, "Sin descripción")],
    ["ID del responsable", valueOr(plan.responsible_user_id, "Sin asignar")],
    ["Fecha de inicio", formatDate(plan.start_date)],
    ["Fecha límite", formatDate(plan.due_date)],
    ["Estado", formatStatus(plan.status)],
    ["Progreso", plan.progress === null || plan.progress === undefined ? "No registrado" : `${plan.progress}%`],
    ["Fecha de creación", formatDateTime(plan.created_at)],
    ["Última actualización", formatDateTime(plan.updated_at)],
  ];
}

export function createReportText(type, records, generatedAt = new Date()) {
  const report = REPORTS[type];
  if (!report || !Array.isArray(records)) throw new Error("El reporte no es válido.");

  const lines = [
    `RiskOps — ${report.title}`,
    `Generado (hora local): ${formatDateTime(generatedAt)}`,
    `Total de registros: ${records.length}`,
    "Las fechas con hora se muestran en la zona horaria local del navegador.",
    "",
  ];

  if (records.length === 0) {
    lines.push(report.empty);
  } else {
    records.forEach((record, index) => {
      const fields = type === "mitigations" ? mitigationFields(record) : riskFields(record);
      lines.push(`Registro ${index + 1}`, ...fields.map(([label, value]) => field(label, value)), "");
    });
  }

  return `${lines.join("\n")}\n`.replace(/\n/g, "\r\n");
}

export function downloadReportTxt(type, records, generatedAt = new Date()) {
  // The UTF-8 BOM also preserves Spanish characters in Windows text editors.
  const blob = new Blob(["\uFEFF", createReportText(type, records, generatedAt)], { type: "text/plain;charset=utf-8" });
  const timestamp = generatedAt.toISOString().replace(/\.\d{3}Z$/, "Z").replaceAll(":", "-");
  const url = URL.createObjectURL(blob);
  let anchor;
  try {
    anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `riskops-reporte-${REPORTS[type].filename}-${timestamp}.txt`;
    anchor.hidden = true;
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor?.remove();
    // Give the browser time to start reading the Blob before releasing it.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
