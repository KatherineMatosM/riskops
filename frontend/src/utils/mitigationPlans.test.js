import { filterAndSortPlans, isPlanOverdue, localDateKey } from "./mitigationPlans";

const plans = [
  { id: 1, title: "Finalizado", status: "COMPLETED", due_date: "2020-01-01", created_at: "2026-01-01", risk_id: 1, progress: 100 },
  { id: 2, title: "Revisión", status: "PLANNED", due_date: "2026-02-01", created_at: "2026-01-02", risk_id: 2, responsible_name: "José Pérez", risk_title: "Facturación", progress: 0 },
  { id: 3, title: "Urgente", status: "IN_PROGRESS", due_date: "2026-01-01", created_at: "2026-01-03", risk_id: 1, progress: 20 },
  { id: 4, title: "Cancelado", status: "CANCELLED", due_date: "2019-01-01", created_at: "2026-01-04", risk_id: 1, progress: 0 },
];

test("pending plans precede finished plans, ordered by due date without mutating the source", () => {
  expect(filterAndSortPlans(plans).map((p) => p.id)).toEqual([3, 2, 4, 1]);
  expect(plans.map((p) => p.id)).toEqual([1, 2, 3, 4]);
  expect(filterAndSortPlans([plans[1], { ...plans[1], id: 5 }]).map((p) => p.id)).toEqual([5, 2]);
});

test("risk, state, and accent-insensitive search combine across names and risk titles", () => {
  expect(filterAndSortPlans(plans, { riskId: "2", status: "PLANNED", search: "jose perez" }).map((p) => p.id)).toEqual([2]);
  expect(filterAndSortPlans(plans, { search: "facturacion" }).map((p) => p.id)).toEqual([2]);
  expect(filterAndSortPlans(plans, { riskId: "1", search: "revision" })).toEqual([]);
});

test("users can choose recent plans or alphabetical order", () => {
  expect(filterAndSortPlans(plans, { sort: "recent" }).map((p) => p.id)).toEqual([4, 3, 2, 1]);
  expect(filterAndSortPlans(plans, { sort: "title" }).map((p) => p.title)).toEqual(["Cancelado", "Finalizado", "Revisión", "Urgente"]);
});

test("overdue indicators respect local calendar dates and exclude completed and cancelled work", () => {
  expect(isPlanOverdue(plans[2], "2026-01-02")).toBe(true);
  expect(isPlanOverdue(plans[2], "2026-01-01")).toBe(false);
  expect(isPlanOverdue(plans[0], "2026-01-02")).toBe(false);
  expect(isPlanOverdue(plans[3], "2026-01-02")).toBe(false);
  expect(localDateKey(new Date(2026, 0, 2, 23, 59))).toBe("2026-01-02");
});
