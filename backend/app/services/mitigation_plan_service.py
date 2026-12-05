from sqlalchemy.orm import Session
from app.database.unit_of_work import atomic
from app.models.mitigation_plan import MitigationPlan
from app.models.risk_history import RiskHistory
from app.repositories.mitigation_plan_repository import MitigationPlanRepository
from app.repositories.risk_repository import RiskRepository
from app.repositories.risk_history_repository import RiskHistoryRepository
from app.repositories.user_repository import UserRepository
from app.utils.exceptions import NotFoundError, ValidationAppError
from app.schemas.mitigation_plan_schema import MitigationPlanCreateRequest, MitigationPlanUpdateRequest, MitigationPlanOut, MitigationPlanListOut
from app.utils.validation_errors import body_field_error

VALID_STATUSES = ["PLANNED", "IN_PROGRESS", "COMPLETED", "CANCELLED", "OVERDUE"]


class MitigationPlanService:
    def __init__(self, db: Session):
        self.db = db
        self.repo = MitigationPlanRepository(db)
        self.risk_repo = RiskRepository(db)
        self.history_repo = RiskHistoryRepository(db)
        self.user_repo = UserRepository(db)

    def list_by_risk(self, risk_id: int) -> list[MitigationPlanOut]:
        return [MitigationPlanOut.model_validate(p) for p in self.repo.list_by_risk(risk_id)]

    def list_all(self) -> list[MitigationPlanListOut]:
        return [
            MitigationPlanListOut(
                **MitigationPlanOut.model_validate(plan).model_dump(),
                risk_title=risk_title,
                responsible_name=responsible_name,
            )
            for plan, risk_title, responsible_name in self.repo.list_with_context()
        ]

    def get_plan(self, plan_id: int) -> MitigationPlanOut:
        plan = self.repo.get_by_id(plan_id)
        if not plan:
            raise NotFoundError("Plan de mitigacion no encontrado.", "MITIGATION_PLAN_NOT_FOUND")
        return MitigationPlanOut.model_validate(plan)

    @atomic
    def create_plan(self, risk_id: int, data: MitigationPlanCreateRequest, current_user_id: int) -> MitigationPlanOut:
        risk = self.risk_repo.get_by_id(risk_id)
        if not risk:
            raise NotFoundError("Riesgo no encontrado.", "RISK_NOT_FOUND")
        self._validate_responsible(data.responsible_user_id)

        plan = MitigationPlan(
            risk_id=risk_id, title=data.title, description=data.description,
            responsible_user_id=data.responsible_user_id, start_date=data.start_date,
            due_date=data.due_date, status="PLANNED", progress=0,
        )
        plan = self.repo.create(plan)

        if risk.status in ("IDENTIFIED", "ASSESSED"):
            risk.status = "MITIGATION_IN_PROGRESS"
            self.risk_repo.update(risk)

        self.history_repo.create(RiskHistory(
            risk_id=risk_id, user_id=current_user_id, action="MITIGATION_PLAN_CREATED",
            old_value=None, new_value=data.title,
        ))
        return MitigationPlanOut.model_validate(plan)

    @atomic
    def update_plan(self, plan_id: int, data: MitigationPlanUpdateRequest) -> MitigationPlanOut:
        plan = self.repo.get_by_id(plan_id)
        if not plan:
            raise NotFoundError("Plan de mitigacion no encontrado.", "MITIGATION_PLAN_NOT_FOUND")

        if data.status is not None and data.status not in VALID_STATUSES:
            raise ValidationAppError("Estado de plan invalido.", "INVALID_STATUS", errors=[
                body_field_error("status", "Selecciona un estado de plan válido.", "invalid_choice"),
            ])
        if data.responsible_user_id is not None:
            self._validate_responsible(data.responsible_user_id)
        start_date = data.start_date if data.start_date is not None else plan.start_date
        due_date = data.due_date if data.due_date is not None else plan.due_date
        if due_date < start_date:
            field = "due_date" if "due_date" in data.model_fields_set else "start_date"
            message = "La fecha límite debe ser igual o posterior a la fecha de inicio." if field == "due_date" else "La fecha de inicio no puede ser posterior a la fecha límite."
            raise ValidationAppError("Las fechas del plan no son válidas.", "INVALID_DATE_RANGE", errors=[
                body_field_error(field, message, "date_order"),
            ])

        if data.title is not None:
            plan.title = data.title
        if "description" in data.model_fields_set:
            plan.description = data.description
        if data.responsible_user_id is not None:
            plan.responsible_user_id = data.responsible_user_id
        if data.start_date is not None:
            plan.start_date = data.start_date
        if data.due_date is not None:
            plan.due_date = data.due_date
        if data.status is not None:
            plan.status = data.status
        if data.progress is not None:
            plan.progress = data.progress
            if data.progress == 100:
                plan.status = "COMPLETED"

        plan = self.repo.update(plan)
        return MitigationPlanOut.model_validate(plan)

    @atomic
    def delete_plan(self, plan_id: int) -> None:
        plan = self.repo.get_by_id(plan_id)
        if not plan:
            raise NotFoundError("Plan de mitigacion no encontrado.", "MITIGATION_PLAN_NOT_FOUND")
        self.repo.delete(plan)

    def _validate_responsible(self, user_id: int) -> None:
        if not self.user_repo.get_by_id(user_id):
            raise ValidationAppError("El responsable indicado no existe.", "INVALID_RESPONSIBLE", errors=[
                body_field_error("responsible_user_id", "El responsable indicado no existe.", "invalid_reference"),
            ])
