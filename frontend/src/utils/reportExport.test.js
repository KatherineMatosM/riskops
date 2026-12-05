import { createReportText, downloadReportTxt } from "./reportExport";
import { formatDateTime } from "./formatters";

const generatedAt = new Date("2026-12-05T16:30:45Z");
const risk = {
  id: 12,
  title: "Interrupción de energía",
  description: "Evaluación técnica\nRevisión del año y próximo paso.",
  category_id: 3,
  responsible_user_id: 7,
  created_by: 2,
  status: "MITIGATION_IN_PROGRESS",
  probability: 5,
  impact: 4,
  risk_score: 20,
  risk_level: "CRITICAL",
  created_at: "2026-11-01T15:30:00Z",
  updated_at: "2026-12-04T18:30:00Z",
};
const plan = {
  id: 4,
  risk_id: 12,
  title: "Instalación de respaldo",
  description: "Verificación de batería y señal.",
  responsible_user_id: 9,
  start_date: "2026-12-01",
  due_date: "2026-12-15",
  status: "IN_PROGRESS",
  progress: 0,
  created_at: "2026-11-29T15:30:00Z",
  updated_at: "2026-12-04T18:30:00Z",
};

test("risk TXT preserves Spanish and every report field with readable statuses, levels and dates", () => {
  const text = createReportText("risks", [risk], generatedAt);
  for (const line of [
    "RiskOps — Reporte de riesgos", `Generado (hora local): ${formatDateTime(generatedAt)}`,
    "Total de registros: 1", "ID del riesgo: 12", "Título: Interrupción de energía",
    "Descripción: Evaluación técnica\r\n  Revisión del año y próximo paso.", "ID de categoría: 3",
    "ID del responsable: 7", "ID del creador: 2", "Estado: En mitigación", "Probabilidad: 5",
    "Impacto: 4", "Puntuación: 20", "Nivel de riesgo: Crítico",
    `Fecha de creación: ${formatDateTime(risk.created_at)}`, `Última actualización: ${formatDateTime(risk.updated_at)}`,
  ]) expect(text).toContain(line);
  expect(text).not.toContain("undefined");
  expect(text).not.toMatch(/[^\r]\n/);
});

test("mitigation TXT contains its risk, responsible user, dates and zero progress", () => {
  const text = createReportText("mitigations", [plan], generatedAt);
  for (const line of [
    "RiskOps — Reporte de mitigaciones", "ID del plan: 4", "ID del riesgo: 12",
    "Título: Instalación de respaldo", "Descripción: Verificación de batería y señal.",
    "ID del responsable: 9", "Fecha de inicio: 01/12/2026", "Fecha límite: 15/12/2026",
    "Estado: En progreso", "Progreso: 0%", `Fecha de creación: ${formatDateTime(plan.created_at)}`,
    `Última actualización: ${formatDateTime(plan.updated_at)}`,
  ]) expect(text).toContain(line);
});

test("critical risk TXT identifies the report and missing assessment or assignments", () => {
  const text = createReportText("critical", [{ id: 8, title: "Sin evaluación", status: "IDENTIFIED" }], generatedAt);
  expect(text).toContain("RiskOps — Reporte de riesgos críticos");
  expect(text).toContain("Estado: Identificado");
  expect(text).toContain("ID del responsable: Sin asignar");
  expect(text).toContain("Descripción: Sin descripción");
  expect(text).toContain("Probabilidad: Sin evaluar");
  expect(text).toContain("Impacto: Sin evaluar");
  expect(text).toContain("Puntuación: Sin evaluar");
  expect(text).toContain("Nivel de riesgo: Sin evaluar");
  expect(text).not.toMatch(/undefined|null/);
});

test.each([
  ["risks", "No hay riesgos registrados para este reporte."],
  ["mitigations", "No hay planes de mitigación para este reporte."],
  ["critical", "No hay riesgos críticos para este reporte."],
])("%s empty report is a useful downloadable document", (type, message) => {
  const text = createReportText(type, [], generatedAt);
  expect(text).toContain("Total de registros: 0");
  expect(text).toContain(message);
  expect(text).not.toContain("Registro 1");
});

describe("browser TXT download", () => {
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  let click;

  beforeEach(() => {
    jest.useFakeTimers();
    URL.createObjectURL = jest.fn(() => "blob:riskops-report");
    URL.revokeObjectURL = jest.fn();
    click = jest.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.runOnlyPendingTimers();
    jest.useRealTimers();
    click.mockRestore();
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  test("creates a UTF-8 Blob with BOM and triggers a named file download before releasing the URL", async () => {
    let downloadedName, downloadedUrl, wasConnected;
    click.mockImplementation(function () {
      downloadedName = this.download;
      downloadedUrl = this.href;
      wasConnected = this.isConnected;
    });
    downloadReportTxt("risks", [risk], generatedAt);
    const blob = URL.createObjectURL.mock.calls[0][0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("text/plain;charset=utf-8");
    expect(wasConnected).toBe(true);
    expect(downloadedName).toBe("riskops-reporte-riesgos-2026-12-05T16-30-45Z.txt");
    expect(downloadedUrl).toBe("blob:riskops-report");
    expect(document.querySelector('a[download]')).toBeNull();
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:riskops-report");

    const bytes = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result));
      reader.onerror = reject;
      reader.readAsArrayBuffer(blob);
      jest.runAllTimers();
    });
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    const decoded = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsText(blob, "utf-8");
      jest.runAllTimers();
    });
    expect(decoded).toContain("Título: Interrupción de energía");
    expect(decoded).toContain("Nivel de riesgo: Crítico");
  });

  test.each([
    ["mitigations", "mitigaciones"], ["critical", "riesgos-criticos"],
  ])("%s uses its own descriptive filename", (type, filename) => {
    downloadReportTxt(type, [], generatedAt);
    expect(click.mock.instances[0].download).toBe(`riskops-reporte-${filename}-2026-12-05T16-30-45Z.txt`);
  });

  test("removes the temporary link and releases its URL even if starting the download fails", () => {
    click.mockImplementation(() => { throw new Error("Download blocked"); });
    expect(() => downloadReportTxt("mitigations", [plan], generatedAt)).toThrow("Download blocked");
    expect(document.querySelector('a[download]')).toBeNull();
    jest.advanceTimersByTime(1000);
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1);
  });
});
