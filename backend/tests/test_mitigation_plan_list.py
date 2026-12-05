from datetime import date
import pytest
from app.models.risk import Risk
from app.models.mitigation_plan import MitigationPlan
from app.models.risk_category import RiskCategory
from sqlalchemy import select


def test_global_plans_require_authentication(client):
    assert client.get("/api/v1/mitigation-plans").status_code == 401


def test_global_plans_can_be_empty(client, viewer_headers):
    response = client.get("/api/v1/mitigation-plans", headers=viewer_headers)
    assert response.status_code == 200
    assert response.json()["data"] == []


@pytest.mark.parametrize("role", ["ADMIN", "RISK_MANAGER", "ANALYST", "VIEWER"])
def test_global_list_includes_all_risks_names_and_stable_order(client, db_session, user_factory, headers_for, role):
    owner = user_factory(role, full_name="José Responsable")
    category = db_session.execute(select(RiskCategory)).scalars().first()
    risks = [Risk(title=title, category_id=category.id, created_by=owner.id) for title in ("Facturación", "Respaldos")]
    db_session.add_all(risks)
    db_session.flush()
    plans = []
    for title, risk, status, due in [
        ("Terminado", risks[0], "COMPLETED", date(2020, 1, 1)),
        ("Pendiente posterior", risks[1], "PLANNED", date(2030, 2, 1)),
        ("Pendiente anterior", risks[0], "IN_PROGRESS", date(2030, 1, 1)),
        ("Misma fecha más reciente", risks[1], "PLANNED", date(2030, 1, 1)),
        ("Cancelado", risks[0], "CANCELLED", date(2021, 1, 1)),
    ]:
        plan = MitigationPlan(risk_id=risk.id, title=title, status=status, start_date=date(2019, 1, 1), due_date=due, responsible_user_id=owner.id, progress=100 if status == "COMPLETED" else 0)
        db_session.add(plan);plans.append(plan)
    db_session.commit()
    response = client.get("/api/v1/mitigation-plans", headers=headers_for(owner))
    assert response.status_code == 200
    rows = response.json()["data"]
    assert [row["id"] for row in rows] == [plans[3].id, plans[2].id, plans[1].id, plans[0].id, plans[4].id]
    assert {row["risk_title"] for row in rows} == {"Facturación", "Respaldos"}
    assert all(row["responsible_name"] == "José Responsable" for row in rows)
    assert all({"id", "risk_id", "status", "progress", "due_date", "created_at", "risk_title", "responsible_name"} <= row.keys() for row in rows)
    # The existing scoped route keeps its response contract and its risk boundary.
    scoped = client.get(f"/api/v1/risks/{risks[0].id}/mitigation-plans", headers=headers_for(owner)).json()["data"]
    assert all(row["risk_id"] == risks[0].id for row in scoped)
    assert all("risk_title" not in row for row in scoped)
