from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Any, Dict

import yaml


@lru_cache(maxsize=1)
def load_config() -> Dict[str, Any]:
    """
    Load dashboard/config/paths.yaml (relative to dashboard/ root).
    """
    current_file = Path(__file__).resolve()
    reports_root = current_file.parents[3]
    config_path = reports_root / "config" / "paths.yaml"
    if not config_path.exists():
        raise FileNotFoundError(f"Missing config file: {config_path}")
    with config_path.open("r", encoding="utf-8") as f:
        return yaml.safe_load(f)
