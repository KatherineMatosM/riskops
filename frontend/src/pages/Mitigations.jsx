import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ClipboardCheck, ListChecks, Plus, RefreshCw, Clock, Layers3 } from "lucide-react";
import * as riskService from "../services/riskService";
import * as userService from "../services/userService";
import * as mitigationActionService from "../services/mitigationActionService";
import * as mitigationPlanService from "../services/mitigationPlanService";
import { useMitigations } from "../hooks/useMitigations";
import { useAuth } from "../hooks/useAuth";
import Card from "../components/common/Card";
import Table from "../components/common/Table";
import Modal from "../components/common/Modal";
import Pagination from "../components/common/Pagination";
import SearchInput from "../components/common/SearchInput";
import StatCard from "../components/dashboard/StatCard";
import MitigationPlanForm from "../components/mitigations/MitigationPlanForm";
import MitigationActionList from "../components/mitigations/MitigationActionList";
import LoadingState from "../components/common/LoadingState";
import ErrorState from "../components/common/ErrorState";
import Alert from "../components/common/Alert";
import PageHeader from "../components/common/PageHeader";
import { MITIGATION_PLAN_STATUSES, ROLES } from "../utils/constants";
import { formatDate, formatStatus } from "../utils/formatters";
import { getErrorMessage } from "../utils/apiErrors";
import { filterAndSortPlans, isPlanOverdue } from "../utils/mitigationPlans";

const PAGE_SIZE = 20;

export default function Mitigations() {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawRiskId = searchParams.get("risk_id") || "";
  const riskId = /^[1-9]\d*$/.test(rawRiskId) ? rawRiskId : "";
  const { hasRole } = useAuth();
  const canManage = hasRole(ROLES.ADMIN, ROLES.RISK_MANAGER, ROLES.ANALYST);
  const { plans, loading, error, refresh } = useMitigations();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("priority");
  const [page, setPage] = useState(1);
  const [risks, setRisks] = useState([]);
  const [risksLoading, setRisksLoading] = useState(true);
  const [risksError, setRisksError] = useState(null);
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState(null);
  const [showCreate, setShowCreate] = useState(false);
  const [formRiskId, setFormRiskId] = useState("");
  const [creating, setCreating] = useState(false);
  const [success, setSuccess] = useState(null);
  const [selectedPlan, setSelectedPlan] = useState(null);
  const [actions, setActions] = useState([]);
  const [actionsLoading, setActionsLoading] = useState(false);
  const [actionsError, setActionsError] = useState(null);
  const riskVersion = useRef(0);
  const userVersion = useRef(0);
  const actionVersion = useRef(0);
  const creatingRef = useRef(false);

  const loadRisks = useCallback(async () => {
    const version = ++riskVersion.current;
    setRisksLoading(true);
    setRisksError(null);
    try {
      const all = [];
      let currentPage = 1;
      let totalPages = 1;
      do {
        const result = await riskService.listRisks({ page: currentPage, page_size: 100 });
        if (version !== riskVersion.current) return;
        all.push(...result.items);
        totalPages = result.total_pages;
        currentPage += 1;
      } while (currentPage <= totalPages);
      setRisks(all.sort((a, b) => a.title.localeCompare(b.title, "es")));
    } catch (err) {
      if (version === riskVersion.current) setRisksError(getErrorMessage(err, "No se pudieron cargar los riesgos."));
    } finally {
      if (version === riskVersion.current) setRisksLoading(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    if (!canManage) return;
    const version = ++userVersion.current;
    setUsersLoading(true);
    setUsersError(null);
    try {
      const result = await userService.listAssignees();
      if (version === userVersion.current) setUsers(result);
    } catch (err) {
      if (version === userVersion.current) setUsersError(getErrorMessage(err, "No se pudieron cargar los responsables."));
    } finally {
      if (version === userVersion.current) setUsersLoading(false);
    }
  }, [canManage]);

  useEffect(() => { loadRisks(); return () => { riskVersion.current += 1; }; }, [loadRisks]);
  useEffect(() => { loadUsers(); return () => { userVersion.current += 1; }; }, [loadUsers]);
  useEffect(() => () => { actionVersion.current += 1; }, []);

  const clearSelection = useCallback(() => {
    actionVersion.current += 1;
    setSelectedPlan(null);
    setActions([]);
    setActionsLoading(false);
    setActionsError(null);
  }, []);
  useEffect(() => { setPage(1); clearSelection(); }, [riskId, search, status, clearSelection]);

  function changeRisk(value) {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set("risk_id", value);
      else next.delete("risk_id");
      return next;
    });
  }

  async function selectPlan(plan) {
    const version = ++actionVersion.current;
    setSelectedPlan(plan);
    setActions([]);
    setActionsLoading(true);
    setActionsError(null);
    try {
      const result = await mitigationActionService.listActionsByPlan(plan.id);
      if (version === actionVersion.current) setActions(result);
    } catch (err) {
      if (version === actionVersion.current) setActionsError(getErrorMessage(err, "No se pudieron cargar las acciones del plan."));
    } finally {
      if (version === actionVersion.current) setActionsLoading(false);
    }
  }

  function openCreate() {
    setFormRiskId(riskId);
    setSuccess(null);
    setShowCreate(true);
  }

  async function createPlan(payload) {
    if (creatingRef.current) return;
    creatingRef.current = true;
    setCreating(true);
    const targetRiskId = formRiskId;
    try {
      const saved = await mitigationPlanService.createPlan(targetRiskId, payload);
      clearSelection();
      setShowCreate(false);
      setSuccess(`El plan «${saved.title}» se creó correctamente.`);
      setSearch("");
      setStatus("");
      setSort("recent");
      setPage(1);
      if (riskId && riskId !== targetRiskId) changeRisk(targetRiskId);
      await refresh();
    } finally {
      creatingRef.current = false;
      setCreating(false);
    }
  }

  const filtered = useMemo(() => filterAndSortPlans(plans, { riskId, status, search, sort }), [plans, riskId, status, search, sort]);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const currentPage = Math.max(1, Math.min(page, totalPages || 1));
  const visiblePlans = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const columns = [
    { key: "title", label: "Plan", render: (plan) => <strong>{plan.title}</strong> },
    { key: "risk_title", label: "Riesgo", render: (plan) => <Link className="link-button" to={`/risks/${plan.risk_id}`} onClick={(event) => event.stopPropagation()}>{plan.risk_title}</Link> },
    { key: "responsible_name", label: "Responsable" },
    { key: "status", label: "Estado", render: (plan) => <span className={`status-badge status-${plan.status.toLowerCase()}`}>{formatStatus(plan.status)}</span> },
    { key: "progress", label: "Progreso", render: (plan) => <div className="progress-cell"><span className="progress-track"><span style={{ width: `${Math.max(0, Math.min(100, plan.progress))}%` }} /></span><span>{plan.progress}%</span></div> },
    { key: "due_date", label: "Fecha límite", render: (plan) => <div className="plan-due-date">{formatDate(plan.due_date)}{isPlanOverdue(plan) && <span className="status-badge status-overdue">Vencido</span>}</div> },
  ];

  return (
    <div className="mitigations-page">
      <PageHeader icon={ClipboardCheck} title="Mitigaciones" description="Consulta y organiza los planes, sus responsables y su avance." actions={<>
        <button type="button" className="secondary-button button-with-icon" disabled={loading} onClick={refresh}><RefreshCw size={17} /> Actualizar</button>
        {canManage && <button type="button" className="primary-button button-with-icon" onClick={openCreate}><Plus size={18} /> Nuevo plan</button>}
      </>} />
      <Alert type="success" message={success} />
      {rawRiskId && !riskId && <Alert type="error" message="El riesgo indicado no es válido. Selecciona uno en el filtro." />}
      <div className="stats-grid">
        <StatCard label="Total de planes" icon={Layers3} value={loading ? "—" : plans.length} loading={loading} />
        <StatCard label="Planes pendientes" icon={ListChecks} value={loading ? "—" : plans.filter((plan) => !["COMPLETED", "CANCELLED"].includes(plan.status)).length} loading={loading} />
        <StatCard label="Planes vencidos" icon={Clock} value={loading ? "—" : plans.filter((plan) => isPlanOverdue(plan)).length} loading={loading} accent="#d97706" />
      </div>
      <div className="filters-bar mitigation-filters" role="search" aria-label="Filtrar planes de mitigación">
        <SearchInput value={search} onChange={setSearch} placeholder="Buscar plan, riesgo o responsable..." />
        <select aria-label="Riesgo asociado" value={riskId} onChange={(event) => changeRisk(event.target.value)}>
          <option value="">Todos los riesgos</option>
          {riskId && !risks.some((risk) => String(risk.id) === riskId) && <option value={riskId}>Riesgo #{riskId}</option>}
          {risks.map((risk) => <option key={risk.id} value={risk.id}>{risk.title}</option>)}
        </select>
        <select aria-label="Estado del plan" value={status} onChange={(event) => setStatus(event.target.value)}>
          <option value="">Todos los estados</option>
          {MITIGATION_PLAN_STATUSES.map((value) => <option key={value} value={value}>{formatStatus(value)}</option>)}
        </select>
        <select aria-label="Ordenar planes" value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}>
          <option value="priority">Pendientes y próximos a vencer</option>
          <option value="recent">Más recientes</option>
          <option value="title">Título (A-Z)</option>
        </select>
      </div>
      {risksError && <div className="mitigation-load-error"><Alert type="error" message={risksError} /><button type="button" className="link-button" onClick={loadRisks}>Reintentar carga de riesgos</button></div>}
      <Card title="Planes de mitigación" description="Selecciona un plan para consultar sus acciones." className="table-card" actions={!loading && !error && <span className="text-muted">{filtered.length} de {plans.length} planes</span>}>
        {loading ? <LoadingState variant="table" columns={6} rows={5} /> : error ? <><ErrorState message="No se pudieron cargar los planes de mitigación." /><button type="button" className="secondary-button" onClick={refresh}>Reintentar</button></> : <>
          <Table columns={columns} data={visiblePlans} onRowClick={selectPlan} caption="Planes de mitigación, riesgos, responsables y vencimientos" emptyMessage={plans.length ? "No hay planes que coincidan con los filtros." : "Todavía no hay planes de mitigación registrados."} />
          <Pagination page={currentPage} totalPages={totalPages} onPageChange={setPage} />
        </>}
      </Card>
      {selectedPlan && <Card title="Acciones del plan" icon={ListChecks} description={selectedPlan.title} actions={<button type="button" className="link-button" onClick={clearSelection}>Cerrar acciones</button>}>
        <p className="text-muted">Riesgo: <Link to={`/risks/${selectedPlan.risk_id}`}>{selectedPlan.risk_title}</Link></p>
        {actionsLoading ? <LoadingState variant="list" rows={3} /> : actionsError ? <><ErrorState message={actionsError} /><button type="button" className="secondary-button" onClick={() => selectPlan(selectedPlan)}>Reintentar acciones</button></> : <MitigationActionList actions={actions} />}
      </Card>}
      <Modal open={canManage && showCreate} title="Nuevo plan de mitigación" icon={ClipboardCheck} description="Selecciona el riesgo, asigna un responsable y define las fechas." onClose={() => { if (!creatingRef.current) setShowCreate(false); }}>
        <Alert type="error" message={risksError || usersError} />
        {risksError && <button type="button" className="link-button" onClick={loadRisks}>Reintentar carga de riesgos</button>}
        {usersError && <button type="button" className="link-button" onClick={loadUsers}>Reintentar carga de responsables</button>}
        {!risksLoading && !risksError && !risks.length ? <p>No hay riesgos registrados. <Link to="/risks/new">Crea un riesgo</Link> para asociar el plan.</p> : <MitigationPlanForm users={users} usersLoading={usersLoading} risks={risks} selectedRiskId={formRiskId} onRiskChange={setFormRiskId} risksLoading={risksLoading} onSubmit={createPlan} />}
        <div className="form-actions"><button type="button" className="secondary-button" disabled={creating} onClick={() => setShowCreate(false)}>Cancelar</button></div>
      </Modal>
    </div>
  );
}
