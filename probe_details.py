#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Точечная диагностика за 4 секунды:
1. Где на weststyledoors.ru лежат названия всех стёкол (prop 6) и цветов (prop 5) — в HTML или в AJAX из script.js.
2. Как устроены офферы на estetdveri.ru (внутри window.__NUXT__ и/или в API из Nuxt JS-бандла).
Создаёт файл probe_details_out.txt — его нужно прикрепить в чат.
"""

import json
import re
from pathlib import Path
from urllib.parse import urljoin
import requests

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "ru-RU,ru;q=0.9",
}

OUT = []

def log(s=""):
    print(s)
    OUT.append(str(s))

def extract_balanced(text, start_idx):
    if start_idx < 0 or start_idx >= len(text):
        return None
    o = text[start_idx]
    c = {"{": "}", "[": "]", "(": ")"}.get(o)
    if not c:
        return None
    depth, q, esc = 0, None, False
    for i in range(start_idx, len(text)):
        ch = text[i]
        if q:
            if esc: esc = False
            elif ch == "\\": esc = True
            elif ch == q: q = None
            continue
        if ch in ("'", '"'): q = ch
        elif ch == o: depth += 1
        elif ch == c:
            depth -= 1
            if depth == 0:
                return text[start_idx : i + 1]
    return None

def main():
    sess = requests.Session()
    sess.headers.update(HEADERS)

    # 1. WESTSTYLE: Slim Door 1 + script.js
    ws_url = "https://weststyledoors.ru/catalog/mezhkomnatnye-dveri-weststyle/alyuminievye-dveri-slim-door/mezhkomnatnaya-dver-slim-door-1/"
    log("=== 1. WESTSTYLE SLIM DOOR 1 ===")
    r = sess.get(ws_url, timeout=20)
    r.encoding = r.apparent_encoding or "utf-8"
    html = r.text
    log(f"status={r.status_code}, len={len(html)}")

    m = re.search(r"\b(?:const|let|var)\s+offersImages\s*=\s*(\{)", html)
    if m:
        blob = extract_balanced(html, m.start(1))
        offers = json.loads(blob)
        log(f"offersImages count: {len(offers)}")
        by_prop = {}
        for oid, off in offers.items():
            for pk, pv in (off.get("PROPERTIES") or {}).items():
                vals = pv if isinstance(pv, list) else [pv]
                by_prop.setdefault(pk, set()).update(str(x) for x in vals if x is not None)
        for pk, s in sorted(by_prop.items()):
            log(f"  PROP '{pk}' unique IDs ({len(s)}): {sorted(s)[:15]}")

        # Check where EVERY prop 6 (glass) and prop 5 (profile) ID appears in clean HTML
        clean_html = re.sub(r"<(?:script|style)\b[^>]*>.*?</(?:script|style)>", " ", html, flags=re.I | re.S)
        for pk in ("5", "6", "146", "166"):
            ids = sorted(by_prop.get(pk, set()))
            log(f"\n  --- Occurrences in HTML for PROP '{pk}' ---")
            found_cnt = 0
            for vid in ids[:12]:
                hits = list(re.finditer(re.escape(vid), clean_html))
                if hits:
                    found_cnt += 1
                    h0 = hits[0]
                    ctx = re.sub(r"\s+", " ", clean_html[max(0, h0.start()-120):h0.end()+220])
                    log(f"    ID={vid} (hits={len(hits)}): {ctx}")
                else:
                    log(f"    ID={vid}: NOT IN INITIAL HTML!")
            log(f"  Summary PROP '{pk}': {found_cnt}/{min(len(ids),12)} found in initial HTML")

    # Inspect script.js for AJAX endpoints!
    js_m = re.search(r'<script[^>]+src=["\']([^"\']*weststyledoors/js/script\.js[^"\']*)["\']', html, re.I)
    if js_m:
        js_url = urljoin(ws_url, js_m.group(1))
        log(f"\n=== 2. WESTSTYLE script.js ({js_url}) ===")
        rj = sess.get(js_url, timeout=20)
        rj.encoding = "utf-8"
        js = rj.text
        log(f"script.js len={len(js)}")
        for hit in re.finditer(r".{0,120}(?:offersImages|ajax|glass|stekl|prop|PROPERTIES|getOffer|getProp).{0,220}", js, re.I):
            line = re.sub(r"\s+", " ", hit.group(0))
            log("  JS: " + line[:300])
        urls = sorted(set(re.findall(r'["\']([^"\']*(?:ajax|\.php|/api/)[^"\']*)["\']', js, re.I)))
        log(f"  AJAX URLs in script.js ({len(urls)}): {urls[:25]}")

    # 3. ESTET: Minoli 1 + Nuxt page bundle + existing estet_nuxt_debug.json
    log("\n=== 3. ESTET MINOLI 1 ===")
    dbg_file = Path("estet_nuxt_debug.json")
    if dbg_file.exists():
        log("Local estet_nuxt_debug.json FOUND:")
        log(dbg_file.read_text(encoding="utf-8")[:3500])

    es_url = "https://estetdveri.ru/catalog/mezhkomnatnye-dveri/alyuminievye-dveri-minoli/alyuminievaya-dver-minoli-1/"
    re_res = sess.get(es_url, timeout=20)
    re_res.encoding = "utf-8"
    es_html = re_res.text
    log(f"\nESTET page status={re_res.status_code}, len={len(es_html)}")

    # Find Nuxt product page JS bundle and extract API calls
    nuxt_js_list = re.findall(r'src=["\'](/_nuxt/[^"\']+_id[^"\']*\.js)["\']', es_html, re.I)
    log(f"ESTET product Nuxt JS bundles: {nuxt_js_list}")
    for nj in nuxt_js_list[:2]:
        nurl = urljoin(es_url, nj)
        rn = sess.get(nurl, timeout=20)
        rn.encoding = "utf-8"
        ntxt = rn.text
        apis = sorted(set(re.findall(r'["\']([^"\']*(?:/api/|admin\.estetdveri|offers|catalog|product|glass|filter)[^"\']*)["\']', ntxt, re.I)))
        log(f"  Bundle {nj} (len={len(ntxt)}) API strings ({len(apis)}): {apis[:30]}")

    # Also inspect raw window.__NUXT__ return expression top keys
    nm = re.search(r"window\.__NUXT__\s*=\s*\(\s*function\s*\(", es_html)
    if nm:
        outer = extract_balanced(es_html, es_html.find("(", nm.start()))
        if outer:
            ret_pos = outer.find("return ")
            log(f"\nESTET __NUXT__ return snippet (len={len(outer)}):")
            log(outer[ret_pos : ret_pos + 2200])
            # Also search for first /upload/iblock/ in __NUXT__ args
            args_m = list(re.finditer(r"/upload/iblock/[^\"']+", outer))
            log(f"  /upload/iblock/ mentions inside __NUXT__: {len(args_m)} | sample: {[x.group(0) for x in args_m[:8]]}")

    Path("probe_details_out.txt").write_text("\n".join(OUT), encoding="utf-8")
    print("\nГотово! Создан файл probe_details_out.txt")

if __name__ == "__main__":
    main()
