import { act } from "react";
import Reports from "./Reports";
import * as reportService from "../services/reportService";
import { downloadReportTxt } from "../utils/reportExport";
import { deferred, render } from "../testUtils";

jest.mock("../services/reportService");
jest.mock("../utils/reportExport", () => ({ downloadReportTxt: jest.fn() }));
jest.mock("../components/risks/RiskTable", () => function RiskTable({ risks }) {
  return <div>{risks.map((risk) => <p key={risk.id}>{risk.title}</p>)}</div>;
});
jest.mock("../components/mitigations/MitigationPlanTable", () => function MitigationPlanTable({ plans }) {
  return <div>{plans.map((plan) => <p key={plan.id}>{plan.title}</p>)}</div>;
});

const reportCases = [
  ["risks", "riesgos", "getRisksReport"],
  ["mitigations", "mitigaciones", "getMitigationsReport"],
  ["critical", "riesgos críticos", "getCriticalRisksReport"],
];
const button = (container, label) => container.querySelector(`button[aria-label="${label}"]`);
const click = async (element) => { await act(async () => { element.click(); }); };

beforeEach(() => {
  jest.clearAllMocks();
  downloadReportTxt.mockReset();
  reportService.getRisksReport.mockResolvedValue([]);
  reportService.getMitigationsReport.mockResolvedValue([]);
  reportService.getCriticalRisksReport.mockResolvedValue([]);
});

test.each(reportCases)("%s generates its report and downloads the same snapshot without another request", async (type, label, method) => {
  const records = [{ id: 3, title: "Evaluación del próximo año", description: "Revisión técnica" }];
  reportService[method].mockResolvedValue(records);
  const { container } = await render(<Reports />);
  expect(button(container, `Descargar reporte de ${label} en TXT`)).toBeNull();
  await click(button(container, `Generar reporte de ${label}`));
  expect(container.textContent).toContain(records[0].title);
  expect(container.textContent).toContain("1 registro");
  expect(button(container, `Actualizar reporte de ${label}`)).not.toBeNull();
  await click(button(container, `Descargar reporte de ${label} en TXT`));
  expect(downloadReportTxt).toHaveBeenCalledWith(type, records, expect.any(Date));
  expect(reportService[method]).toHaveBeenCalledTimes(1);
});

test.each(reportCases)("%s empty reports can be downloaded after generation", async (type, label) => {
  const { container } = await render(<Reports />);
  await click(button(container, `Generar reporte de ${label}`));
  expect(container.textContent).toContain("0 registros");
  const download = button(container, `Descargar reporte de ${label} en TXT`);
  expect(download.disabled).toBe(false);
  await click(download);
  expect(downloadReportTxt).toHaveBeenCalledWith(type, [], expect.any(Date));
});

test("generation failure displays an error, hides unavailable download and allows retry", async () => {
  reportService.getRisksReport.mockRejectedValueOnce(new Error("Offline"));
  const { container } = await render(<Reports />);
  await click(button(container, "Generar reporte de riesgos"));
  expect(container.querySelector('[role="alert"]').textContent).toContain("No se pudo generar el reporte");
  expect(button(container, "Descargar reporte de riesgos en TXT")).toBeNull();
  await click(button(container, "Generar reporte de riesgos"));
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(button(container, "Descargar reporte de riesgos en TXT")).not.toBeNull();
});

test("updating disables download, then replaces both contents and exported snapshot", async () => {
  const pending = deferred();
  const oldRecords = [{ id: 1, title: "Versión anterior" }];
  const newRecords = [{ id: 2, title: "Versión actual" }];
  reportService.getRisksReport.mockResolvedValueOnce(oldRecords).mockReturnValueOnce(pending.promise);
  const { container } = await render(<Reports />);
  await click(button(container, "Generar reporte de riesgos"));
  await click(button(container, "Actualizar reporte de riesgos"));
  expect(button(container, "Actualizar reporte de riesgos").disabled).toBe(true);
  expect(button(container, "Descargar reporte de riesgos en TXT").disabled).toBe(true);
  expect(container.textContent).toContain("Generando...");
  await act(async () => { pending.resolve(newRecords); });
  expect(container.textContent).toContain("Versión actual");
  expect(container.textContent).not.toContain("Versión anterior");
  await click(button(container, "Descargar reporte de riesgos en TXT"));
  expect(downloadReportTxt).toHaveBeenCalledWith("risks", newRecords, expect.any(Date));
});

test("a failed refresh keeps the dated successful snapshot available", async () => {
  const records = [{ id: 1, title: "Última versión generada" }];
  reportService.getRisksReport.mockResolvedValueOnce(records).mockRejectedValueOnce(new Error("Offline"));
  const { container } = await render(<Reports />);
  await click(button(container, "Generar reporte de riesgos"));
  await click(button(container, "Descargar reporte de riesgos en TXT"));
  const firstGeneratedAt = downloadReportTxt.mock.calls[0][2];
  await click(button(container, "Actualizar reporte de riesgos"));
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
  expect(container.textContent).toContain("Última generación:");
  expect(container.textContent).toContain(records[0].title);
  await click(button(container, "Descargar reporte de riesgos en TXT"));
  expect(downloadReportTxt).toHaveBeenLastCalledWith("risks", records, firstGeneratedAt);
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
});

test("a malformed API response is reported without exposing a broken download", async () => {
  reportService.getMitigationsReport.mockResolvedValue(null);
  const { container } = await render(<Reports />);
  await click(button(container, "Generar reporte de mitigaciones"));
  expect(container.querySelector('[role="alert"]')).not.toBeNull();
  expect(button(container, "Descargar reporte de mitigaciones en TXT")).toBeNull();
});

test("download errors are shown and downloading can be retried", async () => {
  downloadReportTxt.mockImplementationOnce(() => { throw new Error("Downloads unavailable"); });
  const { container } = await render(<Reports />);
  await click(button(container, "Generar reporte de riesgos críticos"));
  await click(button(container, "Descargar reporte de riesgos críticos en TXT"));
  expect(container.querySelector('[role="alert"]').textContent).toContain("No se pudo descargar el archivo TXT");
  await click(button(container, "Descargar reporte de riesgos críticos en TXT"));
  expect(container.querySelector('[role="alert"]')).toBeNull();
  expect(downloadReportTxt).toHaveBeenCalledTimes(2);
});
