"""
CLI JSON Entrypoint for D-Zone Standalone Python ML Engine (`python_ml`).
Called by Spring Boot (`PythonMlBridge`) via stdin/stdout JSON or directly on the command line.
"""
from __future__ import annotations

import json
import sys
from typing import Any, Dict

from intake_agent import ask_python_assistant, run_intake_agent
from nb_classifier import (
    build_status_summary,
    load_state,
    rank_products_bm25,
    record_signal,
    teach_rule,
    train_catalog_batch,
    train_full_ecosystem,
)
from url_extractor import extract_url_with_images
from vision_classifier import (
    analyze_product_image,
    get_vision_status_summary,
    load_vision_state,
    train_vision_batch,
    train_vision_sample,
)


def dispatch(req: Dict[str, Any]) -> Dict[str, Any]:
    action = str(req.get("action") or "status").strip().lower()
    state = load_state()

    if action == "health":
        return {"ok": True, "engine": state.get("engine"), "pythonRuntimeActive": True, "visionRuntimeActive": True}

    if action == "status":
        out = build_status_summary(state)
        out.update(get_vision_status_summary(load_vision_state()))
        return out

    if action == "analyze_image":
        vstate = load_vision_state()
        return analyze_product_image(
            vstate,
            image_data=str(req.get("imageData") or req.get("dataUrl") or ""),
            file_name=str(req.get("fileName") or ""),
            hint_text=str(req.get("hintText") or ""),
            category_hint=str(req.get("categoryHint") or ""),
        )

    if action == "train_image":
        vstate = load_vision_state()
        return train_vision_sample(
            vstate,
            image_data=str(req.get("imageData") or req.get("dataUrl") or ""),
            color_label=str(req.get("color") or ""),
            fabric_label=str(req.get("fabric") or ""),
            cloth_type_label=str(req.get("clothType") or ""),
            sub_category=str(req.get("subCategory") or ""),
            title_hint=str(req.get("title") or ""),
        )

    if action == "train_vision_batch":
        vstate = load_vision_state()
        samples = req.get("visionSamples") if isinstance(req.get("visionSamples"), list) else []
        return train_vision_batch(vstate, samples)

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
        return ask_python_assistant(
            state,
            str(req.get("prompt") or ""),
            context=req.get("context") if isinstance(req.get("context"), dict) else None,
            products=req.get("products") if isinstance(req.get("products"), list) else None,
        )

    if action == "train_catalog":
        products = req.get("products") if isinstance(req.get("products"), list) else []
        services = req.get("services") if isinstance(req.get("services"), list) else []
        metrics = train_catalog_batch(state, products, services)
        return {"ok": True, "metrics": metrics}

    if action == "auto_train_all":
        metrics = train_full_ecosystem(
            state,
            products=req.get("products") if isinstance(req.get("products"), list) else [],
            services=req.get("services") if isinstance(req.get("services"), list) else [],
            reviews=req.get("reviews") if isinstance(req.get("reviews"), list) else [],
            tickets=req.get("tickets") if isinstance(req.get("tickets"), list) else [],
            events=req.get("events") if isinstance(req.get("events"), list) else [],
        )
        vision_samples = req.get("visionSamples") if isinstance(req.get("visionSamples"), list) else []
        if vision_samples:
            vmetrics = train_vision_batch(load_vision_state(), vision_samples)
            metrics.update({
                "visionTrainedBatchCount": vmetrics.get("trainedBatchCount", 0),
                "visionTrainedSamples": vmetrics.get("trainedSamples", 0),
            })
        else:
            metrics.update(get_vision_status_summary(load_vision_state()))
        return {"ok": True, "metrics": metrics}

    if action == "rank_products":
        ranked = rank_products_bm25(
            state,
            str(req.get("query") or ""),
            req.get("products") if isinstance(req.get("products"), list) else [],
            preferred_vertical=str(req.get("vertical") or ""),
            max_price=float(req["maxPrice"]) if isinstance(req.get("maxPrice"), (int, float)) else None,
            veg_only=bool(req.get("vegOnly")),
            limit=int(req.get("limit") or 6),
        )
        return {"ok": True, "rankedProductIds": [str(r.get("productId") or "") for r in ranked]}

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
