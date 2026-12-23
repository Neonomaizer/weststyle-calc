#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Быстрая диагностика структуры страниц weststyledoors.ru и estetdveri.ru (3 запроса, ~3 сек).
Создаёт файл site_probe.txt в текущей папке — его нужно прикрепить в чат,
чтобы собрать 100% точный парсер без мусора и чужих моделей.
"""

import json
import re
from pathlib import Path
from urllib.parse import urljoin, urlparse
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

def fetch(sess, url):
    try:
        r = sess.get(url, timeout=20)
        r.encoding = r.apparent_encoding or "utf-8"
        return r.status_code, r.url, r.text
    except Exception as e:
        return -1, url, f"ERR: {e}"

def find_first_product(sess, cat_url, prefer_substr="2"):
    st, final_url, html = fetch(sess, cat_url)
    log(f"CAT {cat_url} -> status={st}, len={len(html)}")
    if st != 200:
        return ""
    base_p = urlparse(final_url).path.rstrip("/") + "/"
    hrefs = re.findall(r'href=["\']([^"\']+)["\']', html, re.I)
    cands = []
    for h in hrefs:
        u = urljoin(final_url, h).split("?")[0].split("#")[0]
        p = urlparse(u).path.rstrip("/") + "/"
        if p.startswith(base_p) and p != base_p:
            tail = p[len(base_p):].strip("/")
            if tail and "/" not in tail and not tail.startswith("filter"):
                if u not in cands:
                    cands.append(u)
    log(f"  products found: {len(cands)} | sample: {cands[:5]}")
    for u in cands:
        if re.search(rf"[-_]{prefer_substr}/?$", u):
            return u
    return cands[0] if cands else ""

def analyze_page(sess, label, url):
    log("\n" + "=" * 72)
    log(f"PAGE [{label}]: {url}")
    log("=" * 72)
    st, final_url, html = fetch(sess, url)
    log(f"status={st}, final={final_url}, len={len(html)}")
    if st != 200 or len(html) < 500:
        return

    # 1. H1 / title
    t = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.I | re.S)
    log("TITLE: " + (re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t.group(1))).strip() if t else "-"))
    log("H1:    " + (re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h1.group(1))).strip() if h1 else "-"))

    # 2. Inline <script> snippets mentioning upload / offer / glass / color / ajax / configurator / product
    scripts = re.findall(r"<script\b[^>]*>(.*?)</script>", html, re.I | re.S)
    log(f"\nInline scripts total: {len(scripts)}")
    shown = 0
    for idx, sc in enumerate(scripts):
        s_strip = sc.strip()
        if not s_strip:
            continue
        if re.search(r"(upload|offer|sku|glass|стекл|профил|color|цвет|ajax|api|config|variant|element|product|iblock|arParams|window\.)", s_strip, re.I):
            if len(s_strip) < 40:
                continue
            shown += 1
            if shown <= 12:
                log(f"\n--- SCRIPT #{idx} (len={len(s_strip)}) ---")
                log(s_strip[:1200])
                if len(s_strip) > 1200:
                    # Also show first occurrence of /upload/ inside script
                    m_up = re.search(r".{0,180}/upload/.{0,220}", s_strip)
                    if m_up:
                        log("  ... [/upload/ match]: " + m_up.group(0).replace("\n", " "))

    # 3. External script URLs (excluding counters)
    ext_js = re.findall(r'<script[^>]+src=["\']([^"\']+)["\']', html, re.I)
    ext_js = [x for x in ext_js if not re.search(r"metrica|google|yandex|vk\.|jivo|marquiz|carrot|bitrix/js/main", x, re.I)]
    log(f"\nExternal JS ({len(ext_js)}): " + ", ".join(ext_js[:15]))

    # 4. Data-attributes & containers around /upload/ images (first 25 unique)
    log("\n--- IMG / A tags with /upload/ (with surrounding 220 chars) ---")
    seen = set()
    cnt = 0
    for m in re.finditer(r'<(?:img|a|div|li|span|button|input)\b[^>]{0,600}/upload/[^>]{0,400}>', html, re.I):
        tag_str = re.sub(r"\s+", " ", m.group(0))
        u_m = re.search(r'/upload/[^\s"\'<>)]+', tag_str)
        u_key = u_m.group(0) if u_m else tag_str[:80]
        if u_key in seen:
            continue
        seen.add(u_key)
        cnt += 1
        if cnt <= 25:
            before = re.sub(r"\s+", " ", html[max(0, m.start() - 140):m.start()])
            log(f"  [{cnt:02d}] BEFORE: {before[-110:]}")
            log(f"       TAG:    {tag_str[:260]}")

    # 5. Configurator controls (select / radio / data-prop / data-value / data-id / data-offer)
    log("\n--- Configurator data-* / select / input snippets ---")
    ctrl_matches = re.findall(
        r'<(?:select|input|div|li|button|label)\b[^>]*(?:data-(?:prop|offer|sku|value|glass|color|profile|opening|tree|id|xml|code|src|image|big)|name=["\'](?:prop|offer|glass|color))[^>]*>',
        html,
        re.I,
    )
    for idx, cm in enumerate(ctrl_matches[:25], 1):
        clean_cm = re.sub(r"\s+", " ", cm)[:240]
        log(f"  ({idx:02d}) {clean_cm}")

    # 6. Any AJAX endpoints mentioned in HTML
    ajax_urls = sorted(set(re.findall(r'["\'](/[a-zA-Z0-9_/-]*(?:ajax|api|offer|sku|calc|filter|config|glass)[a-zA-Z0-9_./-]*)["\']', html, re.I)))
    log(f"\nAJAX/API paths ({len(ajax_urls)}): {ajax_urls[:20]}")

def main():
    sess = requests.Session()
    sess.headers.update(HEADERS)

    # Check local GlassEstet folder first
    ge_dir = Path("img/WestStyleAlu/GlassEstet")
    if ge_dir.exists():
        files = sorted(p.name for p in ge_dir.glob("*.webp"))
        log(f"LOCAL GlassEstet count: {len(files)}")
        log("  sample: " + ", ".join(files[:20]))
    else:
        log("LOCAL GlassEstet: NOT FOUND")

    # Probe WestStyle Slim Door 2
    ws_prod = find_first_product(
        sess,
        "https://weststyledoors.ru/catalog/mezhkomnatnye-dveri-weststyle/alyuminievye-dveri-slim-door/",
        prefer_substr="2",
    )
    if ws_prod:
        analyze_page(sess, "WESTSTYLE_SLIM_2", ws_prod)

    # Probe ESTET Minoli 2
    es_prod = find_first_product(
        sess,
        "https://estetdveri.ru/catalog/mezhkomnatnye-dveri/alyuminievye-dveri-minoli/",
        prefer_substr="2",
    )
    if es_prod:
        analyze_page(sess, "ESTET_MINOLI_2", es_prod)

    # Probe ESTET /glass/
    analyze_page(sess, "ESTET_GLASS", "https://estetdveri.ru/glass/")

    out_path = Path("site_probe.txt")
    out_path.write_text("\n".join(OUT), encoding="utf-8")
    print(f"\nГотово! Создан файл: {out_path.resolve()} ({out_path.stat().st_size} байт)")

if __name__ == "__main__":
    main()
