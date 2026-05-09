from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

from .config import load_config


@dataclass(frozen=True)
class ProjectPaths:
    reports_root: Path
    backend_root: Path
    config_dir: Path
    live_klien_dir: Path
    fundamentals_dir: Path


def get_project_paths() -> ProjectPaths:
    """
    Resolve project paths relative to dashboard/ (parents[3] from this file).
    """
    current_file = Path(__file__).resolve()
    reports_root = current_file.parents[3]
    backend_root = reports_root / "backend"
    config_dir = reports_root / "config"

    cfg = load_config()
    live_klien_dir = (reports_root / Path(cfg["paths"]["live_klien_dir"])).resolve()
    fundamentals_dir = (reports_root.parent / "fundamental indicators").resolve()

    return ProjectPaths(
        reports_root=reports_root,
        backend_root=backend_root,
        config_dir=config_dir,
        live_klien_dir=live_klien_dir,
        fundamentals_dir=fundamentals_dir,
    )