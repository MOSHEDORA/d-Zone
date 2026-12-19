"""
SSRF-Safe Public URL Metadata & Multi-Image Extractor for D-Zone Python ML Engine.
Supports JSON-LD, OpenGraph, Twitter Cards, Instagram public metadata, and <img> galleries,
downloading up to 6 verified product images as base64 and training Naive Bayes weights.
"""
from __future__ import annotations

import base64
import html as html_lib
import ipaddress
import json
import re
import socket
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from typing import Any, Dict, List, Optional, Tuple

from nb_classifier import (
    PRODUCT_CATEGORIES,
    SERVICE_CATEGORIES,
    classify_text,
    record_url_training,
    tokenize,
)
from vision_classifier import analyze_product_image, load_vision_state, train_vision_sample

MAX_FETCH_BYTES = 1_500_000
MAX_IMAGE_BYTES = 1_500_000
MAX_EXTRACTED_IMAGES = 6
MAX_REDIRECTS = 4
FETCH_TIMEOUT_SECS = 8

BROWSER_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
)
SOCIAL_OG_UA = "facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)"
WHATSAPP_UA = "WhatsApp/2.23.20.0"

SOCIAL_OG_DOMAINS = (
    "instagram.com",
    "instagr.am",
    "facebook.com",
    "fb.com",
    "fb.watch",
    "threads.net",
    "pinterest.com",
    "pin.it",
)


def is_forbidden_ip(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return True
    return (
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_multicast
        or ip.is_reserved
        or ip.is_unspecified
    )


def normalize_input_url(raw_url: str) -> str:
    url = (raw_url or "").strip()
    if url and not re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", url):
        if re.match(r"^(?:www\.)?[a-zA-Z0-9-]+\.[a-zA-Z]{2,}(?:/|$)", url):
            url = "https://" + url
    return url


def validate_public_url(raw_url: str) -> str:
    url = normalize_input_url(raw_url)
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only public http:// and https:// URLs are allowed.")
    host = (parsed.hostname or "").strip().lower()
    if not host:
        raise ValueError("URL must contain a valid hostname.")
    if (
        host in ("localhost", "localhost.localdomain", "metadata.google.internal", "169.254.169.254")
        or host.endswith(".local")
        or host.endswith(".internal")
        or host.endswith(".localhost")
    ):
        raise ValueError("Local or internal network addresses are blocked for security.")

    try:
        addr_info = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80))
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve host '{host}': {exc}") from exc

    if not addr_info:
        raise ValueError(f"No IP address resolved for host '{host}'.")

    for entry in addr_info:
        ip_str = entry[4][0]
        if is_forbidden_ip(ip_str):
            raise ValueError("Target URL resolves to a restricted private or loopback IP address.")

    return url


class NoAutoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def _is_social_host(host: str) -> bool:
    h = (host or "").lower().strip(".")
    return any(h == d or h.endswith("." + d) for d in SOCIAL_OG_DOMAINS)


def _fetch_bytes_ssrf_safe(raw_url: str, user_agent: str, accept: str, max_bytes: int) -> Tuple[str, str, bytes]:
    current_url = validate_public_url(raw_url)
    opener = urllib.request.build_opener(NoAutoRedirectHandler())
    for _ in range(MAX_REDIRECTS + 1):
        req = urllib.request.Request(
            current_url,
            headers={
                "User-Agent": user_agent,
                "Accept": accept,
                "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
            },
        )
        try:
            with opener.open(req, timeout=FETCH_TIMEOUT_SECS) as resp:
                ct = resp.headers.get("Content-Type", "")
                raw = resp.read(max_bytes)
                return current_url, ct, raw
        except urllib.error.HTTPError as err:
            if err.code in (301, 302, 303, 307, 308):
                loc = err.headers.get("Location")
                if not loc:
                    raise ValueError(f"Redirect ({err.code}) missing Location header.")
                current_url = validate_public_url(urllib.parse.urljoin(current_url, loc))
                continue
            raise ValueError(f"Remote page returned HTTP {err.code}.") from err
        except urllib.error.URLError as err:
            raise ValueError(f"Unable to reach URL: {err.reason}") from err
    raise ValueError("Too many redirects while fetching URL.")


def safe_fetch_html(raw_url: str) -> Tuple[str, str, str]:
    normalized = validate_public_url(raw_url)
    host = (urllib.parse.urlparse(normalized).hostname or "").lower()
    uas = [SOCIAL_OG_UA, WHATSAPP_UA, BROWSER_UA] if _is_social_host(host) else [BROWSER_UA, SOCIAL_OG_UA]

    last_err: Optional[Exception] = None
    best: Optional[Tuple[str, str, str]] = None
    for idx, ua in enumerate(uas):
        try:
            final_url, ct, raw = _fetch_bytes_ssrf_safe(
                normalized,
                ua,
                "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
                MAX_FETCH_BYTES,
            )
            m = re.search(r"charset=([a-zA-Z0-9_-]+)", ct, re.IGNORECASE)
            body = raw.decode(m.group(1) if m else "utf-8", errors="replace")
            best = (final_url, ct, body)
            low = body.lower()
            has_og = 'property="og:title"' in low or "property='og:title'" in low or "ld+json" in low
            login_wall = "login &#x2022; instagram" in low or "login • instagram" in low
            if has_og and not login_wall:
                return best
            if idx == 0 and not _is_social_host(host) and not login_wall and len(body) > 500:
                return best
        except ValueError:
            raise
        except Exception as exc:
            last_err = exc
    if best is not None:
        return best
    if last_err is not None:
        raise last_err
    raise ValueError("Unable to fetch URL.")


def safe_fetch_image_base64(image_url: str) -> Optional[Dict[str, str]]:
    if not image_url or not image_url.startswith(("http://", "https://")):
        return None
    try:
        _, ct, raw = _fetch_bytes_ssrf_safe(
            image_url,
            BROWSER_UA,
            "image/jpeg,image/png,image/webp,image/*;q=0.8",
            MAX_IMAGE_BYTES + 1,
        )
        if not raw or len(raw) > MAX_IMAGE_BYTES:
            return None
        mime = ct.split(";")[0].strip().lower()
        if mime == "image/jpg":
            mime = "image/jpeg"
        if mime not in ("image/jpeg", "image/png", "image/webp"):
            if raw.startswith(b"\xff\xd8\xff"):
                mime = "image/jpeg"
            elif raw.startswith(b"\x89PNG\r\n\x1a\n"):
                mime = "image/png"
            elif raw[:4] == b"RIFF" and raw[8:12] == b"WEBP":
                mime = "image/webp"
            else:
                return None
        return {
            "mimeType": mime,
            "base64": base64.b64encode(raw).decode("ascii"),
            "sourceUrl": image_url[:600],
        }
    except Exception:
        return None


class ProductMetadataParser(HTMLParser):
    def __init__(self, base_url: str) -> None:
        super().__init__()
        self.base_url = base_url
        self.in_title = False
        self.in_h1 = False
        self.in_jsonld = False
        self.in_skip = False
        self.title_parts: List[str] = []
        self.h1_parts: List[str] = []
        self.jsonld_blocks: List[str] = []
        self._curr_jsonld: List[str] = []
        self.meta: Dict[str, str] = {}
        self.img_candidates: List[str] = []
        self.text_snippets: List[str] = []

    def handle_starttag(self, tag: str, attrs: List[Tuple[str, Optional[str]]]) -> None:
        t = tag.lower()
        amap = {k.lower(): (v or "") for k, v in attrs}
        if t == "title":
            self.in_title = True
        elif t == "h1":
            self.in_h1 = True
        elif t == "script":
            if "ld+json" in amap.get("type", "").lower():
                self.in_jsonld = True
                self._curr_jsonld = []
            else:
                self.in_skip = True
        elif t in ("style", "noscript", "svg"):
            self.in_skip = True
        elif t == "meta":
            key = (amap.get("property") or amap.get("name") or amap.get("itemprop") or "").strip().lower()
            content = amap.get("content", "").strip()
            if key and content and key not in self.meta:
                self.meta[key] = content
        elif t == "img":
            for attr_name in ("src", "data-src", "data-old-hires", "data-lazy-src"):
                val = amap.get(attr_name, "").strip()
                if val:
                    _add_image_candidate(self.img_candidates, val, self.base_url)

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "title":
            self.in_title = False
        elif t == "h1":
            self.in_h1 = False
        elif t == "script":
            if self.in_jsonld:
                self.jsonld_blocks.append("".join(self._curr_jsonld))
                self.in_jsonld = False
                self._curr_jsonld = []
            self.in_skip = False
        elif t in ("style", "noscript", "svg"):
            self.in_skip = False

    def handle_data(self, data: str) -> None:
        if self.in_jsonld:
            self._curr_jsonld.append(data)
            return
        if self.in_skip:
            return
        s = " ".join(data.split())
        if not s:
            return
        if self.in_title:
            self.title_parts.append(s)
        elif self.in_h1 and len(self.h1_parts) < 3:
            self.h1_parts.append(s)
        elif len(self.text_snippets) < 60:
            self.text_snippets.append(s)


def _add_image_candidate(out: List[str], raw_url: str, base_url: str) -> None:
    if not raw_url or len(out) >= MAX_EXTRACTED_IMAGES * 2:
        return
    clean = html_lib.unescape(raw_url.strip())
    if clean.startswith(("data:", "javascript:")):
        return
    resolved = urllib.parse.urljoin(base_url, clean)
    low = resolved.lower()
    if not resolved.startswith(("http://", "https://")):
        return
    if re.search(r"\b(icon|logo|sprite|favicon|avatar|badge|pixel|1x1|spacer|blank|placeholder)\b", low):
        return
    if re.search(r"\.svg(\?|$)", low):
        return
    if resolved not in out:
        out.append(resolved)


def parse_price_number(val: Any) -> Optional[int]:
    if isinstance(val, (int, float)) and val > 0:
        return int(round(val))
    if isinstance(val, str):
        m = re.search(r"([0-9][0-9,]*(?:\.[0-9]{1,2})?)", val)
        if m:
            try:
                num = float(m.group(1).replace(",", ""))
                if 1 <= num <= 1_000_000:
                    return int(round(num))
            except ValueError:
                return None
    return None


def _extract_from_jsonld(blocks: List[str], base_url: str, image_out: List[str]) -> Dict[str, Any]:
    out: Dict[str, Any] = {}
    for raw in blocks:
        try:
            parsed = json.loads(raw.strip())
        except Exception:
            continue
        nodes: List[Dict[str, Any]] = []
        if isinstance(parsed, dict):
            if isinstance(parsed.get("@graph"), list):
                nodes.extend([n for n in parsed["@graph"] if isinstance(n, dict)])
            else:
                nodes.append(parsed)
        elif isinstance(parsed, list):
            nodes.extend([n for n in parsed if isinstance(n, dict)])

        for node in nodes:
            ntype = str(node.get("@type", "")).lower()
            if any(k in ntype for k in ("product", "service", "offer", "book")):
                if not out.get("title") and isinstance(node.get("name"), str):
                    out["title"] = node["name"].strip()
                if not out.get("description") and isinstance(node.get("description"), str):
                    out["description"] = node["description"].strip()
                if not out.get("color") and isinstance(node.get("color"), str):
                    out["color"] = node["color"].strip()
                if not out.get("fabric") and isinstance(node.get("material"), str):
                    out["fabric"] = node["material"].strip()
                brand = node.get("brand")
                if not out.get("brand"):
                    if isinstance(brand, dict) and isinstance(brand.get("name"), str):
                        out["brand"] = brand["name"].strip()
                    elif isinstance(brand, str):
                        out["brand"] = brand.strip()
                img = node.get("image")
                before = len(image_out)
                if isinstance(img, str):
                    _add_image_candidate(image_out, img, base_url)
                elif isinstance(img, list):
                    for item in img:
                        if isinstance(item, str):
                            _add_image_candidate(image_out, item, base_url)
                        elif isinstance(item, dict) and isinstance(item.get("url"), str):
                            _add_image_candidate(image_out, item["url"], base_url)
                elif isinstance(img, dict) and isinstance(img.get("url"), str):
                    _add_image_candidate(image_out, img["url"], base_url)
                if not out.get("imageUrl") and len(image_out) > before:
                    out["imageUrl"] = image_out[before]

                offers = node.get("offers")
                offer = offers[0] if isinstance(offers, list) and offers else (offers if isinstance(offers, dict) else None)
                if offer and not out.get("price"):
                    p = parse_price_number(offer.get("price") or offer.get("lowPrice"))
                    if p:
                        out["price"] = p
                    hp = parse_price_number(offer.get("highPrice"))
                    if hp and hp >= (out.get("price") or 0):
                        out["mrp"] = hp
    return out


def _decode_entities(text: str) -> str:
    if not text:
        return ""
    prev = text
    for _ in range(3):
        decoded = html_lib.unescape(prev)
        if decoded == prev:
            break
        prev = decoded
    return prev


def _strip_emojis_and_noise(text: str) -> str:
    if not text:
        return ""
    cleaned = _decode_entities(text)
    # Remove leftover broken "& ;" fragments
    cleaned = re.sub(r"&\s*;", " ", cleaned)
    # Keep printable Latin/ASCII, Devanagari/Indic, ₹, currency & standard punctuation; strip emoji symbols
    cleaned = re.sub(r"[\U00010000-\U0010ffff\u2600-\u27bf\ufe0f]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,-:;!•|")
    return cleaned


def _parse_rich_caption(raw_text: str) -> Dict[str, Any]:
    decoded = _decode_entities(raw_text or "")
    # Extract hashtags BEFORE removing them (avoid breaking anything starting with &#)
    hashtags = re.findall(r"(?:^|[\s\n])#([A-Za-z][A-Za-z0-9_]{1,40})", decoded)
    without_tags = re.sub(r"(?:^|[\s\n])#[A-Za-z][A-Za-z0-9_]{1,40}", " ", decoded)

    lines = [
        _strip_emojis_and_noise(ln)
        for ln in re.split(r"[\r\n|•]+", without_tags)
    ]
    clean_lines: List[str] = []
    for ln in lines:
        if not ln:
            continue
        low = ln.lower()
        # Drop pure DM/phone CTA noise lines while keeping meaningful product lines
        if re.match(r"^(?:dm\s+to\s+order|whatsapp\s*(?:us|on)?|call\s*(?:us|on)?)\b[:\-]*$", low):
            continue
        if re.match(r"^(?:\+91[\s-]?)?[6-9]\d{9}$", re.sub(r"[\s-]", "", ln)):
            continue
        clean_lines.append(ln)

    title_cand = ""
    for ln in clean_lines:
        if len(ln) >= 4 and not ln.lower().startswith("only ₹"):
            title_cand = ln[:120]
            break

    desc_lines = [ln for ln in clean_lines if not ln.lower().startswith("dm to order")]
    clean_desc = " · ".join(desc_lines[:6])[:900] if desc_lines else ""

    corpus = f"{decoded} {' '.join(hashtags)}"
    fabric = ""
    m_fab = re.search(
        r"\b(pure\s+silk|banarasi\s+silk|mulberry\s+silk|rayon|cotton|linen|georgette|chiffon|denim|muslin|velvet|organza|chanderi|crepe|satin|polyester|stainless\s+steel|teak\s+wood)\b",
        corpus,
        re.IGNORECASE,
    )
    if m_fab:
        fabric = m_fab.group(1).title()

    color = ""
    m_col = re.search(
        r"\b(charcoal|midnight\s+black|black|white|ivory|cream|beige|crimson|maroon|burgundy|wine|navy\s+blue|royal\s+blue|sky\s+blue|blue|emerald\s+green|olive\s+green|mint\s+green|green|blush\s+pink|pink|lavender|purple|mustard|yellow|orange|peach|brown|grey|gray|teal|gold|silver)\b",
        corpus,
        re.IGNORECASE,
    )
    if m_col:
        color = m_col.group(1).title()

    pattern_val = ""
    m_pat = re.search(
        r"\b(leaf\s+print|floral\s+print|block\s+print|zari\s+woven|embroidered|printed|solid|striped|checked|bandhani|chikankari)\b",
        corpus,
        re.IGNORECASE,
    )
    if m_pat:
        pattern_val = m_pat.group(1).title()

    hashtag_brand = ""
    for tag in hashtags:
        if tag.lower() not in (
            "dailywear", "affordablefashion", "ethnicwear", "indianfashion",
            "kurtalove", "womenstyle", "budgetfashion", "rayonkurti", "kurtaset",
            "kurti", "saree", "fashion", "style", "ootd", "trending", "sale",
        ):
            if any(k in tag.lower() for k in ("fashion", "studio", "store", "mart", "couture", "craft", "collection", "boutique", "brand")):
                hashtag_brand = re.sub(r"(?<!^)(?=[A-Z])", " ", tag).strip()
                break

    sub_hint = ""
    tag_blob = " ".join(hashtags).lower()
    if "kurtaset" in tag_blob or "2-piece set" in corpus.lower() or "kurta set" in corpus.lower():
        sub_hint = "Women Ethnic Kurta Set"
    elif "kurti" in tag_blob or "kurta" in corpus.lower():
        sub_hint = "Women Ethnic Kurta Set"
    elif "saree" in corpus.lower():
        sub_hint = "Silk & Banarasi Saree"

    return {
        "decoded": decoded,
        "hashtags": hashtags,
        "title": title_cand,
        "description": clean_desc,
        "fabric": fabric,
        "color": color,
        "pattern": pattern_val,
        "brand_hint": hashtag_brand,
        "sub_hint": sub_hint,
        "corpus": corpus,
    }


def extract_price_from_text(text: str) -> Tuple[Optional[int], Optional[int]]:
    if not text:
        return None, None
    decoded = _decode_entities(text)
    mrp_match = re.search(r"\bMRP\b\s*[:\-]?\s*(?:₹|Rs\.?|INR)?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", decoded, re.IGNORECASE)
    mrp = parse_price_number(mrp_match.group(1)) if mrp_match else None
    price_match = re.search(r"(?:₹|Rs\.?|INR|Only\s*₹?|Price\s*[:\-])\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)", decoded, re.IGNORECASE)
    price = parse_price_number(price_match.group(1)) if price_match else None
    if price and mrp and mrp < price:
        mrp = price
    return price, mrp


def extract_url_with_images(
    state: Dict[str, Any],
    raw_url: str,
    target_type: str = "product",
    include_images: bool = True,
) -> Dict[str, Any]:
    validated_url = validate_public_url(raw_url)
    final_url = validated_url
    host = (urllib.parse.urlparse(final_url).hostname or "").lower()
    is_instagram = "instagram.com" in host or "instagr.am" in host

    title = ""
    brand = ""
    description = ""
    color = ""
    fabric = ""
    pattern_attr = ""
    sub_hint = ""
    price: Optional[int] = None
    mrp: Optional[int] = None
    login_wall = False
    fetched_remote = False
    fetch_error = ""
    image_candidates: List[str] = []
    plain_corpus = ""

    try:
        final_url, ct, body = safe_fetch_html(validated_url)
        host = (urllib.parse.urlparse(final_url).hostname or host).lower()
        is_instagram = "instagram.com" in host or "instagr.am" in host
        fetched_remote = True

        if "application/json" in ct.lower():
            jdata = json.loads(body)
            if isinstance(jdata, dict):
                title = _strip_emojis_and_noise(str(jdata.get("title") or jdata.get("name") or ""))
                description = _strip_emojis_and_noise(str(jdata.get("description") or jdata.get("summary") or ""))
                brand = _strip_emojis_and_noise(str(jdata.get("brand") or ""))
                price = parse_price_number(jdata.get("price"))
                mrp = parse_price_number(jdata.get("mrp") or jdata.get("compare_at_price"))
                for k in ("image", "imageUrl", "thumbnail"):
                    if isinstance(jdata.get(k), str):
                        _add_image_candidate(image_candidates, jdata[k], final_url)
                if isinstance(jdata.get("images"), list):
                    for im in jdata["images"]:
                        if isinstance(im, str):
                            _add_image_candidate(image_candidates, im, final_url)
                plain_corpus = f"{title} {brand} {description}"
        else:
            parser = ProductMetadataParser(final_url)
            parser.feed(body)
            meta = parser.meta
            ld = _extract_from_jsonld(parser.jsonld_blocks, final_url, image_candidates)
            raw_caption = ""

            if is_instagram:
                og_title = _decode_entities(meta.get("og:title") or "").strip()
                og_desc = _decode_entities(meta.get("og:description") or meta.get("description") or "").strip()
                if not og_title or og_title.lower() in ("instagram", "login • instagram") or "login" in og_title.lower():
                    login_wall = True
                else:
                    raw_caption = og_desc
                    m = re.match(r'^(.+?)\s+on\s+Instagram:\s*["“](.+?)["”]?\s*$', og_title, re.DOTALL)
                    if m:
                        brand = _strip_emojis_and_noise(m.group(1))
                        title_snippet = m.group(2).strip()
                        if len(title_snippet) > len(raw_caption):
                            raw_caption = title_snippet
                        elif raw_caption and title_snippet not in raw_caption:
                            raw_caption = f"{title_snippet}\n{raw_caption}"

            if not login_wall:
                parsed_caption = _parse_rich_caption(raw_caption or _decode_entities(meta.get("og:description") or ""))
                if is_instagram and parsed_caption["title"]:
                    title = parsed_caption["title"]
                    if parsed_caption["description"]:
                        description = parsed_caption["description"]
                if not title:
                    title = _strip_emojis_and_noise(
                        str(ld.get("title") or meta.get("og:title") or meta.get("twitter:title")
                            or " ".join(parser.h1_parts) or " ".join(parser.title_parts) or "")
                    )
                if not description:
                    description = parsed_caption["description"] or _strip_emojis_and_noise(
                        str(ld.get("description") or meta.get("og:description") or meta.get("description")
                            or meta.get("twitter:description") or " ".join(parser.text_snippets[:12]) or "")
                    )
                brand = (
                    brand
                    or _strip_emojis_and_noise(str(ld.get("brand") or meta.get("product:brand") or ""))
                    or parsed_caption["brand_hint"]
                    or ("" if is_instagram else _strip_emojis_and_noise(meta.get("og:site_name") or ""))
                )
                color = _strip_emojis_and_noise(str(ld.get("color") or meta.get("product:color") or "")) or parsed_caption["color"]
                fabric = _strip_emojis_and_noise(str(ld.get("fabric") or meta.get("product:material") or "")) or parsed_caption["fabric"]
                pattern_attr = parsed_caption["pattern"]
                sub_hint = parsed_caption["sub_hint"]

                for key in ("og:image:secure_url", "og:image", "twitter:image", "twitter:image:src", "image"):
                    if meta.get(key):
                        _add_image_candidate(image_candidates, meta[key], final_url)
                for im in parser.img_candidates:
                    if im not in image_candidates:
                        image_candidates.append(im)

                price = ld.get("price") or parse_price_number(meta.get("product:price:amount") or meta.get("og:price:amount"))
                mrp = ld.get("mrp")
                if not price:
                    p_txt, mrp_txt = extract_price_from_text(f"{title} {description} {raw_caption} {' '.join(parser.text_snippets[:30])}")
                    price = price or p_txt
                    mrp = mrp or mrp_txt

                plain_corpus = f"{title} {brand} {description} {parsed_caption['corpus']}"
    except ValueError:
        raise
    except Exception as exc:
        fetch_error = str(exc)

    clean_domain_brand = host.replace("www.", "").split(".")[0].title() if host else "D-Zone"
    if not login_wall and not title:
        slug = re.sub(r"[-_/]+", " ", re.sub(r"^https?://[^/]+/?", "", final_url).split("?")[0]).strip()
        title = slug.title() if slug else f"{clean_domain_brand} Item"
    if not login_wall and not brand:
        brand = clean_domain_brand
    if not login_wall and len(description) < 10:
        description = f"Imported product listing from {host}: {title}"

    title = title[:120]
    brand = brand[:60]
    description = description[:900]
    if price and mrp and mrp < price:
        mrp = price
    if price and not mrp:
        mrp = int(round(price * 1.15))

    allowed = SERVICE_CATEGORIES if target_type == "service" else PRODUCT_CATEGORIES
    predicted_cat, conf, top_preds = classify_text(state, plain_corpus or f"{title} {final_url}", allowed)
    toks = [t for t in tokenize(title) if len(t) >= 3]
    sub_cat = sub_hint or (" ".join(toks[:2]).title() if toks else predicted_cat)

    fetched_images: List[Dict[str, str]] = []
    if include_images and not login_wall:
        for img_url in image_candidates:
            if len(fetched_images) >= MAX_EXTRACTED_IMAGES:
                break
            downloaded = safe_fetch_image_base64(img_url)
            if downloaded:
                fetched_images.append(downloaded)

    vision_pred: Optional[Dict[str, Any]] = None
    if fetched_images and target_type == "product" and not login_wall:
        try:
            vstate = load_vision_state()
            vision_pred = analyze_product_image(
                vstate,
                image_data=fetched_images[0]["base64"],
                hint_text=f"{title} {brand}",
            )
            if not color and vision_pred.get("color"):
                color = str(vision_pred["color"])
            if not fabric and vision_pred.get("fabric"):
                fabric = str(vision_pred["fabric"])
            if not pattern_attr and vision_pred.get("pattern"):
                pattern_attr = str(vision_pred["pattern"])
            if (not sub_hint or sub_hint == predicted_cat) and predicted_cat == "Apparel & Fashion" and vision_pred.get("subCategory"):
                sub_cat = str(vision_pred["subCategory"])
            if color or fabric or sub_cat:
                train_vision_sample(
                    vstate,
                    image_data=fetched_images[0]["base64"],
                    color_label=color,
                    fabric_label=fabric,
                    sub_category=sub_cat,
                    title_hint=title,
                )
        except Exception:
            vision_pred = None

    if not login_wall and title:
        record_url_training(
            state=state,
            url=final_url,
            host=host,
            title=title,
            brand=brand,
            description=description,
            category=predicted_cat,
            price=price,
            images_count=len(fetched_images),
        )

    attrs: Dict[str, str] = {}
    if pattern_attr:
        attrs["pattern"] = pattern_attr

    out: Dict[str, Any] = {
        "title": "" if login_wall else title,
        "brand": "" if login_wall else brand,
        "category": predicted_cat,
        "subCategory": sub_cat[:60],
        "description": "" if login_wall else description,
        "price": None if login_wall else price,
        "mrp": None if login_wall else mrp,
        "color": color[:40] if color else "Standard",
        "fabric": fabric[:60] if fabric else "Standard",
        "attributes": attrs,
        "imageUrl": "" if login_wall else (image_candidates[0][:800] if image_candidates else ""),
        "imageUrls": [] if login_wall else image_candidates[:MAX_EXTRACTED_IMAGES],
        "photoAutoFetched": bool(fetched_images),
        "confidence": 0.92 if fetched_remote else 0.72,
        "topPredictions": [{"category": c, "confidence": p} for c, p in top_preds],
        "sourceUrl": final_url,
        "sourceDomain": host,
        "loginWall": login_wall,
    }
    if vision_pred:
        out["visionPrediction"] = vision_pred
    if fetched_images:
        out["fetchedImage"] = {
            "mimeType": fetched_images[0]["mimeType"],
            "base64": fetched_images[0]["base64"],
        }
        out["fetchedImages"] = fetched_images
        out["imageBase64"] = fetched_images[0]["base64"]
        out["imageMimeType"] = fetched_images[0]["mimeType"]
    if fetch_error:
        out["fetchNote"] = fetch_error
    return out
