from pathlib import Path

from fastapi.testclient import TestClient

from app import main


def test_spa_routes_fall_back_to_index_and_api_paths_stay_404(
    client: TestClient,
    monkeypatch,
    tmp_path: Path,
) -> None:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<!doctype html><title>SunoCare</title>", encoding="utf-8")
    (tmp_path / "assets" / "app.js").write_text("console.log('app')", encoding="utf-8")
    monkeypatch.setattr(main, "FRONTEND_DIST", tmp_path)

    page = client.get("/start")
    assert page.status_code == 200
    assert "SunoCare" in page.text

    asset = client.get("/assets/app.js")
    assert asset.status_code == 200
    assert "console.log" in asset.text

    missing_api = client.get("/api/unknown")
    assert missing_api.status_code == 404
    assert "<!doctype html>" not in missing_api.text


def test_frontend_path_traversal_does_not_escape_dist(
    client: TestClient,
    monkeypatch,
    tmp_path: Path,
) -> None:
    (tmp_path / "index.html").write_text("<!doctype html><title>SunoCare</title>", encoding="utf-8")
    monkeypatch.setattr(main, "FRONTEND_DIST", tmp_path)

    escaped = client.get("/%2e%2e/%2e%2e/etc/passwd")
    assert escaped.status_code == 404


def test_frontend_dist_resolves_source_and_container_layouts(tmp_path: Path) -> None:
    container_root = tmp_path / "container" / "app"
    (container_root / "app").mkdir(parents=True)
    (container_root / "frontend").mkdir()
    container_main = container_root / "app" / "main.py"
    container_main.touch()
    assert main._frontend_dist_path(container_main) == container_root / "frontend"

    repository_root = tmp_path / "repository"
    (repository_root / "backend" / "app").mkdir(parents=True)
    (repository_root / "frontend").mkdir()
    source_main = repository_root / "backend" / "app" / "main.py"
    source_main.touch()
    assert main._frontend_dist_path(source_main) == repository_root / "frontend"