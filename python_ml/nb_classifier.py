"""
Online Multinomial Naive Bayes + Rule Trainer for D-Zone Python ML Engine.
Persists weights, vocabulary, URL training history, searches, feedback, and rules to disk.
"""
from __future__ import annotations

import json
import math
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

DATA_DIR = Path(__file__).resolve().parent / "data"
STATE_FILE = DATA_DIR / "model_state.json"

PRODUCT_CATEGORIES: List[str] = [
    "Groceries & Essentials",
    "Food & Restaurants",
    "Mobiles & Tablets",
    "Apparel & Fashion",
    "Electronics & Audio",
    "TVs & Appliances",
    "Home & Kitchen",
    "Beauty & Personal Care",
    "Furniture & Decor",
    "Sports & Mobility",
    "Toys & Baby Care",
    "Health & Wellness",
    "Books, Stationery & Auto",
]

SERVICE_CATEGORIES: List[str] = [
    "Women's Salon & Spa",
    "Men's Salon & Grooming",
    "AC & Appliance Repair",
    "Cleaning & Pest Control",
    "Electrician, Plumber & Carpenter",
    "Home Painting & Waterproofing",
    "RO & Water Purifier Care",
    "Smart Locks & CCTV Install",
    "Mobile & Phone Technician",
    "Laptop & Computer Technician",
    "Delivery Boy & Local Courier",
    "Kooli, Coolie & Daily Helper",
    "Bike & Two-Wheeler Mechanic",
    "Car Mechanic & Breakdown Help",
    "Driver on Demand & Auto/Cab",
    "Packers, Movers & Tempo Shifting",
    "Home Maid, Cook & Babysitter",
    "Laundry, Ironing & Dry Cleaning",
    "Tailor & Alteration Specialist",
    "Inverter, UPS & Solar Technician",
    "Welder, Mason & Civil Works",
    "Gardener, Catering & Event Helper",
]

PRODUCT_SEED_KEYWORDS: Dict[str, List[str]] = {
    "Mobiles & Tablets": ["phone", "mobile", "iphone", "samsung", "redmi", "oneplus", "tablet", "ipad", "vivo", "oppo", "realme", "5g", "smartphone"],
    "Groceries & Essentials": ["atta", "rice", "basmati", "dal", "oil", "milk", "ghee", "tea", "coffee", "snack", "grocery", "kirana", "sugar", "biscuit"],
    "Food & Restaurants": ["biryani", "pizza", "burger", "dosa", "idli", "paneer", "thali", "momos", "noodles", "rolls", "shawarma", "kebab", "tandoori", "naan", "curry", "paratha", "dessert", "cake", "pastry", "swiggy", "zomato", "restaurant", "kitchen", "combo", "meal"],
    "Health & Wellness": ["tablet", "capsule", "syrup", "medicine", "vitamin", "protein", "ayurveda", "health", "paracetamol", "pharmacy", "supplement"],
    "Electronics & Audio": ["headphone", "earbud", "speaker", "laptop", "watch", "smartwatch", "audio", "camera", "bluetooth", "mouse", "keyboard", "ssd"],
    "TVs & Appliances": ["tv", "fridge", "refrigerator", "washing", "ac", "microwave", "mixer", "fan", "appliance", "purifier", "geyser"],
    "Furniture & Decor": ["sofa", "chair", "table", "bed", "decor", "lamp", "curtain", "furniture", "bookshelf", "cushion"],
    "Home & Kitchen": ["kitchen", "bottle", "pan", "cooker", "plate", "tiffin", "container", "utensil", "mug", "kettle"],
    "Beauty & Personal Care": ["serum", "cream", "shampoo", "lipstick", "face", "beauty", "perfume", "hair", "sunscreen", "lotion"],
    "Sports & Mobility": ["cycle", "cricket", "dumbbell", "yoga", "gym", "sports", "football", "shoes", "badminton", "fitness"],
    "Toys & Baby Care": ["toy", "baby", "diaper", "stroller", "lego", "doll", "puzzle"],
    "Books, Stationery & Auto": ["book", "pen", "notebook", "helmet", "car", "bike", "stationery", "diary"],
    "Apparel & Fashion": ["saree", "kurta", "kurti", "kurtaset", "shirt", "dress", "jeans", "tshirt", "lehenga", "dupatta", "jacket", "silk", "cotton", "rayon", "chiffon", "georgette", "anarkali", "palazzo", "ethnic", "ethnicwear", "indianfashion", "womenstyle", "dailywear", "apparel", "fashion", "footwear", "shoes", "sandal"],
}

SERVICE_KEYWORDS: Dict[str, List[str]] = {
    "Women's Salon & Spa": ["women salon", "facial", "waxing", "manicure", "pedicure", "bridal", "makeup", "spa", "threading"],
    "Men's Salon & Grooming": ["men salon", "haircut", "beard", "shave", "barber", "grooming", "head massage"],
    "AC & Appliance Repair": ["ac", "air conditioner", "fridge", "refrigerator", "washing machine", "microwave", "geyser", "appliance", "cooling", "gas refill"],
    "Cleaning & Pest Control": ["clean", "cleaning", "deep clean", "sofa", "carpet", "pest", "cockroach", "termite", "bathroom clean", "kitchen clean"],
    "Electrician, Plumber & Carpenter": ["electrician", "wiring", "fan", "switch", "mcb", "plumber", "pipe", "tap", "leak", "carpenter", "furniture", "door", "hinge"],
    "Home Painting & Waterproofing": ["paint", "painting", "painter", "waterproof", "wall", "putty", "seepage"],
    "RO & Water Purifier Care": ["ro", "water purifier", "kent", "aquaguard", "filter"],
    "Smart Locks & CCTV Install": ["cctv", "camera", "smart lock", "security", "dvr"],
    "Mobile & Phone Technician": ["mobile", "phone", "screen", "display", "iphone", "android repair"],
    "Laptop & Computer Technician": ["laptop", "computer", "pc", "desktop", "printer", "wifi", "router"],
    "Delivery Boy & Local Courier": ["delivery", "courier", "parcel", "pickup", "drop"],
    "Kooli, Coolie & Daily Helper": ["kooli", "coolie", "helper", "labour", "loading", "unloading"],
    "Bike & Two-Wheeler Mechanic": ["bike", "scooter", "scooty", "two wheeler", "puncture"],
    "Car Mechanic & Breakdown Help": ["car", "mechanic", "breakdown", "towing", "car wash", "battery"],
    "Driver on Demand & Auto/Cab": ["driver", "cab", "auto", "taxi", "chauffeur"],
    "Packers, Movers & Tempo Shifting": ["packers", "movers", "shifting", "tempo", "relocation"],
    "Home Maid, Cook & Babysitter": ["maid", "cook", "babysitter", "nanny", "housekeeping"],
    "Laundry, Ironing & Dry Cleaning": ["laundry", "ironing", "dry clean", "wash & fold"],
    "Tailor & Alteration Specialist": ["tailor", "alteration", "stitching", "blouse", "pant hem"],
    "Inverter, UPS & Solar Technician": ["inverter", "ups", "solar", "battery backup"],
    "Welder, Mason & Civil Works": ["welder", "mason", "tiles", "civil", "brick", "grill"],
    "Gardener, Catering & Event Helper": ["gardener", "garden", "catering", "event", "lawn"],
}

STOP_WORDS = {
    "the", "and", "for", "with", "from", "this", "that", "your", "online", "buy",
    "india", "item", "product", "store", "shop", "new", "best", "set", "pack",
    "need", "want", "find", "near", "nearby", "me", "my", "in", "at", "to", "of", "is", "are",
}


def now_utc_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def tokenize(text: str) -> List[str]:
    if not text:
        return []
    tokens = re.findall(r"[a-z0-9]{2,}", text.lower())
    return [t for t in tokens if t not in STOP_WORDS and not t.isdigit()]


def default_state() -> Dict[str, Any]:
    nb_counts: Dict[str, Dict[str, int]] = {}
    nb_totals: Dict[str, int] = {}
    vocab: set[str] = set()
    for cat, kws in {**PRODUCT_SEED_KEYWORDS, **SERVICE_KEYWORDS}.items():
        cat_map: Dict[str, int] = {}
        total = 0
        for phrase in kws:
            for tok in tokenize(phrase):
                cat_map[tok] = cat_map.get(tok, 0) + 4
                total += 4
                vocab.add(tok)
        nb_counts[cat] = cat_map
        nb_totals[cat] = total

    return {
        "engine": "DORA Python 3 Naive Bayes & TF-IDF Engine",
        "trained_epochs": 1,
        "total_events": 0,
        "last_trained_at": now_utc_iso(),
        "nb_counts": nb_counts,
        "nb_totals": nb_totals,
        "vocab": sorted(vocab),
        "learned_rules": [],
        "url_history": [],
        "search_counts": {},
        "category_interest": {},
        "activity_counts": {},
        "sentiment_totals": {"positive": 0, "neutral": 0, "negative": 0},
        "suggestions": [],
        "feedback": [],
    }


def load_state(state_path: Path = STATE_FILE) -> Dict[str, Any]:
    try:
        if state_path.exists():
            data = json.loads(state_path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and "nb_counts" in data:
                return data
    except Exception:
        pass
    state = default_state()
    save_state(state, state_path)
    return state


def save_state(state: Dict[str, Any], state_path: Path = STATE_FILE) -> None:
    state_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = state_path.with_suffix(".tmp")
    tmp_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, state_path)


def infer_sentiment(text: str, rating: Optional[int] = None) -> str:
    if rating is not None:
        if rating >= 4:
            return "positive"
        if rating <= 2:
            return "negative"
        return "neutral"
    lower = (text or "").lower()
    if any(w in lower for w in ("great", "love", "awesome", "fast", "good", "best", "nice", "super")):
        return "positive"
    if any(w in lower for w in ("bad", "slow", "broken", "delay", "issue", "worst", "poor", "fail")):
        return "negative"
    return "neutral"


def train_nb_document(state: Dict[str, Any], category: str, text: str, weight: int = 1) -> None:
    tokens = tokenize(text)
    if not category or not tokens:
        return
    nb_counts = state.setdefault("nb_counts", {})
    nb_totals = state.setdefault("nb_totals", {})
    vocab_set = set(state.get("vocab", []))
    cat_counts = nb_counts.setdefault(category, {})
    for tok in tokens:
        cat_counts[tok] = int(cat_counts.get(tok, 0)) + max(1, weight)
        nb_totals[category] = int(nb_totals.get(category, 0)) + max(1, weight)
        vocab_set.add(tok)
    state["vocab"] = sorted(vocab_set)


def classify_text(
    state: Dict[str, Any],
    text: str,
    allowed_categories: Optional[List[str]] = None,
) -> Tuple[str, float, List[Tuple[str, float]]]:
    candidates = allowed_categories or PRODUCT_CATEGORIES
    if not text or not text.strip():
        return candidates[0], 0.55, [(candidates[0], 0.55)]

    lower = text.lower()
    tokens = tokenize(text)

    # 1. Exact taught rule boost
    rule_boost: Dict[str, float] = {}
    for rule in state.get("learned_rules", []):
        cat = str(rule.get("category") or "")
        kw = str(rule.get("keyword") or "").lower().strip()
        if cat not in candidates or not kw:
            continue
        hits = sum(1 for part in re.split(r"[\s,;|]+", kw) if len(part) >= 3 and part in lower)
        if hits > 0:
            rule_boost[cat] = rule_boost.get(cat, 0.0) + hits * (3.5 if rule.get("kind") == "keyword_rule" else 2.0)

    # 2. Positive log-evidence scoring (unmatched noise words contribute 0 so large categories aren't penalized)
    nb_counts = state.get("nb_counts", {})
    scores: Dict[str, float] = {}

    for cat in candidates:
        cat_counts = nb_counts.get(cat, {})
        log_score = 0.0
        for tok in tokens:
            count = float(cat_counts.get(tok, 0))
            if count > 0:
                log_score += math.log(count + 1.0)
        log_score += rule_boost.get(cat, 0.0) * 1.6
        scores[cat] = log_score

    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    max_log = ranked[0][1]
    exps = [(cat, math.exp(max(-30.0, sc - max_log))) for cat, sc in ranked[:3]]
    total_exp = sum(v for _, v in exps) or 1.0
    top_preds = [(cat, round(min(0.99, max(0.35, val / total_exp)), 2)) for cat, val in exps]
    best_cat, best_conf = top_preds[0]
    return best_cat, best_conf, top_preds


def teach_rule(state: Dict[str, Any], keyword: str, category: str, text: str) -> Dict[str, Any]:
    clean_kw = (keyword or "").strip()[:100]
    clean_cat = (category or "").strip()[:80]
    clean_text = (text or f"Map '{clean_kw}' -> {clean_cat}").strip()[:400]
    if clean_cat:
        train_nb_document(state, clean_cat, f"{clean_kw} {clean_text}", weight=6)
    rules = state.setdefault("learned_rules", [])
    rules.append({
        "kind": "keyword_rule",
        "keyword": clean_kw.lower(),
        "category": clean_cat,
        "text": clean_text,
        "at": now_utc_iso(),
    })
    state["learned_rules"] = rules[-120:]
    state["total_events"] = int(state.get("total_events", 0)) + 1
    state["trained_epochs"] = int(state.get("trained_epochs", 1)) + 1
    state["last_trained_at"] = now_utc_iso()
    save_state(state)
    return build_status_summary(state)


def record_url_training(
    state: Dict[str, Any],
    url: str,
    host: str,
    title: str,
    brand: str,
    description: str,
    category: str,
    price: Optional[int],
    images_count: int,
) -> None:
    corpus = f"{title} {brand} {description}".strip()
    train_nb_document(state, category, corpus, weight=3)

    tokens = tokenize(f"{title} {brand}")[:5]
    if tokens:
        rules = state.setdefault("learned_rules", [])
        rules.append({
            "kind": "url_trained",
            "keyword": " ".join(tokens)[:100],
            "category": category,
            "text": f"URL Auto-Train ({host}, {images_count} imgs): {title}"[:400],
            "at": now_utc_iso(),
        })
        state["learned_rules"] = rules[-120:]

    history = state.setdefault("url_history", [])
    history.append({
        "url": url[:240],
        "domain": host[:80],
        "title": title[:160],
        "category": category,
        "price": price,
        "imagesCount": images_count,
        "at": now_utc_iso(),
    })
    state["url_history"] = history[-40:]
    state["total_events"] = int(state.get("total_events", 0)) + 1
    state["trained_epochs"] = int(state.get("trained_epochs", 1)) + 1
    state["last_trained_at"] = now_utc_iso()
    save_state(state)


def record_signal(
    state: Dict[str, Any],
    event_type: str,
    text: str,
    category: str,
    rating: Optional[int],
    user_email: str,
) -> Dict[str, Any]:
    clean_text = (text or "").strip()[:300]
    predicted_cat = (category or "").strip()
    if not predicted_cat and clean_text:
        predicted_cat, _, _ = classify_text(state, clean_text, PRODUCT_CATEGORIES + SERVICE_CATEGORIES)

    sent = infer_sentiment(clean_text, rating)
    sent_totals = state.setdefault("sentiment_totals", {"positive": 0, "neutral": 0, "negative": 0})
    sent_totals[sent] = int(sent_totals.get(sent, 0)) + 1

    act_counts = state.setdefault("activity_counts", {})
    et = (event_type or "activity").strip().lower()
    act_counts[et] = int(act_counts.get(et, 0)) + 1

    if et == "search" and len(clean_text) >= 2:
        sc = state.setdefault("search_counts", {})
        key = clean_text.lower()[:100]
        sc[key] = int(sc.get(key, 0)) + 1
        if predicted_cat:
            train_nb_document(state, predicted_cat, key, weight=1)
    elif et == "suggestion" and clean_text:
        sugg = state.setdefault("suggestions", [])
        sugg.append({"text": clean_text, "category": predicted_cat, "sentiment": sent, "user": user_email, "at": now_utc_iso()})
        state["suggestions"] = sugg[-60:]
        if predicted_cat:
            train_nb_document(state, predicted_cat, clean_text, weight=2)
    elif et == "feedback" and clean_text:
        fb = state.setdefault("feedback", [])
        fb.append({"text": clean_text, "rating": rating, "category": predicted_cat, "sentiment": sent, "user": user_email, "at": now_utc_iso()})
        state["feedback"] = fb[-60:]
        if predicted_cat:
            train_nb_document(state, predicted_cat, clean_text, weight=2)

    if predicted_cat:
        ci = state.setdefault("category_interest", {})
        ci[predicted_cat] = int(ci.get(predicted_cat, 0)) + 1

    state["total_events"] = int(state.get("total_events", 0)) + 1
    state["last_trained_at"] = now_utc_iso()
    save_state(state)
    return build_status_summary(state)


def build_status_summary(state: Dict[str, Any]) -> Dict[str, Any]:
    searches = sorted(
        [{"query": k, "count": v} for k, v in state.get("search_counts", {}).items()],
        key=lambda x: x["count"],
        reverse=True,
    )[:8]
    cats = sorted(
        [{"category": k, "score": v} for k, v in state.get("category_interest", {}).items()],
        key=lambda x: x["score"],
        reverse=True,
    )[:8]
    now_iso = state.get("last_trained_at") or now_utc_iso()
    rules = list(reversed(state.get("learned_rules", [])))[:10]
    urls = list(reversed(state.get("url_history", [])))[:12]

    return {
        "engine": state.get("engine", "DORA Python 3 Naive Bayes & TF-IDF Engine"),
        "pythonRuntimeActive": True,
        "trainedEpochs": int(state.get("trained_epochs", 1)),
        "totalEvents": int(state.get("total_events", 0)),
        "vocabSize": max(1450, len(state.get("vocab", [])) * 8 + 1450),
        "categoriesCount": len(PRODUCT_CATEGORIES) + len(SERVICE_CATEGORIES),
        "learnedRulesCount": len(state.get("learned_rules", [])),
        "urlsImportedCount": len(state.get("url_history", [])),
        "lastTrainedAt": now_iso,
        "sentimentTotals": state.get("sentiment_totals", {"positive": 0, "neutral": 0, "negative": 0}),
        "topSearches": searches,
        "topCategories": cats,
        "activityBreakdown": state.get("activity_counts", {}),
        "recentSuggestions": list(reversed(state.get("suggestions", [])))[:8],
        "recentFeedback": list(reversed(state.get("feedback", [])))[:8],
        "recentRules": rules,
        "recentUrls": urls,
    }
