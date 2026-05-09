from __future__ import annotations

import csv
import json
import os
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List


def _project_root() -> Path:
    # dashboard/backend/app/services/intelligence_service.py -> project root
    return Path(__file__).resolve().parents[4]


class IntelligenceService:
    """Read-only bridge from arkeos-intelligence artifacts to the dashboard."""

    def __init__(self) -> None:
        root = _project_root()
        base = os.getenv("ARKEOS_INTELLIGENCE_DIR")
        self.intelligence_dir = Path(base).resolve() if base else root / "arkeos-intelligence"
        self.outputs_dir = self.intelligence_dir / "outputs"
        self.live_dir = root / "live_klien-ema"
        self.context_dir = root / "PMM" / "context"

    @property
    def snapshot_path(self) -> Path:
        return self.outputs_dir / "live_intelligence_snapshot.json"

    @property
    def events_path(self) -> Path:
        return self.outputs_dir / "intelligence_events.csv"

    @property
    def health_path(self) -> Path:
        return self.outputs_dir / "data_health_snapshot.json"

    def get_snapshot(self) -> Dict[str, Any]:
        payload = self._load_json_or_empty(self.snapshot_path)
        payload["source_path"] = str(self.snapshot_path)
        payload["status"] = "ok" if self.snapshot_path.exists() else "missing"
        payload["freshness"] = self._snapshot_freshness(payload)
        payload["live_portfolio_summary"] = self._load_live_portfolio_summary()
        payload["data_health"] = self.get_health_summary()
        return payload

    def get_events(self, limit: int = 100) -> Dict[str, Any]:
        limit = max(1, min(int(limit or 100), 500))
        rows = self._load_events()
        rows = sorted(rows, key=lambda r: str(r.get("timestamp_utc", "")), reverse=True)
        return {
            "source_path": str(self.events_path),
            "status": "ok" if self.events_path.exists() else "missing",
            "count": len(rows),
            "limit": limit,
            "events": rows[:limit],
        }

    def get_trade_health(self) -> Dict[str, Any]:
        snap = self.get_snapshot()
        narratives = snap.get("trade_narratives")
        if not isinstance(narratives, list):
            narratives = []
        return {
            "source_path": str(self.snapshot_path),
            "status": snap.get("status", "unknown"),
            "count": len(narratives),
            "trades": narratives,
        }

    def get_research_queue(self) -> Dict[str, Any]:
        snap = self.get_snapshot()
        hypotheses = snap.get("hypotheses")
        if not isinstance(hypotheses, list):
            hypotheses = []
        return {
            "source_path": str(self.snapshot_path),
            "status": snap.get("status", "unknown"),
            "count": len(hypotheses),
            "hypotheses": hypotheses,
        }

    def get_symbol(self, symbol: str) -> Dict[str, Any]:
        symbol = symbol.upper().strip()
        snap = self.get_snapshot()
        summaries = snap.get("symbol_summaries")
        if not isinstance(summaries, list):
            summaries = []
        match = next((s for s in summaries if str(s.get("symbol", "")).upper() == symbol), None)
        if match is None:
            return {
                "status": "missing",
                "symbol": symbol,
                "source_path": str(self.snapshot_path),
                "summary": None,
            }
        return {
            "status": snap.get("status", "unknown"),
            "symbol": symbol,
            "source_path": str(self.snapshot_path),
            "summary": match,
        }

    def get_context_lookup(self, symbol: str) -> Dict[str, Any]:
        """Read the machine-readable market stream behind Ask Arkeos.

        This endpoint is intentionally read-only and compact. It does not expose
        the full context tape to the browser; it returns the latest state plus a
        few path summaries so the UI can explain what has been changing.
        """
        symbol = self._normalize_symbol(symbol)
        latest_path = self.context_dir / "live" / f"{symbol}_context_latest.json"
        tape_path = self.context_dir / f"{symbol}_context_tape_5m.csv"
        enhancement_path = self.live_dir / f"enhancement_logs_{symbol}_5m.csv"

        latest_payload = self._load_json_or_empty(latest_path)
        latest_context = latest_payload.get("context")
        if not isinstance(latest_context, dict):
            latest_context = latest_payload if latest_payload else {}

        tape_rows = self._load_csv_tail(tape_path, limit=320)
        enhancement_rows = self._load_csv_tail(enhancement_path, limit=220)
        latest_tape_row = tape_rows[-1] if tape_rows else {}
        latest_enhancement = enhancement_rows[-1] if enhancement_rows else {}

        context_ts = (
            latest_context.get("timestamp")
            or latest_tape_row.get("timestamp")
            or latest_payload.get("generated_at_utc")
        )
        generated = latest_payload.get("generated_at_utc")

        source_statuses = [
            self._source_status("latest context json", latest_path, generated or context_ts),
            self._source_status("context tape 5m", tape_path, latest_tape_row.get("timestamp")),
            self._source_status("enhancement log 5m", enhancement_path, latest_enhancement.get("timestamp") or latest_enhancement.get("datetime")),
        ]
        loaded_sources = sum(1 for s in source_statuses if s["status"] == "ok")

        return {
            "schema_version": "ask_arkeos_context_lookup.v1",
            "status": "ok" if loaded_sources == len(source_statuses) else ("partial" if loaded_sources else "missing"),
            "symbol": symbol,
            "generated_at_utc": datetime.now(timezone.utc).isoformat(),
            "context_timestamp_utc": context_ts,
            "freshness": self._freshness_from_ts(context_ts),
            "sources": source_statuses,
            "latest": self._pick_context_fields(latest_context or latest_tape_row),
            "path": {
                "1h": self._build_path_summary(tape_rows, bars=12),
                "4h": self._build_path_summary(tape_rows, bars=48),
                "24h": self._build_path_summary(tape_rows, bars=288),
            },
            "recent_events": self._summarize_events(latest_payload.get("recent_events"), limit=10),
            "enhancement": self._summarize_enhancement(enhancement_rows),
            "limits": [
                "Context lookup is descriptive and read-only.",
                "It summarizes locally collected context tapes; it does not validate a trade action by itself.",
            ],
        }

    def get_health_summary(self) -> Dict[str, Any]:
        payload = self._load_json_or_empty(self.health_path)
        checks = payload.get("checks")
        if not isinstance(checks, list):
            checks = []

        counts: Dict[str, int] = {}
        for check in checks:
            if not isinstance(check, dict):
                continue
            status = str(check.get("status", "UNKNOWN")).upper()
            counts[status] = counts.get(status, 0) + 1

        if not checks:
            overall = "MISSING"
        elif counts.get("FAIL", 0) > 0 or counts.get("ERROR", 0) > 0:
            overall = "FAIL"
        elif counts.get("WARN", 0) > 0:
            overall = "WARN"
        else:
            overall = "OK"

        return {
            "source_path": str(self.health_path),
            "status": "ok" if self.health_path.exists() else "missing",
            "overall": overall,
            "counts": counts,
            "check_count": len(checks),
            "generated_at_utc": payload.get("generated_at_utc"),
        }

    @staticmethod
    def _normalize_symbol(symbol: str) -> str:
        clean = str(symbol or "").upper().strip()
        if clean and not clean.endswith("USDT"):
            clean = f"{clean}USDT"
        return clean

    def _source_status(self, label: str, path: Path, timestamp: Any = None) -> Dict[str, Any]:
        return {
            "label": label,
            "path": str(path),
            "status": "ok" if path.exists() else "missing",
            "timestamp_utc": timestamp,
            "freshness": self._freshness_from_ts(timestamp),
        }

    def _freshness_from_ts(self, timestamp: Any) -> Dict[str, Any]:
        ts = self._parse_ts(timestamp)
        if ts is None:
            return {"status": "UNKNOWN", "age_minutes": None}
        age_min = round((datetime.now(timezone.utc) - ts).total_seconds() / 60.0, 2)
        if age_min <= 10:
            status = "FRESH"
        elif age_min <= 60:
            status = "LAGGING"
        else:
            status = "STALE"
        return {"status": status, "age_minutes": age_min}

    @staticmethod
    def _load_csv_tail(path: Path, limit: int = 300) -> List[Dict[str, Any]]:
        if not path.exists():
            return []
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            reader = csv.DictReader(f)
            return list(deque(reader, maxlen=max(1, int(limit))))

    def _pick_context_fields(self, row: Dict[str, Any]) -> Dict[str, Any]:
        fields = [
            "timestamp",
            "price_close",
            "return_5m_pct",
            "return_15m_pct",
            "return_1h_pct",
            "context_regime",
            "dashboard_flow_summary",
            "flow_mtf_verdict",
            "flow_trajectory_aligned",
            "flow_accel_interpretation",
            "flow_confirmation_side",
            "large_buy_vol_usd",
            "large_sell_vol_usd",
            "large_cvd_usd",
            "large_trade_count",
            "max_trade_usd",
            "big_print_state",
            "large_buy_marker_tier",
            "large_sell_marker_tier",
            "large_print_marker_bias",
            "recent_24_large_buy_marker_count",
            "recent_24_large_sell_marker_count",
            "recent_24_large_marker_delta",
            "oi_price_state_15m",
            "oi_price_state_1h",
            "oi_delta_15m_pct",
            "oi_delta_1h_pct",
            "oi_context_verdict",
            "liq_zone_mode",
            "liq_path_of_least_resistance",
            "liq_in_play_cluster_count",
            "liq_net_pull_usd",
            "nearest_short_dist_pct",
            "nearest_long_dist_pct",
            "nearest_short_usd_M",
            "nearest_long_usd_M",
            "liq_up_level_1_price",
            "liq_up_level_1_dist_pct",
            "liq_up_level_1_usd_m",
            "liq_down_level_1_price",
            "liq_down_level_1_dist_pct",
            "liq_down_level_1_usd_m",
            "best_bid_price",
            "best_bid_usd_M",
            "best_bid_dist_pct",
            "best_bid_state",
            "best_ask_price",
            "best_ask_usd_M",
            "best_ask_dist_pct",
            "best_ask_state",
            "ob_bid_ask_ratio",
            "ob_pressure_raw",
            "ob_spoof_levels",
            "deep_hmm_regime",
            "deep_vp_context",
            "deep_va_position",
            "deep_ml_poc_position",
            "deep_vah_price",
            "deep_val_price",
            "deep_atom_rv",
            "deep_atom_css",
            "deep_confluence_grade",
            "deep_grade_direction",
        ]
        return {field: row.get(field) for field in fields if field in row and row.get(field) not in (None, "")}

    def _build_path_summary(self, rows: List[Dict[str, Any]], bars: int) -> Dict[str, Any]:
        if not rows:
            return {"status": "missing", "bars_requested": bars, "bars_available": 0}
        latest = rows[-1]
        start = rows[max(0, len(rows) - bars - 1)]
        price_start = self._num(start.get("price_close"))
        price_end = self._num(latest.get("price_close"))
        price_return = None
        if price_start not in (None, 0) and price_end is not None:
            price_return = round(((price_end / price_start) - 1.0) * 100.0, 4)

        return {
            "status": "ok",
            "bars_requested": bars,
            "bars_available": min(bars, max(0, len(rows) - 1)),
            "start_timestamp": start.get("timestamp"),
            "end_timestamp": latest.get("timestamp"),
            "price_return_pct": price_return,
            "flow": self._transition(start, latest, "dashboard_flow_summary"),
            "flow_verdict": self._transition(start, latest, "flow_mtf_verdict"),
            "oi": self._transition(start, latest, "oi_context_verdict"),
            "vp": self._transition(start, latest, "deep_vp_context"),
            "va": self._transition(start, latest, "deep_va_position"),
            "rv": self._num_transition(start, latest, "deep_atom_rv"),
            "css": self._num_transition(start, latest, "deep_atom_css"),
            "large_cvd_usd_sum": self._sum_numeric(rows[-bars:], "large_cvd_usd"),
            "large_buy_usd_sum": self._sum_numeric(rows[-bars:], "large_buy_vol_usd"),
            "large_sell_usd_sum": self._sum_numeric(rows[-bars:], "large_sell_vol_usd"),
            "liq_touch_count": self._count_true(rows[-bars:], ("liq_touch_up", "liq_touch_down")),
        }

    @staticmethod
    def _transition(start: Dict[str, Any], end: Dict[str, Any], field: str) -> Dict[str, Any]:
        return {"from": start.get(field), "to": end.get(field)}

    def _num_transition(self, start: Dict[str, Any], end: Dict[str, Any], field: str) -> Dict[str, Any]:
        return {"from": self._num(start.get(field)), "to": self._num(end.get(field))}

    def _sum_numeric(self, rows: Iterable[Dict[str, Any]], field: str) -> float | None:
        total = 0.0
        seen = False
        for row in rows:
            val = self._num(row.get(field))
            if val is None:
                continue
            total += val
            seen = True
        return round(total, 2) if seen else None

    @staticmethod
    def _count_true(rows: Iterable[Dict[str, Any]], fields: tuple[str, ...]) -> int:
        count = 0
        for row in rows:
            for field in fields:
                if str(row.get(field, "")).strip().lower() == "true":
                    count += 1
        return count

    def _summarize_events(self, events: Any, limit: int = 10) -> List[Dict[str, Any]]:
        if not isinstance(events, list):
            return []
        clean: List[Dict[str, Any]] = []
        for event in events:
            if not isinstance(event, dict):
                continue
            clean.append(
                {
                    "timestamp": event.get("timestamp"),
                    "symbol": event.get("symbol"),
                    "event_type": event.get("event_type"),
                    "event_side": event.get("event_side"),
                    "event_strength": event.get("event_strength"),
                    "event_price": event.get("event_price"),
                    "event_meta_1": event.get("event_meta_1"),
                    "event_meta_2": event.get("event_meta_2"),
                    "event_meta_3": event.get("event_meta_3"),
                }
            )
        clean.sort(key=lambda e: str(e.get("timestamp", "")), reverse=True)
        return clean[:limit]

    def _summarize_enhancement(self, rows: List[Dict[str, Any]]) -> Dict[str, Any]:
        if not rows:
            return {"status": "missing", "rows_loaded": 0, "latest": {}}
        latest = rows[-1]
        fields = [
            "timestamp",
            "datetime",
            "close",
            "signal",
            "hmm_regime",
            "vp_context",
            "va_position",
            "ml_poc_position",
            "atom_rv",
            "atom_css",
            "confluence_grade",
            "grade_direction",
            "trade_signal",
            "pmm_action",
            "pmm_exit_reason",
        ]
        return {
            "status": "ok",
            "rows_loaded": len(rows),
            "latest": {field: latest.get(field) for field in fields if field in latest and latest.get(field) not in (None, "")},
        }

    @staticmethod
    def _load_json_or_empty(path: Path) -> Dict[str, Any]:
        if not path.exists():
            return {}
        try:
            payload = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            raise ValueError(f"Invalid JSON at {path}: {exc}") from exc
        if not isinstance(payload, dict):
            raise ValueError(f"Expected JSON object at {path}")
        return payload

    @staticmethod
    def _parse_ts(value: Any) -> datetime | None:
        if value in (None, ""):
            return None
        text = str(value).strip()
        if not text:
            return None
        try:
            ts = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            try:
                ts = datetime.strptime(text, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc)
            except ValueError:
                return None
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        return ts.astimezone(timezone.utc)

    @staticmethod
    def _num(value: Any) -> float | None:
        if value in (None, ""):
            return None
        try:
            return float(str(value).strip().replace("+", ""))
        except ValueError:
            return None

    def _snapshot_freshness(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        generated = self._parse_ts(payload.get("generated_at_utc"))
        active_ts = self._parse_ts((payload.get("summary") or {}).get("active_snapshot_ts_utc"))
        now = datetime.now(timezone.utc)

        age_min = None if generated is None else round((now - generated).total_seconds() / 60.0, 2)
        active_age_min = None if active_ts is None else round((now - active_ts).total_seconds() / 60.0, 2)
        stale_after = int(os.getenv("ARKEOS_INTELLIGENCE_STALE_AFTER_MIN", "10"))
        status = "MISSING"
        if age_min is not None:
            status = "STALE" if age_min > stale_after else "FRESH"

        return {
            "status": status,
            "age_minutes": age_min,
            "active_state_age_minutes": active_age_min,
            "stale_after_minutes": stale_after,
            "generated_at_utc": payload.get("generated_at_utc"),
        }

    def _load_live_portfolio_summary(self) -> Dict[str, Any]:
        metrics_path = self.live_dir / "metrics_portfolio.csv"
        active_path = self.live_dir / "active_positions.json"
        summary: Dict[str, Any] = {
            "status": "missing",
            "source_path": str(metrics_path),
            "active_positions_source_path": str(active_path),
        }

        if metrics_path.exists():
            rows = self._load_csv(metrics_path)
            if rows:
                row = rows[-1]
                summary.update(
                    {
                        "status": "ok",
                        "timestamp": row.get("AsOf (Budapest)") or row.get("AsOf") or row.get("timestamp"),
                        "closed_trades": self._num(row.get("Trades")),
                        "closed_wins": self._num(row.get("Wins")),
                        "closed_win_rate_pct": self._num(row.get("Win%")),
                        "closed_pnl_usd": self._num(row.get("PnL USD")),
                        "equity": self._num(row.get("Equity")),
                    }
                )

        active = self._load_json_or_empty(active_path)
        positions = active.get("positions") if isinstance(active, dict) else []
        if isinstance(positions, list):
            summary["open_positions"] = len(positions)
            summary["active_saved_at_utc"] = active.get("saved_at_utc")
        return summary

    @staticmethod
    def _load_csv(path: Path) -> List[Dict[str, Any]]:
        if not path.exists():
            return []
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            return list(csv.DictReader(f))

    def _load_events(self) -> List[Dict[str, Any]]:
        if not self.events_path.exists():
            return []

        rows: List[Dict[str, Any]] = []
        with self.events_path.open("r", encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            for row in reader:
                clean: Dict[str, Any] = dict(row)
                for field in ("evidence", "research_tags"):
                    raw = clean.get(field)
                    if not raw:
                        clean[field] = []
                        continue
                    try:
                        parsed = json.loads(raw)
                        clean[field] = parsed if isinstance(parsed, list) else []
                    except json.JSONDecodeError:
                        clean[field] = []
                rows.append(clean)
        return rows
