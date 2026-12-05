import { useRef, useState } from "react";
import { Loader2, Trash2 } from "lucide-react";
import Modal from "../common/Modal";
import Alert from "../common/Alert";
import { useAuth } from "../../hooks/useAuth";
import { deleteRisk } from "../../services/riskService";
import { getErrorMessage } from "../../utils/apiErrors";
import { ROLES } from "../../utils/constants";

export default function RiskDeleteDialog({ risk, onClose, onDeleted }) {
  const { hasRole } = useAuth();
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(null);
  const busy = useRef(false);
  const canDelete = hasRole(ROLES.ADMIN, ROLES.RISK_MANAGER);
  if (!risk || !canDelete) return null;

  function close() {
    if (busy.current) return;
    setError(null);
    onClose();
  }

  async function confirm() {
    if (busy.current) return;
    busy.current = true;
    setDeleting(true);
    setError(null);
    try {
      await deleteRisk(risk.id);
      await onDeleted(risk);
    } catch (err) {
      setError(getErrorMessage(err, "No se pudo eliminar el riesgo. Inténtalo de nuevo."));
    } finally {
      busy.current = false;
      setDeleting(false);
    }
  }

  return <Modal open title="Eliminar riesgo" icon={Trash2} onClose={close} footer={<>
    <button type="button" className="secondary-button" disabled={deleting} onClick={close}>Cancelar</button>
    <button type="button" className="secondary-button danger-button button-with-icon" disabled={deleting} onClick={confirm}>
      {deleting ? <Loader2 size={17} className="spin" /> : <Trash2 size={17} />}{deleting ? "Eliminando..." : "Eliminar riesgo"}
    </button>
  </>}>
    <p>Vas a eliminar el riesgo <strong>«{risk.title}»</strong>.</p>
    <p>También se eliminarán sus evaluaciones, planes de mitigación, acciones e historial. Esta acción es permanente.</p>
    <Alert type="error" message={error} />
  </Modal>;
}
