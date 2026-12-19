"""
Conversational Multi-Domain Intake Agent, Smart Search, and Ask Runner for D-Zone Python ML.
"""
from __future__ import annotations

import re
from datetime import date
from typing import Any, Dict, List

from nb_classifier import (
    PRODUCT_CATEGORIES,
    SERVICE_CATEGORIES,
    SERVICE_KEYWORDS,
    build_smart_bundle,
    build_status_summary,
    classify_text,
    rank_products_bm25,
    record_signal,
)
from url_extractor import _parse_rich_caption, extract_price_from_text, extract_url_with_images


def _infer_default_variant(category: str, title: str) -> str:
    t = (title or "").lower()
    if category == "Apparel & Fashion":
        return "Free Size" if re.search(r"\b(saree|dupatta|shawl|bag|watch|belt|cap|sunglass|jewellery)\b", t) else "M"
    if category == "Mobiles & Tablets":
        return "128 GB"
    if category == "Groceries & Essentials":
        return "1 kg"
    return "Standard"


def _score_service_categories(lower_text: str) -> List[Dict[str, Any]]:
    scored: List[tuple[str, float]] = []
    for cat, kws in SERVICE_KEYWORDS.items():
        sc = 0.0
        for kw in kws:
            if kw in lower_text:
                sc += 2.5 if " " in kw else 1.5
        if sc > 0:
            scored.append((cat, sc))
    scored.sort(key=lambda x: x[1], reverse=True)
    return [
        {"category": c, "confidence": min(0.95, round(0.55 + s * 0.12, 2))}
        for c, s in scored[:3]
    ]


def _compute_missing(mode: str, draft: Dict[str, Any], context: Dict[str, Any]) -> List[str]:
    missing: List[str] = []
    if mode == "product":
        if len(str(draft.get("title") or "").strip()) < 2:
            missing.append("Product Title")
        if len(str(draft.get("brand") or "").strip()) < 2:
            missing.append("Brand")
        if not str(draft.get("category") or "").strip():
            missing.append("Category")
        if len(str(draft.get("subCategory") or "").strip()) < 2:
            missing.append("Sub-Category")
        if float(draft.get("price") or 0) <= 0:
            missing.append("Selling Price")
        if len(str(draft.get("description") or "").strip()) < 10:
            missing.append("Description")
        if int(context.get("photoCount") or 0) < 1:
            missing.append("Product Photo")
    elif mode == "service":
        if not str(draft.get("category") or "").strip():
            missing.append("Service Category")
        if len(str(draft.get("title") or "").strip()) < 3:
            missing.append("Service Title")
        if len(str(draft.get("description") or "").strip()) < 10:
            missing.append("Description")
        if float(draft.get("price") or 0) <= 0:
            missing.append("Price")
    elif mode == "employee":
        if len(str(draft.get("fullName") or "").strip()) < 2:
            missing.append("Full Name")
        if "@" not in str(draft.get("email") or ""):
            missing.append("Work Email")
        if len(str(draft.get("roleTitle") or "").strip()) < 2:
            missing.append("Role Title")
    else:
        if not str(draft.get("type") or "").strip():
            missing.append("Entry Type")
        if not str(draft.get("category") or "").strip():
            missing.append("Category")
        if float(draft.get("amount") or 0) <= 0:
            missing.append("Amount")
    return missing


def run_intake_agent(state: Dict[str, Any], payload: Dict[str, Any]) -> Dict[str, Any]:
    mode = str(payload.get("mode") or "product").strip().lower()
    messages = payload.get("messages") or []
    draft: Dict[str, Any] = dict(payload.get("currentDraft") or {})
    context: Dict[str, Any] = dict(payload.get("context") or {})

    last_user_msg = ""
    for msg in reversed(messages):
        if isinstance(msg, dict) and str(msg.get("role") or "").lower() == "user":
            last_user_msg = str(msg.get("content") or "")
            break

    url_note = ""
    fetched_image = None
    fetched_images: List[Dict[str, str]] = []
    url_match = re.search(r"(https?://[^\s]+)", last_user_msg)
    if url_match and mode in ("product", "service"):
        try:
            extracted = extract_url_with_images(state, url_match.group(1), mode, include_images=True)
            if extracted.get("loginWall"):
                url_note = "That social link appears login-gated. Please share a public link or type the details directly. "
            else:
                for field in ("title", "brand", "category", "subCategory", "description", "color", "fabric"):
                    val = str(extracted.get(field) or "").strip()
                    if val and not draft.get(field):
                        draft[field] = val
                if isinstance(extracted.get("attributes"), dict) and extracted["attributes"]:
                    existing_attrs = dict(draft.get("attributes") or {})
                    for ak, av in extracted["attributes"].items():
                        if av and not existing_attrs.get(ak):
                            existing_attrs[ak] = av
                    draft["attributes"] = existing_attrs
                for num_field in ("price", "mrp"):
                    n = extracted.get(num_field)
                    if isinstance(n, (int, float)) and n > 0 and not draft.get(num_field):
                        draft[num_field] = int(round(n))
                fetched_image = extracted.get("fetchedImage")
                fetched_images = list(extracted.get("fetchedImages") or [])
                if fetched_images:
                    url_note = (
                        f"Fetched details and {len(fetched_images)} image"
                        f"{'' if len(fetched_images) == 1 else 's'} from the link "
                        "(and trained DORA's Python Naive Bayes classifier). "
                    )
                else:
                    url_note = "Fetched details from the link (no downloadable photos exposed — attach photos below). "
        except ValueError as err:
            url_note = f"Note: {err} "

    price_match = re.search(r"(?:₹|rs\.?|inr|only\s*₹?|\bprice\b|\bsalary\b|\bamount\b)\s*(\d{2,7})", re.sub(r"&#x20b9;", "₹", last_user_msg, flags=re.IGNORECASE), re.IGNORECASE)
    if price_match:
        val = int(price_match.group(1))
        if mode == "employee":
            draft["monthlySalary"] = val
        elif mode == "finance":
            draft["amount"] = val
        else:
            draft["price"] = val
            draft.setdefault("mrp", val)

    if mode == "product":
        if last_user_msg and not draft.get("title"):
            parsed_msg = _parse_rich_caption(re.sub(r"https?://[^\s]+", "", last_user_msg).strip())
            cleaned = (parsed_msg.get("title") or "").strip()[:110]
            if cleaned:
                draft["title"] = cleaned
                cat, _, _ = classify_text(state, parsed_msg.get("corpus") or cleaned, PRODUCT_CATEGORIES)
                draft.setdefault("category", cat)
                draft.setdefault("brand", parsed_msg.get("brand_hint") or "D-Zone Select")
                draft.setdefault("subCategory", parsed_msg.get("sub_hint") or cat)
                draft.setdefault("description", parsed_msg.get("description") or f"Quality product listed via DORA Python ML Intake: {cleaned[:180]}")
                p_txt, mrp_txt = extract_price_from_text(last_user_msg)
                if p_txt and not draft.get("price"):
                    draft["price"] = p_txt
                if mrp_txt and not draft.get("mrp"):
                    draft["mrp"] = mrp_txt
                draft.setdefault("price", 999)
                draft.setdefault("mrp", max(int(draft.get("price") or 999), 1499))
                draft.setdefault("color", parsed_msg.get("color") or "Standard")
                draft.setdefault("fabric", parsed_msg.get("fabric") or "Standard")
                if parsed_msg.get("pattern"):
                    draft.setdefault("attributes", {})["pattern"] = parsed_msg["pattern"]
        if not draft.get("sizes") or not draft.get("sizeStock"):
            cat = str(draft.get("category") or "Apparel & Fashion")
            opt = _infer_default_variant(cat, str(draft.get("title") or ""))
            draft.setdefault("sizes", [opt])
            draft.setdefault("sizeStock", {opt: 10})
    elif mode == "service":
        if last_user_msg and not draft.get("title"):
            scored = _score_service_categories(" " + last_user_msg.lower() + " ")
            cat = scored[0]["category"] if scored else "AC & Appliance Repair"
            draft["title"] = last_user_msg[:90]
            draft.setdefault("category", cat)
            draft.setdefault("description", f"Professional doorstep service: {last_user_msg[:180]}")
            draft.setdefault("durationMins", 60)
            draft.setdefault("price", 599)
            draft.setdefault("mrp", 899)
            draft.setdefault("warrantyDays", 30)
            draft.setdefault("stock", 10)
    elif mode == "employee":
        if last_user_msg and not draft.get("fullName"):
            draft["fullName"] = last_user_msg[:60]
            draft.setdefault("roleTitle", "Operations Executive")
            draft.setdefault("department", "Operations")
            draft.setdefault("monthlySalary", 35000)
            draft.setdefault("status", "active")
            draft.setdefault("joinedDate", date.today().isoformat())
    else:
        if last_user_msg and not draft.get("notes"):
            draft["notes"] = last_user_msg[:200]
            draft.setdefault("type", "expense")
            draft.setdefault("category", "Office & Operations")
            draft.setdefault("amount", 1000)
            draft.setdefault("accountName", "Bank")
            draft.setdefault("entryDate", date.today().isoformat())

    sim_ctx = dict(context)
    if fetched_images:
        sim_ctx["photoCount"] = int(sim_ctx.get("photoCount") or 0) + len(fetched_images)

    missing = _compute_missing(mode, draft, sim_ctx)
    ready = len(missing) == 0
    msg = url_note + (
        "All required fields are ready! Click Apply or Publish directly."
        if ready
        else f"Remaining required field(s): {', '.join(missing)}."
    )

    res: Dict[str, Any] = {
        "assistantMessage": msg,
        "quickReplies": [] if ready else ["Set price to 999", "Use standard stock 10", "Update description"],
        "draft": draft,
        "missingFields": missing,
        "readyToApply": ready,
    }
    if fetched_image:
        res["fetchedImage"] = fetched_image
    if fetched_images:
        res["fetchedImages"] = fetched_images
    return res


def ask_python_assistant(
    state: Dict[str, Any],
    prompt: str,
    context: Optional[Dict[str, Any]] = None,
    products: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    q = (prompt or "").strip()
    lower = q.lower()
    ctx = context if isinstance(context, dict) else {}
    live_products = products if isinstance(products, list) else []
    user_email = str(ctx.get("userEmail") or "")

    # 0. Explicit suggestion or feedback capture -> immediately trains Python ML & logs for admin
    mode_hint = str(ctx.get("signalType") or "").lower()
    is_suggestion = mode_hint == "suggestion" or lower.startswith(("suggestion:", "suggest:", "i suggest", "feature request"))
    is_feedback = mode_hint == "feedback" or lower.startswith(("feedback:", "review:", "my feedback"))
    if (is_suggestion or is_feedback) and q:
        clean_note = re.sub(r"^(suggestion|suggest|feedback|review|my feedback|feature request)\s*:\s*", "", q, flags=re.IGNORECASE).strip() or q
        pred_cat, conf, _ = classify_text(state, clean_note, PRODUCT_CATEGORIES + SERVICE_CATEGORIES)
        ev_type = "suggestion" if is_suggestion else "feedback"
        rating_raw = ctx.get("rating")
        rating = int(rating_raw) if isinstance(rating_raw, (int, float)) else None
        metrics = record_signal(state, ev_type, clean_note, pred_cat, rating, user_email)
        return {
            "reply": (
                f"Thank you! DORA's Python ML engine trained on your {ev_type} "
                f"(classified under {pred_cat}) and saved it to our continuous learning store."
            ),
            "intent": f"{ev_type}_trained",
            "classification": {"category": pred_cat, "confidence": conf},
            "metrics": metrics,
        }

    url_match = re.search(r"(https?://[^\s]+)", q)
    if url_match:
        try:
            extracted = extract_url_with_images(state, url_match.group(1), "product", include_images=True)
            imgs = extracted.get("fetchedImages") or []
            reply = (
                f"Extracted \"{extracted.get('title')}\" ({extracted.get('category')}) "
                f"and fetched {len(imgs)} image(s). Retrained Python Naive Bayes classifier."
            )
            return {
                "reply": reply,
                "intent": "url_extract",
                "extractedData": extracted,
                "metrics": build_status_summary(state),
            }
        except Exception as exc:
            return {
                "reply": f"Could not extract URL ({exc}). Please share another public link.",
                "intent": "url_extract_error",
                "metrics": build_status_summary(state),
            }

    budget_match = re.search(
        r"(?:under|below|within|max|upto|up\s*to|less\s*than|budget)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6})",
        lower,
    )
    max_price = float(budget_match.group(1)) if budget_match else None
    veg_only = ("veg" in lower and "non" not in lower and "non-veg" not in lower)

    is_bundle_intent = any(w in lower for w in ("plan ", "combo", "basket", "kit", "build ", "bundle", "suggest a meal", "weekly "))
    if is_bundle_intent and live_products:
        bundle = build_smart_bundle(state, q, live_products, max_budget=max_price, veg_only=veg_only)
        items = bundle["items"]
        if items:
            predicted_cat, conf, _ = classify_text(state, q, PRODUCT_CATEGORIES)
            record_signal(state, "question", q, predicted_cat, None, user_email)
            record_signal(state, "search", q, predicted_cat, None, user_email)
            names = ", ".join(str(it.get("title") or "") for it in items[:3])
            return {
                "reply": (
                    f"I built a {len(items)}-item smart basket ({names}) totaling Rs.{int(bundle['bundleTotal'])} "
                    f"(saving Rs.{int(bundle['bundleSavings'])}) using live database stock."
                ),
                "intent": "smart_bundle",
                "classification": {"category": predicted_cat, "confidence": conf},
                "recommendedProductIds": [str(it.get("productId") or "") for it in items],
                "bundleTotal": bundle["bundleTotal"],
                "bundleSavings": bundle["bundleSavings"],
                "metrics": build_status_summary(state),
            }

    # Check whether query strongly points to a home service first
    svc_scores = _score_service_categories(" " + lower + " ")
    if svc_scores and svc_scores[0]["confidence"] >= 0.72 and any(
        w in lower for w in ("repair", "fix", "service", "plumber", "electrician", "mechanic", "cleaning", "technician", "kooli", "salon", "pain", "leak", "puncture", "bijli", "nal")
    ):
        top_svc = svc_scores[0]["category"]
        record_signal(state, "question", q, top_svc, None, user_email)
        record_signal(state, "search", q, top_svc, None, user_email)
        return {
            "reply": (
                f"Matched local home service: {top_svc} ({int(svc_scores[0]['confidence'] * 100)}% match). "
                "Tap Find Services below to ping verified specialists near you within minutes."
            ),
            "intent": "open_service",
            "targetRole": "service_buyer",
            "serviceCategory": top_svc,
            "classification": svc_scores[0],
            "metrics": build_status_summary(state),
        }

    predicted_cat, conf, _ = classify_text(state, q, PRODUCT_CATEGORIES + SERVICE_CATEGORIES)
    preferred_vert = ""
    target_section = ""
    if predicted_cat == "Groceries & Essentials":
        preferred_vert, target_section = "kirana", "groceries"
    elif predicted_cat == "Food & Restaurants":
        preferred_vert, target_section = "food", "food"
    elif predicted_cat == "Health & Wellness":
        preferred_vert, target_section = "medicines", "pharmacy"
    elif predicted_cat in PRODUCT_CATEGORIES:
        target_section = "marketplace"

    ranked = rank_products_bm25(
        state,
        q,
        live_products,
        preferred_vertical=preferred_vert,
        max_price=max_price,
        veg_only=veg_only,
        limit=4,
    )
    if not ranked and preferred_vert:
        ranked = rank_products_bm25(
            state,
            q,
            live_products,
            preferred_vertical="",
            max_price=max_price,
            veg_only=veg_only,
            limit=4,
        )

    record_signal(state, "question", q, predicted_cat, None, user_email)
    record_signal(state, "search", q, predicted_cat, None, user_email)

    if ranked:
        best_names = ", ".join(str(r.get("title") or "") for r in ranked[:2])
        reply_text = (
            f"Found {len(ranked)} top live stock match(es) in {predicted_cat} "
            f"({int(conf * 100)}% confidence), led by {best_names}."
        )
    else:
        reply_text = (
            f"DORA Python ML classified \"{q}\" as {predicted_cat} ({int(conf * 100)}% confidence). "
            "Open the matching store screen or upload a prescription/list below."
        )

    return {
        "reply": reply_text,
        "intent": "product_recommendation" if ranked else "assistant",
        "targetSection": target_section,
        "classification": {"category": predicted_cat, "confidence": conf},
        "recommendedProductIds": [str(r.get("productId") or "") for r in ranked],
        "metrics": build_status_summary(state),
    }
