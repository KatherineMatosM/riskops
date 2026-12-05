const FINISHED_STATUSES = new Set(["COMPLETED", "CANCELLED"]);
const collator = new Intl.Collator("es", { sensitivity: "base", numeric: true });

function normalize(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
}

export function localDateKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function isPlanOverdue(plan, today = localDateKey()) {
  return !FINISHED_STATUSES.has(plan.status) && Number(plan.progress) < 100 && Boolean(plan.due_date) && plan.due_date < today;
}

export function filterAndSortPlans(plans, { riskId = "", status = "", search = "", sort = "priority" } = {}) {
  const term = normalize(search).trim();
  return plans.filter((plan) => (
    (!riskId || String(plan.risk_id) === String(riskId)) &&
    (!status || plan.status === status) &&
    (!term || normalize([plan.title, plan.description, plan.risk_title, plan.responsible_name].join(" ")).includes(term))
  )).sort((a, b) => {
    let difference = 0;
    if (sort === "recent") {
      difference = String(b.created_at || "").localeCompare(String(a.created_at || ""));
    } else if (sort === "title") {
      difference = collator.compare(a.title, b.title);
    } else {
      difference = Number(FINISHED_STATUSES.has(a.status)) - Number(FINISHED_STATUSES.has(b.status));
      if (!difference) difference = String(a.due_date || "9999-12-31").localeCompare(String(b.due_date || "9999-12-31"));
    }
    return difference || b.id - a.id;
  });
}
