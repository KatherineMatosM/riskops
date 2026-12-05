import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { AuthContext } from "../context/AuthContext";
import * as riskService from "../services/riskService";
import * as userService from "../services/userService";
import * as planService from "../services/mitigationPlanService";
import * as actionService from "../services/mitigationActionService";
import Mitigations from "./Mitigations";
import { render, change, submit, deferred } from "../testUtils";

jest.mock("../services/riskService");
jest.mock("../services/userService");
jest.mock("../services/mitigationPlanService");
jest.mock("../services/mitigationActionService");
let plans;
const base = { description: "Revisar controles", responsible_user_id: 7, responsible_name: "José Pérez", start_date: "2030-01-01", created_at: "2026-01-01", progress: 0 };
function screen(role = "ADMIN", query = "") {
  const auth = { user: { id: 1, roles: [role] }, hasRole: (...roles) => roles.includes(role) };
  return <MemoryRouter initialEntries={[`/mitigations${query}`]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><AuthContext.Provider value={auth}><Mitigations /></AuthContext.Provider></MemoryRouter>;
}
function button(scope, text) { return [...scope.querySelectorAll("button")].find((b) => b.textContent.trim() === text); }
async function click(target) { await act(async () => { target.click(); }); }
beforeEach(() => {
  jest.resetAllMocks();
  plans = [
    { ...base, id: 1, title: "Finalizado", risk_id: 1, risk_title: "Respaldos", status: "COMPLETED", progress: 100, due_date: "2020-01-01" },
    { ...base, id: 2, title: "Revisión mensual", risk_id: 2, risk_title: "Facturación", status: "PLANNED", due_date: "2030-02-01" },
    { ...base, id: 3, title: "Atención urgente", risk_id: 1, risk_title: "Respaldos", status: "IN_PROGRESS", due_date: "2030-01-01" },
  ];
  planService.listPlans.mockImplementation(async () => [...plans]);
  riskService.listRisks.mockResolvedValue({ items: [{ id: 1, title: "Respaldos" }, { id: 2, title: "Facturación" }], total_pages: 1 });
  userService.listAssignees.mockResolvedValue([{ id: 7, full_name: "José Pérez" }]);
  actionService.listActionsByPlan.mockResolvedValue([]);
  planService.createPlan.mockImplementation(async (riskId, payload) => {
    const saved = { ...base, ...payload, id: 4, risk_id: Number(riskId), risk_title: "Facturación", status: "PLANNED", created_at: "2030-04-01" };
    plans.push(saved);return saved;
  });
});

test("the module lists all plans on entry, ordered with their risk and responsible name", async () => {
  const { container } = await render(screen());
  expect(planService.listPlans).toHaveBeenCalledTimes(1);
  expect(planService.listPlansByRisk).not.toHaveBeenCalled();
  expect([...container.querySelectorAll("tbody tr")].map((row) => row.querySelector("strong").textContent)).toEqual(["Atención urgente", "Revisión mensual", "Finalizado"]);
  expect(container.textContent).toContain("José Pérez");
  expect(container.textContent).not.toContain("Selecciona un riesgo para comenzar");
  await change(container.querySelector('[aria-label="Riesgo asociado"]'), "2");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  await change(container.querySelector('input[type="search"]'), "jose");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  await change(container.querySelector('[aria-label="Estado del plan"]'), "COMPLETED");
  expect(container.textContent).toContain("No hay planes que coincidan");
});

test("entry from a risk keeps its filter and prefills the creation form", async () => {
  const { container } = await render(screen("ADMIN", "?risk_id=2"));
  expect(container.querySelector('[aria-label="Riesgo asociado"]').value).toBe("2");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  await click(button(container, "Nuevo plan"));
  expect(document.querySelector('[role="dialog"] [name="risk_id"]').value).toBe("2");
});

async function fillCreation(container) {
  await click(button(container, "Nuevo plan"));
  const dialog = document.querySelector('[role="dialog"]');
  await change(dialog.querySelector('[name="risk_id"]'), "2");
  await change(dialog.querySelector('[name="title"]'), "Nuevo plan de continuidad");
  await change(dialog.querySelector("textarea"), "Restablecer el servicio");
  await change(dialog.querySelector('[name="responsible_user_id"]'), "7");
  await change(dialog.querySelector('[name="start_date"]'), "2030-04-01");
  await change(dialog.querySelector('[name="due_date"]'), "2030-04-08");
  return dialog;
}

test("a plan can be created from the general module and the refreshed list includes it", async () => {
  const { container } = await render(screen());
  const dialog = await fillCreation(container);
  await submit(dialog.querySelector("form"));
  expect(planService.createPlan).toHaveBeenCalledWith("2", { title: "Nuevo plan de continuidad", description: "Restablecer el servicio", responsible_user_id: 7, start_date: "2030-04-01", due_date: "2030-04-08" });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(planService.listPlans).toHaveBeenCalledTimes(2);
  expect(container.querySelector("tbody tr strong").textContent).toBe("Nuevo plan de continuidad");
});

test("creation errors preserve the form so the administrator can correct or retry", async () => {
  planService.createPlan.mockRejectedValueOnce({ response: { data: { message: "No se pudo guardar el plan" } } });
  const { container } = await render(screen());
  const dialog = await fillCreation(container);
  await submit(dialog.querySelector("form"));
  expect(dialog.textContent).toContain("No se pudo guardar el plan");
  expect(dialog.querySelector('[name="title"]').value).toBe("Nuevo plan de continuidad");
  await submit(dialog.querySelector("form"));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test("a risk must be chosen before creating and cancellation sends no mutation", async () => {
  const { container } = await render(screen());
  await click(button(container, "Nuevo plan"));
  const dialog = document.querySelector('[role="dialog"]');
  await submit(dialog.querySelector("form"));
  expect(dialog.textContent).toContain("Selecciona un riesgo.");
  expect(planService.createPlan).not.toHaveBeenCalled();
  await click(button(dialog, "Cancelar"));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
});

test("an unknown risk in the URL cannot silently become a creation target", async () => {
  const { container } = await render(screen("ADMIN", "?risk_id=999999"));
  await click(button(container, "Nuevo plan"));
  const dialog = document.querySelector('[role="dialog"]');
  await submit(dialog.querySelector("form"));
  expect(dialog.textContent).toContain("Selecciona un riesgo.");
  expect(planService.createPlan).not.toHaveBeenCalled();
});

test("risk options include later API pages and viewers can consult plans without creation", async () => {
  riskService.listRisks.mockResolvedValueOnce({ items: [{ id: 1, title: "Respaldos" }], total_pages: 2 }).mockResolvedValueOnce({ items: [{ id: 2, title: "Facturación" }], total_pages: 2 });
  const { container } = await render(screen("VIEWER"));
  expect(riskService.listRisks).toHaveBeenCalledWith({ page: 2, page_size: 100 });
  expect([...container.querySelector('[aria-label="Riesgo asociado"]').options].map((o) => o.value)).toContain("2");
  expect(button(container, "Nuevo plan")).toBeUndefined();
  expect(userService.listAssignees).not.toHaveBeenCalled();
});

test("loading failure offers a retry and does not become a false empty list", async () => {
  planService.listPlans.mockRejectedValueOnce(new Error("offline"));
  const { container } = await render(screen());
  expect(container.textContent).toContain("No se pudieron cargar los planes");
  expect(container.textContent).not.toContain("Todavía no hay planes");
  await click(button(container, "Reintentar"));
  expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
});

test("a late action response cannot replace the currently selected plan", async () => {
  const older = deferred(), current = deferred();
  actionService.listActionsByPlan.mockReturnValueOnce(older.promise).mockReturnValueOnce(current.promise);
  const { container } = await render(screen());
  const rows = container.querySelectorAll("tbody tr");
  await click(rows[0]);await click(rows[1]);
  await act(async () => { current.resolve([{ id: 10, title: "Acción vigente", status: "PENDING", due_date: "2030-01-01" }]); });
  await act(async () => { older.resolve([{ id: 11, title: "Acción anterior", status: "PENDING", due_date: "2030-01-01" }]); });
  expect(container.textContent).toContain("Acción vigente");
  expect(container.textContent).not.toContain("Acción anterior");
});
