#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Полностью автономный Python-парсер HD-фотографий алюминиевых дверей и перегородок
с официального сайта WestStyle (tyumen.weststyledoors.ru).

Читает встроенные JSON-конфигураторы (const offersImages + const configurator)
прямо из HTML-страниц — без браузера, без Tampermonkey, без Selenium.

Запуск (из корня папки сайта):
    python parse_weststyle_alu_hd.py

Дополнительные режимы:
    # Парсить конкретный раздел или карточку по ссылке:
    python parse_weststyle_alu_hd.py --url "https://tyumen.weststyledoors.ru/catalog/peregorodki-weststyle/razdvizhnye-alyuminievye-peregorodki-interiolin/"

    # Проверить разбор локально сохранённого HTML (без скачивания):
    python parse_weststyle_alu_hd.py --html "page.html" --dry-run

    # Скачать фото и из слайдера (доп. ракурсы каждой комбинации):
    python parse_weststyle_alu_hd.py --with-slider

Результат:
    - images/alu/hd/<system>/<model>_<md5>.webp  (оптимизированные HD-фото без дублей)
    - alu_hd_index.json                          (индекс с тегами Открывание/Профиль/Стекло/Плёнка для app.js)
"""

import argparse
import hashlib
import io
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urljoin, urlparse

try:
    import requests
except ImportError:
    print("Установите requests: pip install requests pillow")
    sys.exit(1)

try:
    from PIL import Image
except ImportError:
    print("Установите Pillow: pip install pillow")
    sys.exit(1)

BASE_URL = "https://tyumen.weststyledoors.ru"

# Корневые разделы каталога, из которых скрипт сам находит все нужные подразделы
DISCOVERY_ROOTS = [
    "/catalog/peregorodki-weststyle/",
    "/catalog/mezhkomnatnye-dveri-weststyle/",
]

# Запасные прямые пути (на случай если в меню ссылка скрыта)
FALLBACK_SECTIONS = [
    "/catalog/mezhkomnatnye-dveri-weststyle/alyuminievye-dveri-slim-door/",
    "/catalog/mezhkomnatnye-dveri-weststyle/dveri-slim-door/",
    "/catalog/peregorodki-weststyle/razdvizhnye-alyuminievye-peregorodki-interiolin/",
    "/catalog/peregorodki-weststyle/raspashnye-alyuminievye-peregorodki-slim-p-d/",
    "/catalog/peregorodki-weststyle/razdvizhnye-alyuminievye-peregorodki-slim/",
    "/catalog/peregorodki-weststyle/skladnaya-sistema-slim-p-d-book/",
    "/catalog/peregorodki-weststyle/peregorodki/",
]

OUT_IMG_DIR = os.path.join("img", "WestStyleAlu", "HD")
OUT_INDEX_PATH = "alu_hd_index.json"
MAX_DIM = 1280
WEBP_QUALITY = 90
TIMEOUT = 25

SESSION = requests.Session()
SESSION.headers.update({
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
})


def fetch_html(url, retries=3):
    for attempt in range(retries):
        try:
            r = SESSION.get(url, timeout=TIMEOUT, allow_redirects=True)
            if r.status_code == 200:
                r.encoding = "utf-8"
                return r.text, r.url
            if r.status_code in (404, 410):
                return "", r.url
            print(f"  [HTTP {r.status_code}] {url}")
        except Exception as e:
            if attempt == retries - 1:
                print(f"  [!] Ошибка сети ({url}): {e}")
        time.sleep(0.7 * (attempt + 1))
    return "", url


def extract_js_json_object(html, var_name):
    """Точно извлекает JSON-объект из `const <var_name> = {...}` через json.JSONDecoder."""
    m = re.search(rf'\b(?:const|let|var)\s+{re.escape(var_name)}\s*=\s*(\{{)', html)
    if not m:
        return None
    start = m.start(1)
    dec = json.JSONDecoder()
    try:
        obj, _ = dec.raw_decode(html, start)
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def clean_text(s):
    s = re.sub(r"<[^>]+>", " ", str(s or ""))
    return re.sub(r"\s+", " ", s).strip()


def extract_title_and_breadcrumbs(html):
    h1_m = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.I | re.S)
    title = clean_text(h1_m.group(1)) if h1_m else ""
    bc_items = re.findall(r'class=["\']navigation__link["\'][^>]*>(.*?)</(?:a|span)>', html, re.I | re.S)
    breadcrumbs = " > ".join(clean_text(x) for x in bc_items if clean_text(x))
    return title, breadcrumbs


def detect_system_and_model(title, breadcrumbs, url_path):
    full = f"{breadcrumbs} {title} {url_path}".lower()

    if re.search(r"interiolin.*evo|evolution", full):
        sys_key = "interiolin_evo"
    elif "interiolin" in full:
        sys_key = "interiolin"
    elif re.search(r"book|складн", full):
        sys_key = "slim_book"
    elif re.search(r"slim[\s_-]*p[\s&_-]*d|распашн.*перегородк", full):
        sys_key = "slim_pd"
    elif re.search(r"split|раздвижн.*slim|razdvizhn.*slim", full):
        sys_key = "slim_split"
    elif re.search(r"slim[\s_-]*door|алюмини.*двер|alyumin.*dver", full):
        sys_key = "slim_door"
    elif re.search(r"перегородк|peregorodk", full):
        sys_key = "partitions_pvc"
    else:
        sys_key = "slim_door"

    model_key = ""
    if sys_key in ("interiolin", "interiolin_evo"):
        model_key = "interiolin_1"
    elif sys_key == "partitions_pvc":
        mp = re.search(r"(?:перегородк[аи]\s*)?п[\s_-]*(\d+)", title, re.I)
        if not mp:
            mp = re.search(r"peregorodka[-_]?p[-_]?(\d+)", url_path, re.I)
        model_key = f"P{mp.group(1)}" if mp else re.sub(r"[^a-zA-Z0-9_-]+", "_", url_path.strip("/").split("/")[-1])[:24]
    else:
        combined = f"{title} {url_path}"
        for pat in [
            r"slim[\s_-]*(?:door|p[\s&_-]*d|pd|book|split)?[\s_-]*(\d{1,2})\b",
            r"book[\s_-]*(\d{1,2})\b",
            r"[-_/](\d{1,2})/?$",
        ]:
            mm = re.search(pat, combined, re.I)
            if mm:
                n = int(mm.group(1))
                if 1 <= n <= 21:
                    model_key = str(n)
                    break

    return sys_key, (model_key or "1")


def classify_prop_role(prop_name):
    low = prop_name.lower()
    if any(k in low for k in ("открыван", "исполнен", "систем")):
        return "opening"
    if any(k in low for k in ("профил", "алюмин")):
        return "profileColor"
    if any(k in low for k in ("стекл", "остекл")):
        return "glass"
    if "ручк" in low:
        return "handle"
    if any(k in low for k in ("высот", "ширин", "размер", "толщин")):
        return "size"
    if any(k in low for k in ("цвет", "пленк", "покрыт", "отделк")):
        return "film"
    return "other"


def parse_product_html(html, page_url, base_origin=BASE_URL, include_slider=False):
    """Разбирает HTML карточки товара WestStyle и возвращает список уникальных визуальных комбинаций."""
    title, breadcrumbs = extract_title_and_breadcrumbs(html)
    url_path = urlparse(page_url).path
    sys_key, model_key = detect_system_and_model(title, breadcrumbs, url_path)

    offers = extract_js_json_object(html, "offersImages")
    config = extract_js_json_object(html, "configurator")

    variants = []
    seen_combos = set()

    if offers and config:
        # Готовим словарь prop_id -> (role, {val_id: readable_name})
        prop_meta = {}
        for pid, pdata in config.items():
            if not isinstance(pdata, dict):
                continue
            pname = clean_text(pdata.get("NAME", ""))
            role = classify_prop_role(pname)
            items_map = {}
            raw_items = pdata.get("ITEMS", {})
            if isinstance(raw_items, dict):
                for vid, vdata in raw_items.items():
                    if isinstance(vdata, dict):
                        items_map[str(vid)] = clean_text(vdata.get("NAME", str(vid)))
            prop_meta[str(pid)] = (role, pname, items_map)

        for oid, odata in offers.items():
            if not isinstance(odata, dict):
                continue
            pic = odata.get("PREVIEW_PICTURE") or ""
            if not pic:
                continue
            pic_url = urljoin(base_origin, pic.replace("\\/", "/"))

            rec = {"opening": "", "profileColor": "", "glass": "", "film": "", "handle": ""}
            raw_props = odata.get("PROPERTIES") or {}
            if isinstance(raw_props, dict):
                for pid, vid in raw_props.items():
                    role, _, items_map = prop_meta.get(str(pid), ("other", "", {}))
                    val_name = items_map.get(str(vid), str(vid))
                    if role in rec and val_name:
                        rec[role] = val_name

            # Дедупликация по визуальным характеристикам (размеры высоты/ширины не плодят дубли)
            combo_key = (rec["opening"], rec["profileColor"], rec["glass"], rec["film"], rec["handle"])
            if combo_key in seen_combos:
                continue
            seen_combos.add(combo_key)

            slider_urls = []
            if include_slider and isinstance(odata.get("PREVIEW_SLIDER"), list):
                for su in odata["PREVIEW_SLIDER"]:
                    if su:
                        slider_urls.append(urljoin(base_origin, str(su).replace("\\/", "/")))

            variants.append({
                "offerId": str(oid),
                "imageUrl": pic_url,
                "sliderUrls": slider_urls,
                **rec,
            })

    # Доп. ракурсы из галереи под главным фото (интерьерные фото)
    gallery_urls = []
    for m in re.finditer(r'class=["\'][^"\']*\bslide\b[^"\']*["\'][^>]*data-src=["\']([^"\']+)["\']', html, re.I):
        u = urljoin(base_origin, m.group(1).strip())
        if "/upload/" in u.lower() and u not in gallery_urls:
            gallery_urls.append(u)

    # Если на карточке не было offersImages — берём главное фото #product-image и галерею
    if not variants:
        m_main = re.search(r'id=["\']product-image["\'][^>]*src=["\']([^"\']+)["\']', html, re.I)
        if m_main and "/upload/" in m_main.group(1).lower():
            variants.append({
                "offerId": "",
                "imageUrl": urljoin(base_origin, m_main.group(1)),
                "sliderUrls": [],
                "opening": "",
                "profileColor": "",
                "glass": "",
                "film": "",
                "handle": "",
            })
        elif gallery_urls:
            variants.append({
                "offerId": "",
                "imageUrl": gallery_urls[0],
                "sliderUrls": [],
                "opening": "",
                "profileColor": "",
                "glass": "",
                "film": "",
                "handle": "",
            })

    return {
        "system": sys_key,
        "modelKey": model_key,
        "title": title or f"{sys_key} {model_key}",
        "breadcrumbs": breadcrumbs,
        "url": page_url,
        "totalOffersRaw": len(offers) if isinstance(offers, dict) else 0,
        "variants": variants,
        "galleryUrls": gallery_urls,
    }


def is_alu_or_partition_section(url_path, anchor_text=""):
    low = f"{url_path} {anchor_text}".lower()
    if any(k in low for k in ("slim", "interiolin", "alyumin", "алюмин", "peregorodk", "перегородк", "book")):
        # Исключаем нецелевые разделы (плинтусы, фурнитуру, скрытые двери)
        if any(bad in low for bad in ("plintus", "furnitur", "skrytye", "vkhodnye", "stenovye", "reyki", "mirrors", "tumbi")):
            return False
        return True
    return False


def discover_sections(base_url):
    """Автоматически находит все актуальные разделы перегородок и алюминиевых дверей на сайте."""
    found = []
    seen = set()

    def add_sec(u):
        p = urlparse(u).path.rstrip("/") + "/"
        full = urljoin(base_url, p)
        if full not in seen:
            seen.add(full)
            found.append(full)

    for root in DISCOVERY_ROOTS:
        root_url = urljoin(base_url, root)
        print(f"Сканирую корневой раздел: {root_url}")
        html, final_url = fetch_html(root_url)
        if not html:
            continue
        root_path = urlparse(final_url).path.rstrip("/") + "/"
        for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.I | re.S):
            href = m.group(1).split("#")[0].split("?")[0]
            txt = clean_text(m.group(2))
            full = urljoin(final_url, href)
            if urlparse(full).netloc != urlparse(final_url).netloc:
                continue
            p = urlparse(full).path.rstrip("/") + "/"
            if p.startswith(root_path) and p != root_path:
                tail = p[len(root_path):].strip("/")
                # Подразделы каталога лежат на 1 уровень глубже корня
                if tail and "/" not in tail and not tail.startswith("filter"):
                    if is_alu_or_partition_section(p, txt):
                        add_sec(full)

    # Добавляем запасные пути, если какие-то не попались на корневой странице
    for fb in FALLBACK_SECTIONS:
        add_sec(urljoin(base_url, fb))

    return found


def extract_product_links_from_section(section_url):
    """Собирает все карточки товаров внутри раздела (включая пагинацию PAGEN_*)."""
    html, final_url = fetch_html(section_url)
    if not html:
        return []

    # Если сам URL оказался уже карточкой товара (содержит offersImages)
    if "const offersImages" in html or 'class="collection-product"' in html:
        return [final_url]

    sec_path = urlparse(final_url).path.rstrip("/") + "/"
    links = set()

    def scan(page_html):
        # 1. Прямые ссылки карточек WestStyle: <a href="..." class="to_offer">
        for m in re.finditer(r'<a\b[^>]*href=["\']([^"\']+)["\'][^>]*class=["\'][^"\']*to_offer[^"\']*["\']', page_html, re.I):
            u = urljoin(final_url, m.group(1).split("#")[0].split("?")[0]).rstrip("/") + "/"
            if urlparse(u).path.startswith("/catalog/"):
                links.add(u)
        for m in re.finditer(r'<a\b[^>]*class=["\'][^"\']*to_offer[^"\']*["\'][^>]*href=["\']([^"\']+)["\']', page_html, re.I):
            u = urljoin(final_url, m.group(1).split("#")[0].split("?")[0]).rstrip("/") + "/"
            if urlparse(u).path.startswith("/catalog/"):
                links.add(u)

        # 2. Запасной вариант: любые дочерние ссылки внутри текущего раздела
        if not links:
            for m in re.finditer(r'href=["\']([^"\']+)["\']', page_html, re.I):
                href = m.group(1).split("#")[0].split("?")[0]
                full = urljoin(final_url, href)
                if urlparse(full).netloc != urlparse(final_url).netloc:
                    continue
                p = urlparse(full).path.rstrip("/") + "/"
                if p.startswith(sec_path) and p != sec_path:
                    tail = p[len(sec_path):].strip("/")
                    if tail and "/" not in tail and not tail.startswith("filter"):
                        links.add(full.rstrip("/") + "/")

    scan(html)

    # Проверяем пагинацию (?PAGEN_1=2, 3, ...)
    mp = re.search(r"(PAGEN_\d+)=(\d+)", html)
    if mp:
        p_param = mp.group(1)
        p_nums = sorted({int(x) for x in re.findall(rf"{re.escape(p_param)}=(\d+)", html)})
        for pn in p_nums:
            if pn <= 1:
                continue
            sep = "&" if "?" in final_url else "?"
            p_html, _ = fetch_html(f"{final_url}{sep}{p_param}={pn}")
            if p_html:
                scan(p_html)

    return sorted(links)


def download_webp_cached(img_url, sys_key, model_key, referer=""):
    """Скачивает изображение, конвертирует в WebP с дедупликацией по MD5."""
    headers = {"Referer": referer} if referer else {}
    for attempt in range(3):
        try:
            r = SESSION.get(img_url, headers=headers, timeout=TIMEOUT)
            if r.status_code != 200 or len(r.content) < 2000:
                time.sleep(0.4)
                continue
            md5 = hashlib.md5(r.content).hexdigest()[:10]
            safe_sys = re.sub(r"[^a-z0-9_]+", "_", sys_key.lower())
            safe_mod = re.sub(r"[^a-zA-Z0-9_-]+", "_", str(model_key))
            fname = f"{safe_mod}_{md5}.webp"
            dest_dir = os.path.join(OUT_IMG_DIR, safe_sys)
            dest_path = os.path.join(dest_dir, fname)
            rel_path = f"img/WestStyleAlu/HD/{safe_sys}/{fname}"

            if os.path.exists(dest_path):
                with Image.open(dest_path) as ex:
                    return {"path": rel_path, "width": ex.size[0], "height": ex.size[1], "sourceUrl": img_url}

            im = Image.open(io.BytesIO(r.content))
            w, h = im.size
            if min(w, h) < 160:
                return None
            if im.mode not in ("RGB", "RGBA"):
                im = im.convert("RGBA" if "A" in im.getbands() else "RGB")
            if max(w, h) > MAX_DIM:
                sc = MAX_DIM / float(max(w, h))
                im = im.resize((max(1, int(round(w * sc))), max(1, int(round(h * sc)))), Image.LANCZOS)
            os.makedirs(dest_dir, exist_ok=True)
            im.save(dest_path, format="WEBP", quality=WEBP_QUALITY, method=4)
            return {"path": rel_path, "width": im.size[0], "height": im.size[1], "sourceUrl": img_url}
        except Exception:
            time.sleep(0.5 * (attempt + 1))
    return None


def main():
    parser = argparse.ArgumentParser(description="Парсер HD-фото и конфигураций WestStyle Alumin Technology")
    parser.add_argument("--url", action="append", help="Парсить конкретный URL (раздел или карточку). Можно указать несколько раз.")
    parser.add_argument("--html", help="Разобрать локально сохранённый HTML-файл карточки")
    parser.add_argument("--base-url", default=BASE_URL, help=f"Базовый домен (по умолчанию {BASE_URL})")
    parser.add_argument("--with-slider", action="store_true", help="Также скачивать доп. фото из слайдера каждого оффера")
    parser.add_argument("--include-pvc", action="store_true", help="Также скачивать перегородки П1–П... в плёнках")
    parser.add_argument("--dry-run", action="store_true", help="Только разобрать HTML и показать статистику без скачивания картинок")
    args = parser.parse_args()

    print("=== Парсер WestStyle Alumin Technology (offersImages + configurator) ===")

    parsed_cards = []

    if args.html:
        with open(args.html, "r", encoding="utf-8", errors="ignore") as f:
            raw_html = f.read()
        m_saved = re.search(r"saved from url=\(\d+\)(https?://[^\s>]+)", raw_html)
        src_url = m_saved.group(1) if m_saved else args.base_url
        origin = f"{urlparse(src_url).scheme}://{urlparse(src_url).netloc}"
        card = parse_product_html(raw_html, src_url, base_origin=origin, include_slider=args.with_slider)
        parsed_cards.append(card)
        print(f"[HTML] {card['system']} #{card['modelKey']} — {card['title']}")
        print(f"       Офферов в HTML: {card['totalOffersRaw']} -> уникальных визуальных комбинаций: {len(card['variants'])}, галерея: {len(card['galleryUrls'])}")
    else:
        target_urls = args.url if args.url else discover_sections(args.base_url)
        print(f"Разделов к проверке: {len(target_urls)}")

        card_urls = []
        seen_cards = set()
        for sec_u in target_urls:
            found = extract_product_links_from_section(sec_u)
            new_cnt = 0
            for cu in found:
                if cu not in seen_cards:
                    seen_cards.add(cu)
                    card_urls.append(cu)
                    new_cnt += 1
            if found:
                print(f"  ✓ {sec_u} -> карточек: {len(found)} (новых: {new_cnt})")

        print(f"\nВсего уникальных карточек к разбору: {len(card_urls)}")
        if not card_urls:
            print("[!] Карточки не найдены. Проверьте доступ к tyumen.weststyledoors.ru или передайте ссылку через --url")
            sys.exit(1)

        for idx, cu in enumerate(card_urls, 1):
            html, final_u = fetch_html(cu)
            if not html:
                continue
            origin = f"{urlparse(final_u).scheme}://{urlparse(final_u).netloc}"
            card = parse_product_html(html, final_u, base_origin=origin, include_slider=args.with_slider)
            if card["system"] == "partitions_pvc" and not args.include_pvc and not args.url:
                continue
            parsed_cards.append(card)
            print(f"  [{idx}/{len(card_urls)}] {card['system']} #{card['modelKey']} ({card['title'][:42]}): {len(card['variants'])} комб. (из {card['totalOffersRaw']} офферов)")

    if args.dry_run:
        print("\n[DRY-RUN] Скачивание пропущено. Примеры первых 5 комбинаций:")
        for card in parsed_cards[:3]:
            for v in card["variants"][:5]:
                print(f"  • {v['opening']} | {v['profileColor']} | {v['glass']} | {v['film']} -> {v['imageUrl']}")
        return

    # Собираем все уникальные URL картинок для многопоточной загрузки
    url_jobs = {}
    for card in parsed_cards:
        sk, mk, ref = card["system"], card["modelKey"], card["url"]
        for v in card["variants"]:
            u = v["imageUrl"]
            if u and u not in url_jobs:
                url_jobs[u] = (sk, mk, ref)
            for su in v.get("sliderUrls", []):
                if su and su not in url_jobs:
                    url_jobs[su] = (sk, mk, ref)
        for gu in card.get("galleryUrls", []):
            if gu and gu not in url_jobs:
                url_jobs[gu] = (sk, mk, ref)

    print(f"\nУникальных HD-изображений к скачиванию: {len(url_jobs)} (8 потоков)...")
    downloaded = {}
    ok_cnt = 0
    fail_cnt = 0

    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {
            pool.submit(download_webp_cached, u, sk, mk, ref): u
            for u, (sk, mk, ref) in url_jobs.items()
        }
        for fut in as_completed(futs):
            u = futs[fut]
            res = fut.result()
            if res:
                downloaded[u] = res
                ok_cnt += 1
            else:
                fail_cnt += 1
            done_n = ok_cnt + fail_cnt
            if done_n % 25 == 0 or done_n == len(url_jobs):
                print(f"  Загружено: {done_n}/{len(url_jobs)} (успешно: {ok_cnt}, пропущено: {fail_cnt})")

    # Объединяем с существующим alu_hd_index.json (если уже был)
    index_data = {
        "updatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
        "source": args.base_url,
        "systems": {},
    }
    if os.path.exists(OUT_INDEX_PATH):
        try:
            with open(OUT_INDEX_PATH, "r", encoding="utf-8") as f:
                old_idx = json.load(f)
                if isinstance(old_idx, dict) and isinstance(old_idx.get("systems"), dict):
                    index_data["systems"] = old_idx["systems"]
        except Exception:
            pass

    for card in parsed_cards:
        sk = card["system"]
        mk = card["modelKey"]
        sys_bucket = index_data["systems"].setdefault(sk, {})
        mod_entry = sys_bucket.setdefault(mk, {
            "title": card["title"],
            "url": card["url"],
            "images": [],
        })
        existing_sigs = {
            (x.get("path"), x.get("opening", ""), x.get("profileColor", ""), x.get("glass", ""), x.get("film", ""))
            for x in mod_entry["images"]
        }
        existing_paths = {x.get("path") for x in mod_entry["images"]}

        for v in card["variants"]:
            dl = downloaded.get(v["imageUrl"])
            if not dl:
                continue
            rec = {
                "path": dl["path"],
                "width": dl["width"],
                "height": dl["height"],
                "opening": v.get("opening", ""),
                "profileColor": v.get("profileColor", ""),
                "glass": v.get("glass", ""),
                "film": v.get("film", ""),
                "handle": v.get("handle", ""),
                "sourceUrl": v["imageUrl"],
            }
            sig = (rec["path"], rec["opening"], rec["profileColor"], rec["glass"], rec["film"])
            if sig not in existing_sigs:
                mod_entry["images"].append(rec)
                existing_sigs.add(sig)
                existing_paths.add(rec["path"])

        for gu in card.get("galleryUrls", []):
            dl = downloaded.get(gu)
            if not dl or dl["path"] in existing_paths:
                continue
            mod_entry["images"].append({
                "path": dl["path"],
                "width": dl["width"],
                "height": dl["height"],
                "opening": "",
                "profileColor": "",
                "glass": "",
                "film": "",
                "handle": "",
                "sourceUrl": gu,
            })
            existing_paths.add(dl["path"])

    # InterioLin Evo использует фото InterioLin
    if "interiolin" in index_data["systems"]:
        index_data["systems"]["interiolin_evo"] = index_data["systems"]["interiolin"]

    with open(OUT_INDEX_PATH, "w", encoding="utf-8") as f:
        json.dump(index_data, f, ensure_ascii=False, indent=2)

    print(f"\nГотово! Сохранено {ok_cnt} уникальных HD-файлов в {OUT_IMG_DIR}/")
    print(f"Обновлён индекс: {OUT_INDEX_PATH}")
    print("Обнови страницу своего сайта через Ctrl + F5 и открой «📷 HD-фото сайта».")


if __name__ == "__main__":
    main()
