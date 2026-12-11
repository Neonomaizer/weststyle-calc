#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Шаг 2 (v2): Поиск двойников (WestStyle ↔ ESTET) по ВНУТРЕННЕЙ геометрии полотна
(без внешнего наличника и ручки!) + учёт кодов моделей и связки коллекций.

Что улучшено в v2:
  1. Сравнение строго по ВНУТРЕННЕМУ полю полотна (отрезаются наличник, тень короба и зона ручки),
     поэтому похожие внешние рамки больше не дают ложных 95–100%.
  2. Учитываются горизонтальные, вертикальные, ДИАГОНАЛЬНЫЕ градиенты (круги, арки, ромбы) и локальный рельеф.
  3. Двухпроходный гибридный матчинг: внутренняя геометрия + точное совпадение кода модели (LVT1, MNS1, En5...)
     + автоопределение пар коллекций WestStyle ↔ ESTET (Novva ↔ novella, Monte ↔ mantone, Levitate ↔ levitation-doors и др.).
  4. В estet_match_review.html:
     • БЕЗ навязчивого автовыбора при открытии (стартует чистым — 0 подтверждённых).
     • Кнопки «☑ Выбрать все», «☐ Отменить все», «✓ Авто ≥ 85%», «✕ Пропустить видимые».
     • Фильтр по коллекции WestStyle для быстрой проверки по коллекциям.

Запуск (если кэш .estet_cache/ уже собран — мгновенный пересчёт за ~5 сек):
  python estet_match_models.py --rematch

Полный запуск с нуля (если кэша ещё нет):
  python estet_match_models.py
"""

import argparse
import base64
import hashlib
import html as html_lib
import io
import json
import os
import re
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urljoin, urlparse, parse_qs

try:
    import numpy as np
except ImportError:
    print("Установите numpy: pip install numpy pillow requests")
    sys.exit(1)

try:
    from PIL import Image, ImageFilter
except ImportError:
    print("Установите Pillow: pip install pillow numpy requests")
    sys.exit(1)

try:
    import requests
except ImportError:
    print("Установите requests: pip install requests pillow numpy")
    sys.exit(1)

DEFAULT_REPO_ROOT = r"C:\Users\NNMZ\Documents\GitHub\weststyle-calc"
DEFAULT_BASE_URL = "https://estetdveri.ru"

CATALOG_ROOTS = [
    "/catalog/mezhkomnatnye-dveri/",
    "/catalog/mezhkomnatnye-peregorodki/",
]

SKIP_URL_SUBSTRS = (
    "/furnitura", "/ruchki", "/petli", "/zamki", "/plintus", "/stenovye",
    "/reiki", "/dekor", "/vhodnye", "/stalnye", "/portaly", "/arki",
    "/pogonazh", "/nalichnik", "/dobor", "/korob", "/akcii", "/sale",
    "/filter/", "/apply/", "/compare", "/basket", "/cart", "/search",
    "/coating", "/glass", "/brands", "/news", "/blog", "/contacts",
)

# Известные и вероятные пары коллекций WestStyle (norm_key) -> ESTET collection_slug / префиксы
KNOWN_COLLECTION_HINTS = {
    "novva": ("novella",),
    "monte": ("mantone", "monte"),
    "levitate": ("levitation-doors", "levitation", "levitate"),
    "monserrat": ("monss", "monserrat"),
    "englishstyle": ("england", "english"),
    "sensation": ("sonata", "sensation"),
    "industrial": ("urban", "influence-doors", "influence", "industrial"),
    "moderno": ("modern", "moderno"),
    "venezia": ("venecia", "venezia"),
    "harmony": ("glamorous", "harmony"),
    "raimond": ("rovena", "raimond"),
    "zest": ("genesis", "zest"),
    "zestemlayer": ("genesis", "zest"),
    "eliss": ("bliss", "eliss"),
    "slim": ("minoli",),
    "slimdoor": ("minoli",),
    "interiolin": ("divilux",),
}

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}


def make_session():
    s = requests.Session()
    s.headers.update(HEADERS)
    return s


def fetch_text(session, url, timeout=20, retries=2):
    for attempt in range(retries + 1):
        try:
            r = session.get(url, timeout=timeout, allow_redirects=True)
            if r.status_code == 200:
                if not r.encoding or r.encoding.lower() == "iso-8859-1":
                    r.encoding = r.apparent_encoding or "utf-8"
                return r.text, r.url
            if r.status_code in (403, 429, 503):
                time.sleep(1.5 * (attempt + 1))
                continue
            return "", url
        except Exception:
            if attempt < retries:
                time.sleep(1.0 * (attempt + 1))
    return "", url


def fetch_bytes(session, url, timeout=20, retries=2):
    for attempt in range(retries + 1):
        try:
            r = session.get(url, timeout=timeout, allow_redirects=True)
            if r.status_code == 200 and len(r.content) > 500:
                return r.content
            if r.status_code in (403, 429, 503):
                time.sleep(1.2 * (attempt + 1))
                continue
            return b""
        except Exception:
            if attempt < retries:
                time.sleep(0.8 * (attempt + 1))
    return b""


def clean_html_text(s):
    s = re.sub(r"<[^>]+>", " ", str(s or ""))
    s = html_lib.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def norm_key(s):
    return re.sub(r"[^a-zа-я0-9]", "", str(s or "").lower().replace("ё", "е"))


HOMOGLYPHS = str.maketrans("авекмнорстух", "abekmhopctyx")


def extract_clean_code(text):
    """Извлекает чистый компактный код модели из названия (убирая 'Межкомнатная дверь', 'Дверь' и т.п.)."""
    s = str(text or "").lower().replace("ё", "е")
    s = re.sub(r"межкомнатн[а-я]*\s+двер[ьи]|алюминиев[а-я]*\s+двер[ьи]|раздвижн[а-я]*\s+перегородк[аи]|двер[ьи]", " ", s)
    s = s.translate(HOMOGLYPHS)
    return re.sub(r"[^a-zа-я0-9]", "", s)


def extract_model_num_and_fl(text):
    low = str(text or "").lower().replace("ё", "е")
    is_fl = bool(re.search(r"(?:\d\s*(?:fl|фл)|(?:^|[^a-zа-я0-9])(?:fl|фл))(?:$|[^a-zа-я0-9])", low))
    cleaned = re.sub(r"(?:20\d\d|19\d\d|\d+\s*мм)", " ", low)
    nums = re.findall(r"\d+", cleaned)
    main_num = nums[-1].lstrip("0") or "0" if nums else ""
    return main_num, is_fl


def is_skip_url(url):
    low = str(url or "").lower()
    if any(bad in low for bad in SKIP_URL_SUBSTRS):
        return True
    if "?" in low and "pagen_" not in low:
        return True
    return False


def normalize_catalog_url(base_url, href):
    if not href:
        return ""
    u = urljoin(base_url, href.strip())
    parsed = urlparse(u)
    if not parsed.scheme.startswith("http"):
        return ""
    base_host = urlparse(base_url).netloc.lower().replace("www.", "")
    cur_host = parsed.netloc.lower().replace("www.", "")
    if base_host and cur_host and (base_host != cur_host and not cur_host.endswith("." + base_host)):
        return ""
    path = re.sub(r"/+", "/", parsed.path)
    if not path.endswith("/"):
        path += "/"
    qs = ""
    if parsed.query:
        q = parse_qs(parsed.query)
        for k, vals in q.items():
            if k.upper().startswith("PAGEN_") and vals:
                qs = f"?{k}={vals[0]}"
                break
    return f"{parsed.scheme}://{parsed.netloc}{path}{qs}"


def normalize_img_url(base_url, src):
    if not src:
        return ""
    s = src.strip()
    if s.startswith("data:") or s.endswith(".svg"):
        return ""
    return urljoin(base_url, s)


def extract_cards_from_listing_html(page_html, page_url, base_url):
    products = {}
    subcats = set()
    pagers = set()

    for m in re.finditer(r'href=["\']([^"\']*PAGEN_\d+=\d+[^"\']*)["\']', page_html, re.I):
        u = normalize_catalog_url(base_url, html_lib.unescape(m.group(1)))
        if u and not is_skip_url(u):
            pagers.add(u)

    card_patterns = [
        re.compile(r'<div[^>]+class=["\'][^"\']*(?:catalog-item|product-item|item-card|door-item|card|bx_catalog_item)[^"\']*["\'][^>]*>[\s\S]{10,4500}?(?=<div[^>]+class=["\'][^"\']*(?:catalog-item|product-item|item-card|door-item|bx_catalog_item)|</section|</main|$)', re.I),
        re.compile(r'<article[^>]*>[\s\S]{10,4500}?</article>', re.I),
        re.compile(r'<li[^>]+class=["\'][^"\']*(?:item|product|card)[^"\']*["\'][^>]*>[\s\S]{10,4500}?</li>', re.I),
    ]

    def pick_best_img(block_html):
        imgs = []
        for im in re.finditer(r'<img[^>]+>', block_html, re.I):
            tag = im.group(0)
            src = ""
            for attr in ("data-src", "data-lazy", "data-original", "src"):
                am = re.search(rf'\b{attr}=["\']([^"\']+)["\']', tag, re.I)
                if am and am.group(1) and not am.group(1).startswith("data:"):
                    src = am.group(1)
                    break
            u = normalize_img_url(base_url, src)
            if not u:
                continue
            low = u.lower()
            if any(bad in low for bad in ("logo", "icon", "placeholder", "loader", "spinner", "sprite", "pixel", "metrika")):
                continue
            sc = 10
            if "/upload/iblock/" in low or "/upload/resize_cache/iblock/" in low:
                sc += 50
            if any(ext in low for ext in (".webp", ".png", ".jpg", ".jpeg")):
                sc += 15
            imgs.append((sc, u))
        if not imgs:
            bm = re.search(r'(?:data-bg|background-image\s*:\s*url)\(["\']?([^"\')]+)', block_html, re.I)
            if bm:
                u = normalize_img_url(base_url, bm.group(1))
                if u:
                    return u
            return ""
        imgs.sort(key=lambda x: -x[0])
        return imgs[0][1]

    def classify_and_store(link_url, title_text, img_url):
        if not link_url or is_skip_url(link_url):
            return
        parsed = urlparse(link_url)
        segs = [s for s in parsed.path.split("/") if s]
        if len(segs) < 3 or segs[0] != "catalog":
            return
        if segs[1] not in ("mezhkomnatnye-dveri", "mezhkomnatnye-peregorodki"):
            return
        if len(segs) == 3:
            subcats.add(link_url.split("?")[0])
            return

        clean_u = link_url.split("?")[0]
        col_slug = segs[2]
        prev = products.get(clean_u)
        t_clean = clean_html_text(title_text)
        if not prev:
            products[clean_u] = {
                "url": clean_u,
                "collection_slug": col_slug,
                "title": t_clean,
                "preview_url": img_url or "",
            }
        else:
            if len(t_clean) > len(prev["title"]):
                prev["title"] = t_clean
            if img_url and not prev["preview_url"]:
                prev["preview_url"] = img_url

    for pat in card_patterns:
        for bm in pat.finditer(page_html):
            blk = bm.group(0)
            links = re.findall(r'<a[^>]+href=["\']([^"\']+/catalog/mezhkomnatnye-(?:dveri|peregorodki)/[^"\']+)["\'][^>]*>([\s\S]*?)</a>', blk, re.I)
            if not links:
                continue
            img_u = pick_best_img(blk)
            best_link = None
            best_title = ""
            for href, inner in links:
                lu = normalize_catalog_url(base_url, html_lib.unescape(href))
                if not lu or is_skip_url(lu):
                    continue
                t = clean_html_text(inner)
                if not best_link or len(lu) > len(best_link):
                    best_link = lu
                if len(t) > len(best_title) and len(t) <= 120:
                    best_title = t
            if not best_title:
                hm = re.search(r'<a[^>]+title=["\']([^"\']+)["\']', blk, re.I)
                if hm:
                    best_title = clean_html_text(hm.group(1))
            if best_link:
                classify_and_store(best_link, best_title, img_u)

    for m in re.finditer(r'<a[^>]+href=["\']([^"\']*/catalog/mezhkomnatnye-(?:dveri|peregorodki)/[^"\']*)["\'][^>]*>([\s\S]{0,600}?)</a>', page_html, re.I):
        lu = normalize_catalog_url(base_url, html_lib.unescape(m.group(1)))
        if not lu or is_skip_url(lu):
            continue
        inner = m.group(2)
        img_u = pick_best_img(inner)
        t = clean_html_text(inner)
        if not t:
            am = re.search(r'alt=["\']([^"\']+)["\']', inner, re.I)
            if am:
                t = clean_html_text(am.group(1))
        classify_and_store(lu, t, img_u)

    return products, subcats, pagers


def extract_product_detail_preview(page_html, page_url, base_url):
    title = ""
    hm = re.search(r"<h1[^>]*>([\s\S]*?)</h1>", page_html, re.I)
    if hm:
        title = clean_html_text(hm.group(1))
    if not title:
        tm = re.search(r"<title[^>]*>([\s\S]*?)</title>", page_html, re.I)
        if tm:
            title = clean_html_text(tm.group(1)).split("|")[0].split("—")[0].strip()

    candidates = []
    oi_m = re.search(r'(?:const|let|var)\s+offersImages\s*=\s*(\{[\s\S]*?\})\s*;', page_html)
    if oi_m:
        for um in re.finditer(r'["\']((?:https?://[^"\']+)?/upload/(?:iblock|resize_cache)/[^"\']+\.(?:webp|png|jpe?g))["\']', oi_m.group(1), re.I):
            u = normalize_img_url(base_url, um.group(1).replace("\\/", "/"))
            if u:
                candidates.append((100, u))
                if len(candidates) >= 3:
                    break

    og_m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)["\']', page_html, re.I)
    if not og_m:
        og_m = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image["\']', page_html, re.I)
    if og_m:
        u = normalize_img_url(base_url, og_m.group(1))
        if u and "logo" not in u.lower():
            candidates.append((85, u))

    for um in re.finditer(r'["\']((?:https?://[^"\']+)?/upload/(?:iblock|resize_cache/iblock)/[^"\']+\.(?:webp|png|jpe?g))["\']', page_html, re.I):
        u = normalize_img_url(base_url, um.group(1).replace("\\/", "/"))
        low = u.lower()
        if any(b in low for b in ("logo", "icon", "banner", "slider_main", "thumb_small")):
            continue
        candidates.append((60, u))
        if len(candidates) >= 12:
            break

    candidates.sort(key=lambda x: -x[0])
    return title, (candidates[0][1] if candidates else "")


def crawl_sitemap_urls(session, base_url):
    found = set()
    to_visit = [urljoin(base_url, "/sitemap.xml")]
    visited = set()

    while to_visit and len(visited) < 25:
        sm_url = to_visit.pop(0)
        if sm_url in visited:
            continue
        visited.add(sm_url)
        txt, _ = fetch_text(session, sm_url, timeout=15, retries=1)
        if not txt or "<loc>" not in txt.lower():
            continue
        for loc_m in re.finditer(r"<loc>\s*([^<\s]+)\s*</loc>", txt, re.I):
            u = html_lib.unescape(loc_m.group(1).strip())
            if u.lower().endswith(".xml") and "sitemap" in u.lower():
                if u not in visited:
                    to_visit.append(u)
            elif "/catalog/mezhkomnatnye-" in u.lower() and not is_skip_url(u):
                nu = normalize_catalog_url(base_url, u)
                if nu:
                    segs = [s for s in urlparse(nu).path.split("/") if s]
                    if len(segs) >= 4:
                        found.add(nu.split("?")[0])
    return sorted(found)


def crawl_estet_catalog(base_url, cache_dir, force_refresh=False, use_cache_only=False):
    cache_json = os.path.join(cache_dir, "catalog_index.json")
    if not force_refresh and os.path.isfile(cache_json):
        try:
            data = json.load(open(cache_json, encoding="utf-8"))
            min_ok = 1 if use_cache_only else 20
            if isinstance(data, list) and len(data) >= min_ok:
                print(f"Загружен кэш каталога ESTET: {len(data)} моделей ({cache_json})")
                return data
        except Exception:
            pass
    if use_cache_only:
        return []

    session = make_session()
    all_products = {}
    section_queue = [normalize_catalog_url(base_url, r) for r in CATALOG_ROOTS]
    visited_pages = set()

    print(f"Сканирую каталог {base_url}...")

    sm_urls = crawl_sitemap_urls(session, base_url)
    if sm_urls:
        print(f"  Из sitemap.xml найдено ссылок на модели: {len(sm_urls)}")
        for u in sm_urls:
            segs = [s for s in urlparse(u).path.split("/") if s]
            all_products[u] = {
                "url": u,
                "collection_slug": segs[2] if len(segs) >= 3 else "",
                "title": segs[-1].replace("-", " ").title(),
                "preview_url": "",
            }

    max_listing_pages = 160
    while section_queue and len(visited_pages) < max_listing_pages:
        page_url = section_queue.pop(0)
        if not page_url or page_url in visited_pages:
            continue
        visited_pages.add(page_url)
        html_txt, final_url = fetch_text(session, page_url, timeout=20, retries=2)
        if not html_txt:
            continue

        prods, subcats, pagers = extract_cards_from_listing_html(html_txt, final_url, base_url)
        for u, rec in prods.items():
            if u not in all_products:
                all_products[u] = rec
            else:
                if rec["preview_url"] and not all_products[u]["preview_url"]:
                    all_products[u]["preview_url"] = rec["preview_url"]
                if rec["title"] and len(rec["title"]) > len(all_products[u]["title"]):
                    all_products[u]["title"] = rec["title"]

        for sc in sorted(subcats):
            if sc not in visited_pages and sc not in section_queue:
                section_queue.append(sc)
        for pg in sorted(pagers):
            if pg not in visited_pages and pg not in section_queue:
                section_queue.append(pg)

        if len(visited_pages) % 10 == 0:
            print(f"  Страниц каталога просмотрено: {len(visited_pages)}, моделей найдено: {len(all_products)}")

    print(f"  Итого просмотрено страниц разделов: {len(visited_pages)}, моделей: {len(all_products)}")

    need_detail = [u for u, rec in all_products.items() if not rec.get("preview_url")]
    if need_detail:
        print(f"  Добираю превью с карточек моделей ({len(need_detail)} шт., 6 потоков)...")

        def fetch_one_detail(u):
            s = make_session()
            ht, fu = fetch_text(s, u, timeout=18, retries=1)
            if not ht:
                return u, "", ""
            t, im = extract_product_detail_preview(ht, fu, base_url)
            return u, t, im

        done = 0
        with ThreadPoolExecutor(max_workers=6) as pool:
            futs = [pool.submit(fetch_one_detail, u) for u in need_detail]
            for fut in as_completed(futs):
                u, t, im = fut.result()
                if t:
                    all_products[u]["title"] = t
                if im:
                    all_products[u]["preview_url"] = im
                done += 1
                if done % 30 == 0 or done == len(need_detail):
                    print(f"    Карточек обработано: {done}/{len(need_detail)}")

    result = []
    for u, rec in sorted(all_products.items()):
        if not rec.get("preview_url"):
            continue
        rec["id"] = hashlib.md5(u.encode("utf-8")).hexdigest()[:10]
        result.append(rec)

    os.makedirs(cache_dir, exist_ok=True)
    with open(cache_json, "w", encoding="utf-8", newline="\n") as f:
        json.dump(result, f, ensure_ascii=False, indent=2)
    print(f"Сохранено в кэш каталога ESTET: {len(result)} моделей с превью.")
    return result


# =========================================================================
# ВНУТРЕННИЙ ДЕТЕКТОР ГЕОМЕТРИИ ПОЛОТНА v2 (без наличников, короба и ручек!)
# =========================================================================

def auto_crop_door(pil_img):
    """Убирает однотонные белые/чёрные/серые/прозрачные поля вокруг двери."""
    im = pil_img.convert("RGBA")
    arr = np.array(im)
    h, w, _ = arr.shape
    if w < 30 or h < 30:
        return pil_img.convert("RGB")

    corners = [arr[0, 0], arr[0, w - 1], arr[h - 1, 0], arr[h - 1, w - 1]]
    alpha_cnt = sum(1 for c in corners if c[3] < 24)
    rgb = arr[:, :, :3].astype(np.int16)
    alpha = arr[:, :, 3]

    if alpha_cnt >= 3:
        is_bg = alpha < 24
    else:
        opaque_c = np.array([c[:3] for c in corners if c[3] >= 24], dtype=np.int16)
        bg = np.median(opaque_c, axis=0)
        bg_lum = 0.299 * bg[0] + 0.587 * bg[1] + 0.114 * bg[2]
        bg_sat = int(bg.max() - bg.min())
        diff = np.abs(rgb - bg[None, None, :]).max(axis=2)
        if bg_lum >= 220 and bg_sat <= 20:
            is_bg = (alpha < 24) | (diff <= 14) | (rgb.min(axis=2) >= 248)
        elif bg_lum <= 38 and bg_sat <= 20:
            is_bg = (alpha < 24) | (diff <= 16) | (rgb.max(axis=2) <= 28)
        else:
            is_bg = (alpha < 24) | (rgb.min(axis=2) >= 250) | (rgb.max(axis=2) <= 22)

    row_bg = is_bg.mean(axis=1)
    col_bg = is_bg.mean(axis=0)

    top = 0
    while top < int(h * 0.35) and row_bg[top] > 0.93:
        top += 1
    bot = h - 1
    while bot > int(h * 0.65) and row_bg[bot] > 0.93:
        bot -= 1
    left = 0
    while left < int(w * 0.42) and col_bg[left] > 0.93:
        left += 1
    right = w - 1
    while right > int(w * 0.58) and col_bg[right] > 0.93:
        right -= 1

    cw = right - left + 1
    ch = bot - top + 1
    if cw < w * 0.20 or ch < h * 0.40:
        return pil_img.convert("RGB")
    return pil_img.convert("RGB").crop((left, top, right + 1, bot + 1))


def compute_door_geometry_descriptor(pil_img):
    """
    v2: Строит дескриптор СТРОГО ПО ВНУТРЕННЕМУ ПОЛЮ ПОЛОТНА (x: 16..84%, y: 10..92%),
    полностью отрезая внешний наличник, тень короба и приглушая зону дверной ручки.
    Выделяет фрезеровку, круги, арки, филёнки, молдинги и стёкла независимо от цвета плёнки!
    """
    cropped = auto_crop_door(pil_img)
    cw, ch = cropped.size

    # Строго внутреннее поле полотна — убираем наличники слева/справа (~16%) и сверху (~10%) / снизу (~8%)
    x0 = max(1, int(round(cw * 0.16)))
    x1 = max(x0 + 8, int(round(cw * 0.84)))
    y0 = max(1, int(round(ch * 0.10)))
    y1 = max(y0 + 16, int(round(ch * 0.92)))
    inner = cropped.crop((x0, y0, x1, y1))

    # Сетка 72×144 в оттенках серого
    W, H = 72, 144
    gray_im = inner.convert("L").resize((W, H), Image.LANCZOS)
    g = np.array(gray_im, dtype=np.float32)

    # Локальная нормализация яркости (убирает глобальный цвет плёнки и градиент студийного света)
    blur_bg = np.array(gray_im.filter(ImageFilter.GaussianBlur(radius=7.0)), dtype=np.float32)
    hp = g - blur_bg
    hp_scale = float(np.percentile(np.abs(hp), 96)) + 1e-4
    hp_norm = np.clip(hp / hp_scale, -1.0, 1.0)

    # Градиенты по 4 направлениям:
    # Gx (вертикальные линии), Gy (горизонтальные линии), Gd1 & Gd2 (диагонали: круги, арки, ромбы!)
    gx = (
        -g[:-2, :-2] + g[:-2, 2:]
        - 2.0 * g[1:-1, :-2] + 2.0 * g[1:-1, 2:]
        - g[2:, :-2] + g[2:, 2:]
    )
    gy = (
        -g[:-2, :-2] - 2.0 * g[:-2, 1:-1] - g[:-2, 2:]
        + g[2:, :-2] + 2.0 * g[2:, 1:-1] + g[2:, 2:]
    )
    gd1 = (gx + gy) * 0.7071
    gd2 = (gx - gy) * 0.7071

    abs_gx = np.abs(gx)
    abs_gy = np.abs(gy)
    # Чисто диагональная энергия (высокая на кругах, арках и косых линиях, нулевая на обычных прямоугольниках!)
    diag_only = np.minimum(abs_gx, abs_gy)

    # Маска-вес: приглушаем левую и правую зоны ручки (y: 41..59%, x: края до 18%), чтобы ручка не портила сравнение
    gh, gw = abs_gx.shape
    w_mask = np.ones((gh, gw), dtype=np.float32)
    hy0, hy1 = int(gh * 0.41), int(gh * 0.59)
    hx_w = int(gw * 0.18)
    w_mask[hy0:hy1, :hx_w] = 0.08
    w_mask[hy0:hy1, gw - hx_w:] = 0.08

    abs_gx = abs_gx * w_mask
    abs_gy = abs_gy * w_mask
    diag_only = diag_only * w_mask
    hp_masked = np.abs(hp_norm[1:-1, 1:-1]) * w_mask

    # Подавляем слабый шум текстуры дерева (ниже 22% от p97 внутреннего полотна),
    # оставляя ТОЛЬКО реальные линии фрезеровки, филёнок, молдингов и стёкол!
    def clean_and_pool(arr2d, out_w=20, out_h=40, noise_floor=0.22):
        p = float(np.percentile(arr2d, 97))
        if p < 1.8:
            # Гладкая глухая дверь без выраженной фрезеровки — отдаём слабый ровный сигнал
            return np.zeros(out_w * out_h, dtype=np.float32)
        normed = np.clip((arr2d / p - noise_floor) / (1.0 - noise_floor), 0.0, 1.0)
        im_m = Image.fromarray((normed * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=1.1))
        small = np.array(im_m.resize((out_w, out_h), Image.BILINEAR), dtype=np.float32) / 255.0
        v = small.reshape(-1)
        n = float(np.linalg.norm(v))
        if n < 1e-5:
            return np.zeros_like(v)
        return v / n

    # 1. Пространственные карты (20×40) вертикальных, горизонтальных и диагональных линий фрезеровки
    v_gx = clean_and_pool(abs_gx, 20, 40, noise_floor=0.20)
    v_gy = clean_and_pool(abs_gy, 20, 40, noise_floor=0.20)
    v_diag = clean_and_pool(diag_only, 20, 40, noise_floor=0.24)
    v_hp = clean_and_pool(hp_masked, 16, 32, noise_floor=0.25)

    # 2. 1D-профили по высоте и ширине полотна (отлично разделяют количество филёнок/царг и вертикальных стёкол)
    row_y = abs_gy.mean(axis=1)
    row_y = np.clip(row_y - np.percentile(row_y, 35), 0.0, None)
    rn = float(np.linalg.norm(row_y))
    row_y = (row_y / rn) if rn > 1e-5 else np.zeros_like(row_y)

    col_x = abs_gx.mean(axis=0)
    col_x = np.clip(col_x - np.percentile(col_x, 35), 0.0, None)
    cn = float(np.linalg.norm(col_x))
    col_x = (col_x / cn) if cn > 1e-5 else np.zeros_like(col_x)

    # Флаг "гладкое глухое полотно" (если внутри полотна почти нет фрезеровки)
    inner_energy = float(np.percentile(abs_gx + abs_gy, 95))
    is_smooth_feat = np.array([1.0 if inner_energy < 14.0 else 0.0], dtype=np.float32)

    vec = np.concatenate([
        v_gx * 0.30,
        v_gy * 0.32,
        v_diag * 0.24,
        v_hp * 0.14,
        row_y * 0.14,
        col_x * 0.10,
        is_smooth_feat * 0.12,
    ]).astype(np.float32)
    norm_v = float(np.linalg.norm(vec))
    if norm_v > 1e-6:
        vec /= norm_v

    # Лёгкое превью для HTML-ревьюера
    thumb = cropped.copy()
    thumb.thumbnail((110, 210), Image.LANCZOS)
    buf = io.BytesIO()
    thumb.save(buf, format="JPEG", quality=74, optimize=True)
    b64 = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")

    return vec, b64


def download_estet_thumbs(estet_items, cache_dir):
    thumbs_dir = os.path.join(cache_dir, "thumbs")
    os.makedirs(thumbs_dir, exist_ok=True)
    to_dl = []
    for it in estet_items:
        tp = os.path.join(thumbs_dir, f"{it['id']}.jpg")
        it["thumb_file"] = tp
        if not os.path.isfile(tp) or os.path.getsize(tp) < 400:
            to_dl.append(it)

    if not to_dl:
        print(f"Все {len(estet_items)} миниатюр ESTET уже есть в кэше.")
        return

    print(f"Скачиваю {len(to_dl)} превью моделей ESTET в кэш (8 потоков)...")

    def dl_one(it):
        s = make_session()
        raw = fetch_bytes(s, it["preview_url"], timeout=18, retries=2)
        if not raw:
            return False
        try:
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                rgb = im.convert("RGB")
                rgb.thumbnail((420, 620), Image.LANCZOS)
                rgb.save(it["thumb_file"], format="JPEG", quality=84)
            return True
        except Exception:
            return False

    ok = 0
    done = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(dl_one, it) for it in to_dl]
        for fut in as_completed(futs):
            if fut.result():
                ok += 1
            done += 1
            if done % 40 == 0 or done == len(to_dl):
                print(f"  Загружено миниатюр: {done}/{len(to_dl)} (успешно: {ok})")


def build_review_html(rows, estet_all, out_html_path):
    """Генерирует автономную HTML-страницу v2 с фильтрацией по коллекциям и кнопками Выбрать все / Отменить все."""
    estet_lookup = [
        {
            "id": e["id"],
            "title": e["title"],
            "col": e.get("collection_slug", ""),
            "url": e["url"],
            "b64": e.get("b64", ""),
        }
        for e in estet_all
    ]
    ws_cols = sorted({r["collection"] for r in rows if r.get("collection")})
    payload_json = json.dumps({"rows": rows, "estetAll": estet_lookup, "wsCols": ws_cols}, ensure_ascii=False)

    html_tpl = f"""<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Проверка двойников WestStyle ↔ ESTET (v2)</title>
<style>
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background: #0d1117; color: #e6edf3; }}
  .topbar {{
    position: sticky; top: 0; z-index: 50;
    background: #161b22; border-bottom: 1px solid #30363d;
    padding: 10px 16px; display: flex; flex-direction: column; gap: 8px;
  }}
  .top-row {{
    display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
  }}
  .topbar h1 {{ margin: 0; font-size: 15.5px; color: #f8fafc; margin-right: auto; }}
  .stat-pill {{
    padding: 4px 10px; border-radius: 999px; font-size: 12px; font-weight: 700;
    background: rgba(59,130,246,0.16); border: 1px solid rgba(59,130,246,0.4); color: #93c5fd;
  }}
  .stat-pill.green {{ background: rgba(16,185,129,0.16); border-color: rgba(52,211,153,0.45); color: #34d399; }}
  .btn {{
    padding: 6px 11px; border-radius: 8px; border: 1px solid #30363d;
    background: #21262d; color: #e6edf3; font-size: 12px; font-weight: 700; cursor: pointer;
    white-space: nowrap;
  }}
  .btn:hover {{ border-color: #58a6ff; }}
  .btn.active {{ background: #2563eb; border-color: #3b82f6; color: #fff; }}
  .btn.primary {{ background: #059669; border-color: #34d399; color: #fff; }}
  .btn.primary:hover {{ background: #10b981; }}
  .btn.danger {{ background: rgba(239,68,68,0.15); border-color: rgba(248,113,113,0.45); color: #fca5a5; }}
  .btn.danger:hover {{ background: rgba(239,68,68,0.30); color: #fff; }}
  .search-inp, .col-sel {{
    padding: 6px 10px; border-radius: 8px; border: 1px solid #30363d;
    background: #0d1117; color: #e6edf3; font-size: 12px;
  }}
  .search-inp {{ min-width: 190px; }}
  .list {{ padding: 14px 18px 60px; display: flex; flex-direction: column; gap: 12px; max-width: 1500px; margin: 0 auto; }}
  .row-card {{
    display: grid; grid-template-columns: 225px 1fr; gap: 14px;
    background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 12px;
  }}
  .row-card.confirmed {{ border-color: rgba(52,211,153,0.55); background: rgba(16,185,129,0.05); }}
  .row-card.skipped {{ opacity: 0.5; border-style: dashed; }}
  .ws-col {{ display: flex; flex-direction: column; align-items: center; gap: 6px; border-right: 1px solid #262c36; padding-right: 12px; text-align: center; }}
  .ws-col img {{ height: 180px; width: auto; max-width: 130px; object-fit: contain; border-radius: 6px; background: #fff; padding: 2px; }}
  .ws-title {{ font-weight: 800; font-size: 14px; color: #f8fafc; }}
  .ws-meta {{ font-size: 11.5px; color: #94a3b8; }}
  .cands-wrap {{ display: flex; flex-direction: column; gap: 8px; min-width: 0; }}
  .cands-grid {{ display: grid; grid-template-columns: repeat(auto-fill, minmax(156px, 1fr)); gap: 8px; }}
  .cand {{
    border: 2px solid #262c36; border-radius: 10px; padding: 7px; background: #0d1117;
    display: flex; flex-direction: column; align-items: center; gap: 4px; cursor: pointer;
    transition: all 0.12s ease; text-align: center;
  }}
  .cand:hover {{ border-color: #60a5fa; }}
  .cand.selected {{ border-color: #34d399; background: rgba(16,185,129,0.15); box-shadow: 0 0 0 1px #34d399; }}
  .cand img {{ height: 150px; width: auto; max-width: 112px; object-fit: contain; border-radius: 4px; background: #fff; padding: 2px; }}
  .cand-badges {{ display: flex; flex-wrap: wrap; gap: 4px; justify-content: center; }}
  .cand-score {{ font-size: 10.5px; font-weight: 800; padding: 2px 6px; border-radius: 999px; background: #1f2937; color: #93c5fd; }}
  .cand-score.high {{ background: rgba(16,185,129,0.22); color: #34d399; }}
  .cand-tag {{ font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 999px; background: rgba(245,158,11,0.18); color: #fde68a; }}
  .cand-name {{ font-size: 11.5px; font-weight: 700; color: #e2e8f0; line-height: 1.25; }}
  .cand-col {{ font-size: 10.5px; color: #8b949e; }}
  .cand a {{ font-size: 10.5px; color: #60a5fa; text-decoration: none; }}
  .row-actions {{ display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 2px; }}
  .manual-sel {{
    padding: 5px 8px; border-radius: 7px; border: 1px solid #30363d;
    background: #0d1117; color: #c9d1d9; font-size: 11.5px; max-width: 340px;
  }}
</style>
</head>
<body>
<div class="topbar">
  <div class="top-row">
    <h1>WestStyle ↔ ESTET • Проверка двойников (v2)</h1>
    <span id="statConfirmed" class="stat-pill green">Подтверждено: 0</span>
    <span id="statVisible" class="stat-pill">Показано: 0</span>
    <span id="statTotal" class="stat-pill">Всего: 0</span>
    <button id="btnExport" class="btn primary">💾 Скачать estet_model_map.json</button>
  </div>
  <div class="top-row">
    <button class="btn active" data-flt="all">Все</button>
    <button class="btn" data-flt="review">Не выбрано</button>
    <button class="btn" data-flt="confirmed">Подтверждённые</button>
    <button class="btn" data-flt="skipped">Пропущенные</button>
    <select id="colFilter" class="col-sel">
      <option value="">Все коллекции WestStyle</option>
    </select>
    <input id="searchBox" class="search-inp" type="text" placeholder="Поиск коллекции или модели..." />
    <span style="width:1px;height:20px;background:#30363d;margin:0 2px;"></span>
    <button id="btnSelectAllVisible" class="btn" title="Выбрать кандидата #1 для всех видимых строк">☑ Выбрать все</button>
    <button id="btnClearAll" class="btn danger" title="Снять выбор со всех моделей (или с видимых, если включён фильтр)">☐ Отменить все</button>
    <button id="btnAutoAccept" class="btn" title="Подтвердить видимые с точным кодом или совпадением ≥ 82%">✓ Авто (точные / ≥ 82%)</button>
    <button id="btnSkipVisible" class="btn" title="Пометить все видимые невыбранные как «Нет на ESTET»">✕ Пропустить видимые</button>
  </div>
</div>
<div id="listRoot" class="list"></div>

<script>
const DATA = {payload_json};
const STORE_KEY = 'weststyle_estet_match_map_v2';
const estetById = new Map(DATA.estetAll.map(e => [e.id, e]));

let selections = {{}};
try {{
  const saved = localStorage.getItem(STORE_KEY);
  if (saved) selections = JSON.parse(saved) || {{}};
}} catch (_) {{}}

// Заполняем фильтр коллекций WestStyle
const colSelEl = document.getElementById('colFilter');
for (const c of DATA.wsCols) {{
  const opt = document.createElement('option');
  opt.value = c;
  opt.textContent = c;
  colSelEl.appendChild(opt);
}}

let currentFilter = 'all';
let currentCol = '';
let searchQuery = '';

function saveLocal() {{
  try {{ localStorage.setItem(STORE_KEY, JSON.stringify(selections)); }} catch (_) {{}}
}}

function getVisibleRows() {{
  const q = searchQuery.trim().toLowerCase();
  return DATA.rows.filter(row => {{
    const selId = selections[row.modelId] || '';
    const isSkip = selId === '__SKIP__';
    const isConf = Boolean(selId && !isSkip);
    if (currentFilter === 'confirmed' && !isConf) return false;
    if (currentFilter === 'skipped' && !isSkip) return false;
    if (currentFilter === 'review' && (isConf || isSkip)) return false;
    if (currentCol && row.collection !== currentCol) return false;
    if (q && !`${{row.collection}} ${{row.modelCode}}`.toLowerCase().includes(q)) return false;
    return true;
  }});
}}

function updateStats(visibleCount) {{
  const total = DATA.rows.length;
  let conf = 0;
  for (const r of DATA.rows) {{
    const v = selections[r.modelId];
    if (v && v !== '__SKIP__') conf++;
  }}
  document.getElementById('statConfirmed').textContent = `Подтверждено: ${{conf}}`;
  document.getElementById('statVisible').textContent = `Показано: ${{visibleCount}}`;
  document.getElementById('statTotal').textContent = `Всего: ${{total}}`;
}}

const sortedEstetOpts = DATA.estetAll
  .slice()
  .sort((a, b) => (a.col || '').localeCompare(b.col || '') || (a.title || '').localeCompare(b.title || ''))
  .map(e => `<option value="${{e.id}}">${{e.col ? '[' + e.col + '] ' : ''}}${{e.title}}</option>`)
  .join('');

function renderList() {{
  const visRows = getVisibleRows();
  updateStats(visRows.length);
  const root = document.getElementById('listRoot');
  const frag = document.createDocumentFragment();

  for (const row of visRows) {{
    const selId = selections[row.modelId] || '';
    const isSkip = selId === '__SKIP__';
    const isConf = Boolean(selId && !isSkip);

    const card = document.createElement('div');
    card.className = 'row-card' + (isConf ? ' confirmed' : (isSkip ? ' skipped' : ''));

    const candsToShow = [...row.candidates];
    if (isConf && !candsToShow.some(c => c.estetId === selId)) {{
      const extra = estetById.get(selId);
      if (extra) candsToShow.unshift({{ estetId: extra.id, score: 100, geom: 0, tag: 'Вручную', manual: true }});
    }}

    const candsHtml = candsToShow.map(c => {{
      const e = estetById.get(c.estetId);
      if (!e) return '';
      const active = selId === c.estetId;
      return `
        <div class="cand ${{active ? 'selected' : ''}}" data-mid="${{row.modelId}}" data-eid="${{e.id}}">
          <div class="cand-badges">
            <span class="cand-score ${{c.score >= 80 ? 'high' : ''}}">${{c.manual ? 'Вручную' : (c.score + '%')}}</span>
            ${{c.tag ? `<span class="cand-tag">${{c.tag}}</span>` : ''}}
          </div>
          <img src="${{e.b64}}" alt="${{e.title}}" />
          <div class="cand-name">${{e.title}}</div>
          <div class="cand-col">${{e.col}}</div>
          <a href="${{e.url}}" target="_blank" onclick="event.stopPropagation();">Открыть на ESTET ↗</a>
        </div>
      `;
    }}).join('');

    card.innerHTML = `
      <div class="ws-col">
        ${{row.wsB64 ? `<img src="${{row.wsB64}}" alt="${{row.modelCode}}" />` : '<div style="height:180px;display:flex;align-items:center;color:#64748b;">Нет превью</div>'}}
        <div class="ws-title">${{row.collection}} — ${{row.modelCode}}</div>
        <div class="ws-meta">Не хватает фото: <strong>${{row.needCount}}</strong> плёнок</div>
      </div>
      <div class="cands-wrap">
        <div class="cands-grid">${{candsHtml}}</div>
        <div class="row-actions">
          <select class="manual-sel" data-manual-mid="${{row.modelId}}">
            <option value="">— Выбрать модель ESTET вручную —</option>
            ${{sortedEstetOpts}}
          </select>
          <button class="btn" data-skip-mid="${{row.modelId}}">${{isSkip ? '↺ Вернуть' : '✕ Нет на ESTET'}}</button>
        </div>
      </div>
    `;

    if (isConf) {{
      const ms = card.querySelector('.manual-sel');
      if (ms) ms.value = selId;
    }}
    frag.appendChild(card);
  }}

  root.innerHTML = '';
  root.appendChild(frag);
}}

document.getElementById('listRoot').addEventListener('click', (e) => {{
  const cand = e.target.closest('.cand');
  if (cand) {{
    const mid = cand.dataset.mid;
    const eid = cand.dataset.eid;
    selections[mid] = (selections[mid] === eid) ? '' : eid;
    saveLocal();
    renderList();
    return;
  }}
  const skipBtn = e.target.closest('[data-skip-mid]');
  if (skipBtn) {{
    const mid = skipBtn.dataset.skipMid;
    selections[mid] = (selections[mid] === '__SKIP__') ? '' : '__SKIP__';
    saveLocal();
    renderList();
  }}
}});

document.getElementById('listRoot').addEventListener('change', (e) => {{
  const sel = e.target.closest('[data-manual-mid]');
  if (sel && sel.value) {{
    selections[sel.dataset.manualMid] = sel.value;
    saveLocal();
    renderList();
  }}
}});

document.querySelectorAll('[data-flt]').forEach(btn => {{
  btn.addEventListener('click', () => {{
    currentFilter = btn.dataset.flt;
    document.querySelectorAll('[data-flt]').forEach(b => b.classList.toggle('active', b === btn));
    renderList();
  }});
}});

colSelEl.addEventListener('change', (e) => {{
  currentCol = e.target.value;
  renderList();
}});

document.getElementById('searchBox').addEventListener('input', (e) => {{
  searchQuery = e.target.value;
  renderList();
}});

// ☑ Выбрать все (топ-1 для всех текущих видимых строк)
document.getElementById('btnSelectAllVisible').addEventListener('click', () => {{
  const vis = getVisibleRows();
  for (const row of vis) {{
    if (row.candidates[0]) {{
      selections[row.modelId] = row.candidates[0].estetId;
    }}
  }}
  saveLocal();
  renderList();
}});

// ☐ Отменить все (снимает выбор со всех видимых; если фильтры сброшены — со всех моделей вообще)
document.getElementById('btnClearAll').addEventListener('click', () => {{
  const hasFilter = Boolean(currentCol || searchQuery.trim() || currentFilter !== 'all');
  if (!hasFilter) {{
    selections = {{}};
  }} else {{
    for (const row of getVisibleRows()) {{
      delete selections[row.modelId];
    }}
  }}
  saveLocal();
  renderList();
}});

// ✓ Авто (только точные совпадения кода/коллекции+номера или геометрия >= 82%)
document.getElementById('btnAutoAccept').addEventListener('click', () => {{
  for (const row of getVisibleRows()) {{
    const top = row.candidates[0];
    if (!selections[row.modelId] && top && (top.score >= 82 || top.exact)) {{
      selections[row.modelId] = top.estetId;
    }}
  }}
  saveLocal();
  renderList();
}});

// ✕ Пропустить видимые невыбранные
document.getElementById('btnSkipVisible').addEventListener('click', () => {{
  for (const row of getVisibleRows()) {{
    if (!selections[row.modelId]) {{
      selections[row.modelId] = '__SKIP__';
    }}
  }}
  saveLocal();
  renderList();
}});

document.getElementById('btnExport').addEventListener('click', () => {{
  const out = {{
    updatedAt: new Date().toISOString(),
    matchedCount: 0,
    models: {{}}
  }};
  for (const row of DATA.rows) {{
    const eid = selections[row.modelId];
    if (!eid || eid === '__SKIP__') continue;
    const e = estetById.get(eid);
    if (!e) continue;
    out.models[row.modelId] = {{
      collection: row.collection,
      modelCode: row.modelCode,
      estetId: e.id,
      estetTitle: e.title,
      estetCollection: e.col,
      estetUrl: e.url
    }};
    out.matchedCount++;
  }}
  const blob = new Blob([JSON.stringify(out, null, 2)], {{ type: 'application/json;charset=utf-8' }});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'estet_model_map.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}});

renderList();
</script>
</body>
</html>
"""
    with open(out_html_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(html_tpl)


def main():
    parser = argparse.ArgumentParser(description="Шаг 2 (v2): Поиск двойников WestStyle ↔ ESTET по внутренней геометрии полотна")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help=f"Адрес сайта ESTET (по умолчанию {DEFAULT_BASE_URL})")
    parser.add_argument("--rematch", action="store_true", help="Не пересканировать сайт, использовать кэш .estet_cache/")
    parser.add_argument("--refresh-catalog", action="store_true", help="Принудительно пересканировать каталог ESTET")
    parser.add_argument("--top-k", type=int, default=6, help="Сколько лучших кандидатов показывать на модель (по умолчанию 6)")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "estet_missing_matrix.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    matrix_path = os.path.join(repo_root, "estet_missing_matrix.json")
    if not os.path.isfile(matrix_path):
        print(f"[!] Не найден {matrix_path}. Сначала запусти: python estet_audit_gaps.py")
        sys.exit(1)

    matrix = json.load(open(matrix_path, encoding="utf-8"))
    ws_models = [m for m in (matrix.get("models") or []) if m.get("needFromEstet")]
    print("=== ШАГ 2 (v2): ПОИСК ДВОЙНИКОВ WESTSTYLE ↔ ESTET ===")
    print(f"Моделей WestStyle, которым нужны фото: {len(ws_models)}")

    cache_dir = os.path.join(repo_root, ".estet_cache")
    os.makedirs(cache_dir, exist_ok=True)

    estet_items = crawl_estet_catalog(
        args.base_url,
        cache_dir,
        force_refresh=bool(args.refresh_catalog and not args.rematch),
        use_cache_only=bool(args.rematch),
    )
    if not estet_items:
        print("[!] Каталог ESTET не найден. Запусти без --rematch для первичного сканирования.")
        sys.exit(1)

    if not args.rematch:
        download_estet_thumbs(estet_items, cache_dir)

    print("Вычисляю ВНУТРЕННИЕ геометрические сигнатуры дверей ESTET (без наличников и ручек)...")
    estet_valid = []
    estet_vecs = []
    estet_meta = []

    for it in estet_items:
        tp = it.get("thumb_file") or os.path.join(cache_dir, "thumbs", f"{it['id']}.jpg")
        if not os.path.isfile(tp):
            continue
        try:
            with Image.open(tp) as im:
                vec, b64 = compute_door_geometry_descriptor(im)
            it["b64"] = b64
            estet_valid.append(it)
            estet_vecs.append(vec)
            e_code = extract_clean_code(it.get("title", ""))
            e_num, e_fl = extract_model_num_and_fl(it.get("title", "") + " " + it.get("url", ""))
            e_col = norm_key(it.get("collection_slug", ""))
            estet_meta.append((e_code, e_num, e_fl, e_col, it.get("collection_slug", "").lower()))
        except Exception:
            continue

    if not estet_valid:
        print("[!] Нет загруженных миниатюр ESTET в .estet_cache/thumbs/.")
        sys.exit(1)

    E_mat = np.stack(estet_vecs, axis=0)
    print(f"Готово сигнатур ESTET: {len(estet_valid)} (размерность: {E_mat.shape[1]})")

    # Считаем дескрипторы всех моделей WestStyle
    print("Анализирую внутреннюю геометрию моделей WestStyle...")
    ws_prepared = []
    for wm in ws_models:
        base_rel = str(wm.get("basePhoto") or "").replace("\\", "/").lstrip("./")
        base_abs = os.path.join(repo_root, base_rel) if base_rel else ""
        w_vec = None
        ws_b64 = ""
        if base_abs and os.path.isfile(base_abs):
            try:
                with Image.open(base_abs) as im:
                    w_vec, ws_b64 = compute_door_geometry_descriptor(im)
            except Exception as ex:
                print(f"  [!] Не удалось обработать {wm.get('modelCode')}: {ex}")
        w_col_k = norm_key(wm.get("collection", ""))
        w_code = extract_clean_code(wm.get("modelCode", ""))
        w_num, w_fl = extract_model_num_and_fl(wm.get("modelCode", ""))
        ws_prepared.append({
            "wm": wm,
            "vec": w_vec,
            "b64": ws_b64,
            "col_k": w_col_k,
            "code": w_code,
            "num": w_num,
            "fl": w_fl,
        })

    # Проход 1: автоопределение родственных коллекций (WestStyle collection -> ESTET collection_slug)
    # на базе известных пар + большинства голосов по внутренней геометрии и совпадению кодов/номеров
    col_votes = defaultdict(lambda: defaultdict(float))
    for item in ws_prepared:
        if item["vec"] is None:
            continue
        sims = E_mat @ item["vec"]
        w_col = item["col_k"]
        w_code = item["code"]
        w_num = item["num"]
        top_raw = np.argsort(-sims)[:5]
        for rank, idx_e in enumerate(top_raw):
            sim_v = float(sims[idx_e])
            e_code, e_num, e_fl, e_col_k, e_slug = estet_meta[int(idx_e)]
            weight = max(0.0, sim_v) * (1.0 / (rank + 1))
            if w_code and e_code and len(w_code) >= 3 and w_code == e_code:
                weight += 1.8
            elif w_num and e_num and w_num == e_num and sim_v > 0.35:
                weight += 0.55
            col_votes[w_col][e_slug] += weight

    inferred_col_map = {}
    for w_col, slug_scores in col_votes.items():
        hints = set(KNOWN_COLLECTION_HINTS.get(w_col, ()))
        # Выбираем топ-1 slug, если у него заметный отрыв или он в KNOWN_COLLECTION_HINTS
        ranked = sorted(slug_scores.items(), key=lambda x: -x[1])
        allowed = set(hints)
        if ranked:
            top_slug, top_val = ranked[0]
            if top_val >= 1.2:
                allowed.add(top_slug)
        if allowed:
            inferred_col_map[w_col] = allowed

    print("Определённые связки коллекций WestStyle → ESTET:")
    for wk, esets in sorted(inferred_col_map.items()):
        print(f"  • {wk:16s} → {', '.join(sorted(esets))}")

    # Проход 2: итоговый гибридный скоринг (внутренняя геометрия + точный код + связка коллекция+номер)
    review_rows = []
    candidates_json = []
    strong_cnt = 0

    for item in ws_prepared:
        wm = item["wm"]
        top_cands = []
        if item["vec"] is not None:
            sims = E_mat @ item["vec"]
            w_col = item["col_k"]
            w_code = item["code"]
            w_num = item["num"]
            w_fl = item["fl"]
            mapped_slugs = inferred_col_map.get(w_col, set())

            scored_list = []
            for idx_e in range(len(estet_valid)):
                geom_sim = float(sims[idx_e])  # [0..1]
                e_code, e_num, e_fl, e_col_k, e_slug = estet_meta[idx_e]

                bonus = 0.0
                tag = ""
                is_exact = False

                # Штраф за несовпадение FL / не-FL
                if w_fl != e_fl:
                    bonus -= 0.14

                same_col = (e_slug in mapped_slugs) or (w_col and e_col_k and (w_col == e_col_k))
                same_num = bool(w_num and e_num and w_num == e_num)
                code_exact = bool(w_code and e_code and len(w_code) >= 3 and w_code == e_code and w_fl == e_fl)

                if code_exact and geom_sim >= 0.28:
                    bonus += 0.34
                    tag = "Точный код"
                    is_exact = True
                elif same_col and same_num and w_fl == e_fl and geom_sim >= 0.28:
                    bonus += 0.28
                    tag = "Коллекция + №"
                    is_exact = True
                elif same_col:
                    bonus += 0.08
                    tag = "Та же коллекция"
                elif same_num and geom_sim >= 0.45:
                    bonus += 0.04

                total_score = geom_sim + bonus
                scored_list.append((total_score, geom_sim, idx_e, tag, is_exact))

            scored_list.sort(key=lambda x: -x[0])
            for tot_sc, g_sim, idx_e, tag, is_exact in scored_list[: max(1, args.top_k)]:
                # Честный процент: отражает реальную геометрию + бонус точного совпадения, без фальшивых 100% на левых дверях
                pct = int(round(max(0.0, min(1.0, g_sim * 0.88 + (0.12 if is_exact else 0.0))) * 100))
                if is_exact and g_sim >= 0.50:
                    pct = max(pct, 88)
                e_it = estet_valid[idx_e]
                top_cands.append({
                    "estetId": e_it["id"],
                    "estetTitle": e_it["title"],
                    "estetCollection": e_it.get("collection_slug", ""),
                    "estetUrl": e_it["url"],
                    "score": pct,
                    "geom": int(round(max(0.0, min(1.0, g_sim)) * 100)),
                    "tag": tag,
                    "exact": is_exact,
                })
            if top_cands and (top_cands[0]["score"] >= 82 or top_cands[0]["exact"]):
                strong_cnt += 1

        review_rows.append({
            "collection": wm.get("collection", ""),
            "modelId": wm.get("modelId", ""),
            "modelCode": wm.get("modelCode", ""),
            "needCount": len(wm.get("needFromEstet") or []),
            "wsB64": item["b64"],
            "candidates": [
                {
                    "estetId": c["estetId"],
                    "score": c["score"],
                    "geom": c["geom"],
                    "tag": c["tag"],
                    "exact": c["exact"],
                }
                for c in top_cands
            ],
        })
        candidates_json.append({
            "collection": wm.get("collection", ""),
            "modelId": wm.get("modelId", ""),
            "modelCode": wm.get("modelCode", ""),
            "needCount": len(wm.get("needFromEstet") or []),
            "candidates": top_cands,
        })

    out_cand = os.path.join(repo_root, "estet_candidates.json")
    with open(out_cand, "w", encoding="utf-8", newline="\n") as f:
        json.dump(candidates_json, f, ensure_ascii=False, indent=2)

    out_html = os.path.join(repo_root, "estet_match_review.html")
    build_review_html(review_rows, estet_valid, out_html)

    print("\n=== ГОТОВО (v2) ===")
    print(f"  Сопоставлено моделей WestStyle:         {len(review_rows)}")
    print(f"  Точных/уверенных совпадений (≥ 82%):    {strong_cnt}")
    print(f"  Таблица кандидатов:                     {out_cand}")
    print(f"  Страница визуальной проверки:           {out_html}")
    print("\nОткрой estet_match_review.html в Chrome (перезагрузи Ctrl+F5): теперь при старте ничего не выбрано,")
    print("есть фильтр по коллекциям и кнопки «☑ Выбрать все» / «☐ Отменить все» / «✓ Авто».")


if __name__ == "__main__":
    main()
