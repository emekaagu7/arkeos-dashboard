from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict


def _default_snapshot_path() -> Path:
    # backend/app/services/news_service.py -> repo root sibling: arkeos-news/
    root = Path(__file__).resolve().parents[4]
    return root / "arkeos-news" / "output" / "data" / "news_dashboard_snapshot.json"


class NewsService:
    def __init__(self) -> None:
        env_path = os.getenv("ARKEOS_NEWS_DASHBOARD_EXPORT_PATH")
        self.snapshot_path = Path(env_path).resolve() if env_path else _default_snapshot_path()

    def get_summary(self) -> Dict[str, Any]:
        if not self.snapshot_path.exists():
            raise FileNotFoundError(
                f"News snapshot not found at '{self.snapshot_path}'. "
                "Run arkeos-news once to generate output/data/news_dashboard_snapshot.json."
            )
        try:
            payload = json.loads(self.snapshot_path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"News snapshot JSON is invalid: {exc}")
        if not isinstance(payload, dict):
            raise ValueError("News snapshot payload must be a JSON object")
        return payload

    def get_health(self) -> Dict[str, Any]:
        return {
            "snapshot_path": str(self.snapshot_path),
            "exists": self.snapshot_path.exists(),
        }
