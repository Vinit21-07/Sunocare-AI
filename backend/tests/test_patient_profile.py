from datetime import date, timedelta

from fastapi.testclient import TestClient


def _register(client: TestClient, email: str, role: str, full_name: str = "Aarav Kulkarni") -> None:
    res = client.post(
        "/api/auth/register",
        json={
            "full_name": full_name,
            "email": email,
            "password": "Password123",
            "role": role,
            "accepted_terms": True,
        },
    )
    assert res.status_code == 201


def test_languages_requires_auth_and_returns_23_with_3_selectable(client: TestClient) -> None:
    unauth = client.get("/api/languages")
    assert unauth.status_code == 401

    _register(client, "lang.user@example.com", "patient")
    res = client.get("/api/languages")
    assert res.status_code == 200

    items = res.json()
    assert len(items) == 23
    assert all(item["native_name"].strip() != "" for item in items)

    selectable = [item for item in items if item["selectable"]]
    assert len(selectable) == 3
    assert {item["code"] for item in selectable} == {"mr-IN", "hi-IN", "en-IN"}


def test_profile_defaults_save_persists_and_flips_dashboard(client: TestClient) -> None:
    _register(client, "prof.p1@example.com", "patient", "Aarav Kulkarni")

    # Initial profile is incomplete
    initial = client.get("/api/patient/profile")
    assert initial.status_code == 200
    assert initial.json() == {
        "full_name": "Aarav Kulkarni",
        "email": "prof.p1@example.com",
        "preferred_language": None,
        "date_of_birth": None,
        "profile_complete": False,
    }

    dash_before = client.get("/api/patient/dashboard")
    assert dash_before.status_code == 200
    assert dash_before.json()["profile_complete"] is False

    # Save mr-IN and optional DOB
    saved = client.put(
        "/api/patient/profile",
        json={
            "full_name": "Aarav S. Kulkarni",
            "preferred_language": "mr-IN",
            "date_of_birth": "1995-05-15",
        },
    )
    assert saved.status_code == 200
    assert saved.json() == {
        "full_name": "Aarav S. Kulkarni",
        "email": "prof.p1@example.com",
        "preferred_language": "mr-IN",
        "date_of_birth": "1995-05-15",
        "profile_complete": True,
    }

    # Dashboard flips to profile_complete=True
    dash_after = client.get("/api/patient/dashboard")
    assert dash_after.status_code == 200
    assert dash_after.json()["profile_complete"] is True
    assert dash_after.json()["preferred_language"] == "mr-IN"


def test_profile_rejects_planned_unknown_bad_dob_and_bad_name(client: TestClient) -> None:
    _register(client, "val.p@example.com", "patient")

    planned = client.put(
        "/api/patient/profile",
        json={"full_name": "Aarav", "preferred_language": "ta-IN"},
    )
    assert planned.status_code == 422
    assert any(
        "planned" in err["message"].lower() for err in planned.json()["errors"]
    )

    unknown = client.put(
        "/api/patient/profile",
        json={"full_name": "Aarav", "preferred_language": "xx-XX"},
    )
    assert unknown.status_code == 422
    assert any(
        "unknown language" in err["message"].lower() for err in unknown.json()["errors"]
    )

    future_dob = (date.today() + timedelta(days=1)).isoformat()
    future_res = client.put(
        "/api/patient/profile",
        json={"full_name": "Aarav", "preferred_language": "mr-IN", "date_of_birth": future_dob},
    )
    assert future_res.status_code == 422

    too_old_dob = (date.today() - timedelta(days=121 * 365)).isoformat()
    old_res = client.put(
        "/api/patient/profile",
        json={"full_name": "Aarav", "preferred_language": "mr-IN", "date_of_birth": too_old_dob},
    )
    assert old_res.status_code == 422

    bad_name = client.put(
        "/api/patient/profile",
        json={"full_name": "A", "preferred_language": "mr-IN"},
    )
    assert bad_name.status_code == 422


def test_profile_role_guard_and_patient_isolation(client: TestClient) -> None:
    _register(client, "doc.only@example.com", "doctor", "Dr. Priya")
    assert client.get("/api/patient/profile").status_code == 403
    assert (
        client.put(
            "/api/patient/profile",
            json={"full_name": "Dr. Priya", "preferred_language": "en-IN"},
        ).status_code
        == 403
    )

    client.post("/api/auth/logout")
    _register(client, "iso.p1@example.com", "patient", "Patient One")
    client.put(
        "/api/patient/profile",
        json={"full_name": "Patient One", "preferred_language": "hi-IN"},
    )
    client.post("/api/auth/logout")

    _register(client, "iso.p2@example.com", "patient", "Patient Two")
    p2_prof = client.get("/api/patient/profile")
    assert p2_prof.status_code == 200
    assert p2_prof.json()["preferred_language"] is None
    assert p2_prof.json()["profile_complete"] is False
