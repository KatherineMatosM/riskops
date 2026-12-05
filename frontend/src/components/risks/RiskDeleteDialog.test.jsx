import { act } from "react";
import { AuthContext } from "../../context/AuthContext";
import * as riskService from "../../services/riskService";
import RiskDeleteDialog from "./RiskDeleteDialog";
import { deferred, render } from "../../testUtils";

jest.mock("../../services/riskService");
const risk = { id: 42, title: "Facturación" };
function screen(role, props) {
  return <AuthContext.Provider value={{ user: { roles: [role] }, hasRole: (...roles) => roles.includes(role) }}><RiskDeleteDialog risk={risk} {...props} /></AuthContext.Provider>;
}
const button = (text) => [...document.querySelectorAll('[role="dialog"] button')].find((b) => b.textContent.trim() === text);
async function click(target) { await act(async () => { target.click(); }); }
beforeEach(() => { jest.resetAllMocks();riskService.deleteRisk.mockResolvedValue({}); });

test.each(["ADMIN", "RISK_MANAGER"])("%s can confirm deletion of the named risk", async (role) => {
  const onDeleted = jest.fn();
  await render(screen(role, { onClose: jest.fn(), onDeleted }));
  expect(document.querySelector('[role="dialog"]').textContent).toContain("Facturación");
  expect(document.querySelector('[role="dialog"]').textContent).toContain("evaluaciones, planes de mitigación, acciones e historial");
  await click(button("Eliminar riesgo"));
  expect(riskService.deleteRisk).toHaveBeenCalledTimes(1);
  expect(riskService.deleteRisk).toHaveBeenCalledWith(42);
  expect(onDeleted).toHaveBeenCalledWith(risk);
});

test.each(["ANALYST", "VIEWER"])("%s receives no deletion control or request", async (role) => {
  await render(screen(role, { onClose: jest.fn(), onDeleted: jest.fn() }));
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(riskService.deleteRisk).not.toHaveBeenCalled();
});

test("cancelling does not delete the risk", async () => {
  const onClose = jest.fn();await render(screen("ADMIN", { onClose, onDeleted: jest.fn() }));
  await click(button("Cancelar"));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(riskService.deleteRisk).not.toHaveBeenCalled();
});

test("failure stays visible and can be retried", async () => {
  const onDeleted = jest.fn();
  riskService.deleteRisk.mockRejectedValueOnce({ response: { data: { message: "No se pudo eliminar este riesgo" } } });
  await render(screen("ADMIN", { onClose: jest.fn(), onDeleted }));
  await click(button("Eliminar riesgo"));
  expect(document.querySelector('[role="dialog"]').textContent).toContain("No se pudo eliminar este riesgo");
  expect(onDeleted).not.toHaveBeenCalled();
  await click(button("Eliminar riesgo"));
  expect(riskService.deleteRisk).toHaveBeenCalledTimes(2);
  expect(onDeleted).toHaveBeenCalledTimes(1);
});

test("a pending deletion cannot be submitted twice or closed with Escape", async () => {
  const pending = deferred(), onClose = jest.fn();riskService.deleteRisk.mockReturnValue(pending.promise);
  await render(screen("ADMIN", { onClose, onDeleted: jest.fn() }));
  await click(button("Eliminar riesgo"));
  expect(button("Cancelar").disabled).toBe(true);
  expect(button("Eliminando...").disabled).toBe(true);
  await act(async () => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
  expect(onClose).not.toHaveBeenCalled();
  expect(riskService.deleteRisk).toHaveBeenCalledTimes(1);
  await act(async () => { pending.resolve({}); });
});
