"""
CLI JSON Entrypoint for D-Zone Standalone Python ML Engine (`python_ml`).
Called by Spring Boot (`PythonMlBridge`) via stdin/stdout JSON or directly on the command line.
"""
from __future__ import annotations

import json
import sys
from typing import Any, Dict

from intake_agent import ask_python_assistant, run_intake_agent
from nb_classifier import build_status_summary, load_state, record_signal, teach_rule
from url_extractor import extract_url_with_images


def dispatch(req: Dict[str, Any]) -> Dict[str, Any]:
    action = str(req.get("action") or "status").strip().lower()
    state = load_state()

    if action == "health":
        return {"ok": True, "engine": state.get("engine"), "pythonRuntimeActive": True}

    if action == "status":
        return build_status_summary(state)

    if action == "extract_url":
        url = str(req.get("url") or "")
        target_type = str(req.get("targetType") or "product")
        include_images = req.get("includeImages", True) is not False
        return extract_url_with_images(state, url, target_type, include_images=include_images)

    if action == "intake_agent":
        return run_intake_agent(state, req)

    if action == "teach":
        updated = teach_rule(
            state,
            keyword=str(req.get("keyword") or ""),
            category=str(req.get("category") or ""),
            text=str(req.get("text") or ""),
        )
        return {"ok": True, "status": updated, "metrics": updated}

    if action == "signal":
        rating_raw = req.get("rating")
        rating = int(rating_raw) if isinstance(rating_raw, (int, float)) else None
        updated = record_signal(
            state,
            event_type=str(req.get("eventType") or "activity"),
            text=str(req.get("text") or ""),
            category=str(req.get("category") or ""),
            rating=rating,
            user_email=str(req.get("userEmail") or ""),
        )
        return {"ok": True, "status": updated, "metrics": updated}

    if action == "ask":
        return ask_python_assistant(state, str(req.get("prompt") or ""))

    return {"error": f"Unknown action: {action}"}


def main() -> int:
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    try:
        raw_input = sys.stdin.read()
        req = json.loads(raw_input) if raw_input and raw_input.strip() else {"action": "status"}
        res = dispatch(req)
        sys.stdout.write(json.dumps(res, ensure_ascii=True))
        return 0
    except ValueError as ve:
        sys.stdout.write(json.dumps({"error": str(ve), "statusCode": 400}))
        return 0
    except Exception as exc:
        sys.stdout.write(json.dumps({"error": str(exc), "statusCode": 500}))
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
