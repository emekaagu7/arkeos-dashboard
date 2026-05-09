from __future__ import annotations

import sys
from pathlib import Path

import uvicorn

CURRENT_FILE = Path(__file__).resolve()
DASHBOARD_ROOT = CURRENT_FILE.parents[1]
BACKEND_ROOT = DASHBOARD_ROOT / "backend"
sys.path.append(str(BACKEND_ROOT))


def main() -> None:
    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=8000,
        reload=True,
        reload_dirs=[str(BACKEND_ROOT)],
    )


if __name__ == "__main__":
    main()