import { act } from "react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import * as riskService from "../services/riskService";
import * as evaluationService from "../services/evaluationService";
import { useMitigations } from "../hooks/useMitigations";
import RiskDetail from "./RiskDetail";
import { render } from "../testUtils";
jest.mock("../services/riskService");
jest.mock("../services/evaluationService");
jest.mock("../hooks/useMitigations");
beforeEach(() => {
  jest.resetAllMocks();
  riskService.getRisk.mockResolvedValue({ id: 5, title: "Facturación", status: "ASSESSED", probability: 5, impact: 5, risk_score: 25, risk_level: "CRITICAL" });
  riskService.deleteRisk.mockResolvedValue({});
  evaluationService.listEvaluations.mockResolvedValue([]);
  useMitigations.mockReturnValue({ plans: [], loading: false });
});
async function show(role) {
  return render(<MemoryRouter initialEntries={["/risks/5"]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AuthContext.Provider value={{ hasRole: (...roles) => roles.includes(role) }}><Routes><Route path="/risks/:riskId" element={<RiskDetail />} /><Route path="/risks" element={<p>Listado de riesgos</p>} /></Routes></AuthContext.Provider></MemoryRouter>);
}
test("administrator can delete from the detail and returns to the list", async () => {
  const { container } = await show("ADMIN");
  await act(async () => { container.querySelector('button[title="Eliminar riesgo"]').click(); });
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  await act(async () => { [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === "Eliminar riesgo").click(); });
  expect(riskService.deleteRisk).toHaveBeenCalledWith(5);
  expect(container.textContent).toContain("Listado de riesgos");
});
test.each(["ANALYST", "VIEWER"])("%s has no deletion button in detail", async (role) => {
  const { container } = await show(role);
  expect(container.querySelector('button[title="Eliminar riesgo"]')).toBeNull();
});
