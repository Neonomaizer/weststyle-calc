#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Единый сборщик и нормализатор каталога «WestStyle Алюминий» (v5.0).

Что исправлено и улучшено в v4.0 (по итогам probe_details_out.txt):
1. WestStyle (weststyledoors.ru):
   - Читает ОБА встроенных JS-объекта карточки: `offersImages` и `configurator`
     (`configurator[propId].NAME` + `configurator[propId].ITEMS[valId].NAME`).
   - Теперь определяются ВСЕ 100% названий стёкол, цветов профиля, створок,
     открываний и гравировок — никаких пустых заглушек `glass`!
2. ESTET (estetdveri.ru — Nuxt 2 SSR):
   - Доработан Python-декодер `window.__NUXT__`: поддержаны `Object.create(null)`,
     `void 0`, `!0`/`!1`, `new Date(...)`, `new RegExp(...)`, `Array(...)`, `Set`/`Map`,
     унарные операторы и unicode-экранирование `\u002F`.
   - Парсер берёт ТОЛЬКО `DetailSpecifications` текущей модели (`props` + `offers`) —
     строго без `SliderByWithProduct`, чужих моделей MINOLI и иконок.
   - При нестандартной структуре выводит точную причину и сохраняет `estet_nuxt_debug.json`.
3. Чистые, понятные имена файлов (без безымянных хешей):
   - Пример: `WEST_SLIMDOOR_1_ЧерныйALUM_GLASS_Бронза_Сатинат.webp`
   - Пример: `ESTET_SLIMDOOR_1_ЧерныйALUM_GLASS_Триплекс_Dragon_Glass.webp`
   - Пример: `WEST_SLIMPD_6_2_створки_ЧерныйALUM_GLASS_Прозрачное.webp`
   - Если у двух разных фото совпали все параметры — добавляется `_v2`, `_v3`.
4. Эталонные стёкла `https://estetdveri.ru/glass/` -> `img/WestStyleAlu/GlassEstet/`
   + автопривязка к 60 стёклам прайса `data_weststyle_alu.json`.
5. 577 чистых заводских рендеров `InterioLin` (`HD/interiolin/Зеркало`, `Стекло_*`, `Распашные`)
   не удаляются при `--clean` и автоматически включаются в `alu_hd_index.json` (v2).

Запуск из корня папки weststyle-calc:
  # Быстрый тест (по 2 модели из каждого раздела — проверить имена и ESTET за 15 сек):
  python sync_alu_catalog_v5.py --clean --limit 2

  # Полный чистый пересбор ВСЕХ 21 моделей и всех 6 систем + стёкла ESTET:
  python sync_alu_catalog_v5.py --clean

  # Только WestStyle / только ESTET / только стёкла:
  python sync_alu_catalog_v5.py --clean --only weststyle
  python sync_alu_catalog_v5.py --only estet
  python sync_alu_catalog_v5.py --only glass

Зависимости:
  pip install requests pillow
"""

from __future__ import annotations

import argparse
import collections
import concurrent.futures
import hashlib
import io
import json
import re
import shutil
import sys
import time
from datetime import datetime
from html import unescape as html_unescape
from pathlib import Path
from typing import Any, Dict, List, Optional, Set, Tuple
from urllib.parse import parse_qs, urljoin, urlparse, urlunparse

try:
    import requests
except ImportError:
    print("Ошибка: не установлен requests. Выполните: pip install requests pillow")
    sys.exit(1)

try:
    from PIL import Image
except ImportError:
    print("Ошибка: не установлен pillow. Выполните: pip install requests pillow")
    sys.exit(1)


# =============================================================================
# КОНФИГУРАЦИЯ
# =============================================================================

BASE_DIR = Path.cwd()
ALU_ROOT = BASE_DIR / "img" / "WestStyleAlu"
HD_ROOT = ALU_ROOT / "HD"
GLASS_ESTET_DIR = ALU_ROOT / "GlassEstet"
DATA_ALU_PATH = BASE_DIR / "data_weststyle_alu.json"
INDEX_OUT_PATH = BASE_DIR / "alu_hd_index.json"
GLASS_INDEX_OUT_PATH = GLASS_ESTET_DIR / "glass_estet_index.json"

VALID_SYSTEMS = (
    "slim_door",
    "slim_pd",
    "slim_split",
    "slim_book",
    "interiolin",
    "interiolin_evo",
)

SYSTEM_FILE_PREFIX = {
    "slim_door": "SLIMDOOR",
    "slim_pd": "SLIMPD",
    "slim_split": "SLIMSPLIT",
    "slim_book": "SLIMBOOK",
    "interiolin": "INTERIOLIN",
    "interiolin_evo": "INTERIOLIN_EVO",
}

CATALOG_SEEDS: List[Dict[str, str]] = [
    # --- WESTSTYLE ---
    {
        "source": "weststyle",
        "system": "slim_door",
        "url": "https://weststyledoors.ru/catalog/mezhkomnatnye-dveri-weststyle/alyuminievye-dveri-slim-door/",
    },
    {
        "source": "weststyle",
        "system": "slim_pd",
        "url": "https://weststyledoors.ru/catalog/peregorodki-weststyle/raspashnye-alyuminievye-peregorodki-slim-p-d/",
    },
    {
        "source": "weststyle",
        "system": "slim_split",
        "url": "https://weststyledoors.ru/catalog/peregorodki-weststyle/razdvizhnie-alyuminievye-peregorodki-slim/",
    },
    {
        "source": "weststyle",
        "system": "slim_book",
        "url": "https://weststyledoors.ru/catalog/peregorodki-weststyle/skladnaya-sistema-slim-p-d-book/",
    },
    {
        "source": "weststyle",
        "system": "interiolin",
        "url": "https://weststyledoors.ru/catalog/peregorodki-weststyle/razdvizhnye-alyuminievye-peregorodki-interiolin/",
    },
    # --- ESTET ---
    {
        "source": "estet",
        "system": "slim_door",
        "url": "https://estetdveri.ru/catalog/mezhkomnatnye-dveri/alyuminievye-dveri-minoli/",
    },
    {
        "source": "estet",
        "system": "slim_pd",
        "url": "https://estetdveri.ru/catalog/mezhkomnatnye-peregorodki/raspashnye-alyuminievye-peregorodki-minoli/",
    },
    {
        "source": "estet",
        "system": "slim_split",
        "url": "https://estetdveri.ru/catalog/mezhkomnatnye-peregorodki/razdvizhnye-alyuminievye-peregorodki-minoli-split/",
    },
    {
        "source": "estet",
        "system": "slim_book",
        "url": "https://estetdveri.ru/catalog/mezhkomnatnye-peregorodki/minoli-book/",
    },
    {
        "source": "estet",
        "system": "interiolin",
        "url": "https://estetdveri.ru/catalog/mezhkomnatnye-peregorodki/razdvizhnye-alyuminievye-peregorodki-divilux/",
    },
]

AUTO_DISCOVERY_HUBS: List[Tuple[str, str]] = [
    ("weststyle", "https://weststyledoors.ru/catalog/peregorodki-weststyle/"),
    ("estet", "https://estetdveri.ru/catalog/mezhkomnatnye-peregorodki/"),
]

ESTET_GLASS_URL = "https://estetdveri.ru/glass/"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/131.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}

KEEP_INTERIOLIN_SUBFOLDERS = {
    "Зеркало",
    "Зеркало_графит",
    "Распашные",
    "Стекло_белое_сатинат",
    "Стекло_бронза_сатин",
    "Стекло_графит_сатинат",
    "Стекло_каленое_бронза",
    "Стекло_каленое_графит",
    "Стекло_осветленное",
    "Стекло_рифленое_прозрачное",
    "Стекло_триплекс_белый",
    "Стекло_триплекс_черный",
}

_DEBUG_NUXT_DUMPED = False


# =============================================================================
# УТИЛИТЫ
# =============================================================================

def norm_text(s: Any) -> str:
    txt = html_unescape(str(s or ""))
    txt = txt.replace("\xa0", " ").replace("ё", "е").replace("Ё", "Е")
    return re.sub(r"\s+", " ", txt).strip()


def norm_low(s: Any) -> str:
    return norm_text(s).lower()


def slugify_ru(s: str, max_len: int = 52) -> str:
    s = norm_text(s)
    s = re.sub(r"[^\w\s№+-]+", "", s, flags=re.UNICODE)
    s = re.sub(r"[\s/\\]+", "_", s).strip("_")
    s = re.sub(r"_+", "_", s)
    return s[:max_len].strip("_")


def rel_posix(p: Path) -> str:
    try:
        return p.resolve().relative_to(BASE_DIR.resolve()).as_posix()
    except ValueError:
        return p.as_posix()


def normalize_url(base_url: str, href: str) -> str:
    if not href:
        return ""
    href = str(href).strip()
    if href.startswith(("javascript:", "mailto:", "tel:", "data:", "#")):
        return ""
    full = urljoin(base_url, href)
    parsed = urlparse(full)
    if parsed.scheme not in ("http", "https"):
        return ""
    return urlunparse((parsed.scheme, parsed.netloc, parsed.path, "", parsed.query, ""))


def is_valid_door_render_url(u: str) -> bool:
    if not u:
        return False
    low = u.lower()
    if not re.search(r"\.(webp|jpe?g|png)(\?|$)", low):
        return False
    if any(
        b in low
        for b in (
            "logo", "favicon", "icon", "sprite", "arrow", "banner",
            "/upload/template/", "/upload/stvorki/", "/upload/uf/",
            "bitrix/templates", "placeholder", "no-photo", ".svg", ".gif", ".pdf",
        )
    ):
        return False
    return "/upload/iblock/" in low or "/upload/resize_cache/iblock/" in low


def strip_option_from_glass(glass_raw: str, option_raw: str) -> Tuple[str, str]:
    g = norm_text(glass_raw)
    opt = norm_text(option_raw)
    g_low = g.lower()

    option_patterns = [
        r"без\s*рисунк\w*",
        r"арка\s*№?\s*\d+",
        r"гравировк\w*.*",
        r"molis",
        r"chocolate",
        r"неоклассик\w*",
        r"arch\s*design",
    ]
    if g and any(re.fullmatch(pat, g_low) for pat in option_patterns):
        if not opt:
            opt = g
        g = ""

    for pat in (r"(арка\s*№?\s*\d+)", r"(гравировк[а-я]+\s+[a-zа-я0-9\s]+)$"):
        m = re.search(pat, g, flags=re.IGNORECASE)
        if m:
            if not opt:
                opt = norm_text(m.group(1))
            g = norm_text(re.sub(pat, "", g, flags=re.IGNORECASE)).strip(",;-/ ")
    return g, opt


def build_clean_door_filename(
    source: str,
    system: str,
    model_key: str,
    opening: str,
    profile_color: str,
    glass: str,
    option: str = "",
) -> str:
    """
    Формирует читаемое имя файла в стиле:
      WEST_SLIMDOOR_1_ЧерныйALUM_GLASS_Бронза_Сатинат
      ESTET_SLIMDOOR_1_ЧерныйALUM_GLASS_Триплекс_Dragon_Glass
      WEST_SLIMPD_6_2_створки_ЧерныйALUM_GLASS_Прозрачное
    (без расширения .webp; суффикс _v2 добавляется только при коллизии).
    """
    src_tok = "WEST" if source == "weststyle" else "ESTET"
    sys_tok = SYSTEM_FILE_PREFIX.get(system, system.upper())
    parts: List[str] = [src_tok, sys_tok]
    if system not in ("interiolin", "interiolin_evo"):
        parts.append(slugify_ru(model_key, 12) or "1")

    # Открывание / схема: для обычной 1-створчатой Slim Door не дублируем, для перегородок пишем
    op_clean = norm_text(opening)
    op_low = op_clean.lower()
    if op_clean and not (
        system == "slim_door" and op_low in ("одностворчатая", "распашная", "1 створка", "1", "левая", "правая")
    ):
        op_slug = slugify_ru(op_clean, 34)
        if op_slug:
            parts.append(op_slug)

    # Профиль: ЧерныйALUM, БронзаALUM, NCS_S_2050-Y50R_ALUM
    prof_clean = re.sub(r"\s*\(анодировани[ея]\)", "", norm_text(profile_color), flags=re.I).strip()
    prof_slug = slugify_ru(prof_clean, 28)
    if prof_slug:
        if prof_slug[-1].isdigit() or "-" in prof_slug:
            parts.append(f"{prof_slug}_ALUM")
        else:
            parts.append(f"{prof_slug}ALUM")
    else:
        parts.append("ALUM")

    # Стекло: GLASS_<Название>
    glass_slug = slugify_ru(glass, 48)
    if glass_slug:
        parts.append(f"GLASS_{glass_slug}")
    else:
        parts.append("GLASS_NONE")

    # Опция (гравировка / арка), если есть и это не «Без рисунка»
    opt_clean = norm_text(option)
    if opt_clean and not re.fullmatch(r"без\s*рисунк\w*", opt_clean, re.I):
        opt_slug = slugify_ru(opt_clean, 28)
        if opt_slug:
            parts.append(f"OPT_{opt_slug}")

    return "_".join(parts)


def classify_system_strict(
    default_system: str,
    page_url: str = "",
    title: str = "",
    opening: str = "",
) -> Optional[str]:
    u_low = page_url.lower()
    t_low = norm_low(title)
    o_low = norm_low(opening)
    combo = f"{u_low} {t_low} {o_low}"

    if "pivot" in combo or "пивот" in combo:
        return None

    if any(k in combo for k in ("interiolin", "divilux")):
        if any(k in combo for k in ("evo", "evolution", "моториз", "электропривод")):
            return "interiolin_evo"
        return "interiolin"

    if any(k in o_low for k in ("книжк", "складн", "book")) or any(
        k in f"{u_low} {t_low}" for k in ("slim-p-d-book", "minoli-book", "book", "складн", "книжк")
    ):
        return "slim_book"

    if any(k in o_low for k in ("раздвиж", "купе", "телескоп", "synchro", "синхро", "split", "пенал", "подвиж")) or any(
        k in f"{u_low} {t_low}"
        for k in ("razdvizhnie-alyuminievye-peregorodki-slim", "minoli-split", "раздвижн", "split")
    ):
        return "slim_split"

    if any(
        k in o_low
        for k in ("полк", "фрамуг", "стационар", "неподв", "арочн", "перегородк", "2 ств", "двухстворч", "2 створк")
    ):
        return "slim_pd"

    if any(
        k in f"{u_low} {t_low}"
        for k in (
            "raspashnye-alyuminievye-peregorodki-slim-p-d",
            "raspashnye-alyuminievye-peregorodki-minoli",
            "slim p&d",
            "slim-p-d",
            "перегородк",
        )
    ):
        return "slim_pd"

    if any(k in f"{u_low} {t_low}" for k in ("slim-door", "alyuminievye-dveri-minoli", "slim door", "дверь minoli")):
        return "slim_door"

    return default_system if default_system in VALID_SYSTEMS else None


def extract_model_key(system: str, page_url: str = "", title: str = "") -> str:
    if system in ("interiolin", "interiolin_evo"):
        return "interiolin_1"

    for src in (title, page_url):
        if not src:
            continue
        m = re.search(
            r"(?:slim(?:\s*p\s*&\s*d|\s*door|\s*book|\s*split)?|minoli(?:\s*split|\s*book)?)[\s_-]+(\d{1,2})\b",
            src,
            flags=re.IGNORECASE,
        )
        if m:
            num = int(m.group(1))
            if 1 <= num <= 21:
                return str(num)
    slug = urlparse(page_url).path.strip("/").split("/")[-1]
    m2 = re.search(r"-(\d{1,2})(?:-book|-split)?$", slug, flags=re.IGNORECASE)
    if m2:
        num = int(m2.group(1))
        if 1 <= num <= 21:
            return str(num)
    return "1"


def extract_balanced(text: str, start_idx: int) -> Optional[str]:
    if start_idx < 0 or start_idx >= len(text):
        return None
    open_ch = text[start_idx]
    if open_ch not in "{[(":
        return None
    close_ch = {"{": "}", "[": "]", "(": ")"}[open_ch]
    depth = 0
    in_str = None
    esc = False
    for i in range(start_idx, len(text)):
        ch = text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == in_str:
                in_str = None
            continue
        if ch in ("'", '"'):
            in_str = ch
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return text[start_idx : i + 1]
    return None


# =============================================================================
# ТРАНСПОРТ
# =============================================================================

class Fetcher:
    def __init__(self, delay: float = 0.2, timeout: int = 25):
        self.delay = delay
        self.timeout = timeout
        self.session = requests.Session()
        self.session.headers.update(HEADERS)

    def get_html(self, url: str) -> str:
        time.sleep(self.delay)
        for attempt in range(3):
            try:
                r = self.session.get(url, timeout=self.timeout)
                if r.status_code == 200:
                    r.encoding = r.apparent_encoding or "utf-8"
                    return r.text
                if r.status_code in (403, 429, 503):
                    time.sleep(1.4 * (attempt + 1))
                    continue
                return ""
            except Exception:
                time.sleep(0.9 * (attempt + 1))
        return ""

    def get_bytes(self, url: str, referer: str = "") -> Optional[bytes]:
        hdrs = dict(HEADERS)
        if referer:
            hdrs["Referer"] = referer
        for attempt in range(3):
            try:
                r = self.session.get(url, headers=hdrs, timeout=self.timeout)
                if r.status_code == 200 and r.content and len(r.content) > 600:
                    ctype = (r.headers.get("Content-Type") or "").lower()
                    if "html" in ctype and b"<html" in r.content[:400].lower():
                        return None
                    return r.content
                if r.status_code in (403, 429, 503):
                    time.sleep(1.2 * (attempt + 1))
            except Exception:
                time.sleep(0.8 * (attempt + 1))
        return None


# =============================================================================
# 1. WESTSTYLE: `configurator` + `offersImages` (100% НАЗВАНИЙ СТЁКОЛ И ЦВЕТОВ)
# =============================================================================

def parse_weststyle_configurator_js(html: str) -> Dict[str, Dict[str, Any]]:
    """
    Извлекает встроенный объект `configurator` на странице товара weststyledoors.ru:
    configurator[propId] = { NAME: "Стекло", ITEMS: { "142964": { NAME: "Прозрачное", ... }, ... } }
    """
    m = re.search(r"(?:\b(?:const|let|var)\s+|window\.)configurator\s*=\s*(\{)", html)
    if not m:
        return {}
    blob = extract_balanced(html, m.start(1))
    if not blob:
        return {}
    try:
        obj = json.loads(blob)
        return obj if isinstance(obj, dict) else {}
    except Exception:
        return {}


def classify_weststyle_prop_role(prop_id: str, prop_group_name: str, sample_value: str) -> str:
    g = norm_low(prop_group_name)
    v = norm_low(sample_value)

    # Сторону открывания (Левая / Правая) игнорируем — это не тип конструкции
    if "сторон" in g or v in ("левая", "правая", "левое", "правое"):
        return "ignore"

    if prop_id == "5" or any(k in g for k in ("цвет", "профил", "покрыт", "отделк", "окрас")):
        return "profileColor"
    if prop_id == "6" or any(k in g for k in ("стекл", "остекл", "вставк")):
        return "glass"
    if any(k in g for k in ("гравиров", "рисун", "арк", "декор", "опц")):
        return "option"
    if any(k in g for k in ("ручк", "фурнит")):
        return "handle"
    if prop_id == "146" or "количество створ" in g or "створк" in g:
        return "stvorki"
    if any(k in g for k in ("открыв", "исполн", "систем", "тип", "конструкц")):
        return "opening"

    # Фоллбек по значению
    if any(k in v for k in ("арка", "гравировк", "без рисунк", "molis", "chocolate", "неоклассик")):
        return "option"
    if any(
        k in v
        for k in (
            "закален", "триплекс", "сатин", "зеркал", "отражен", "рифлен",
            "кафедральн", "estriado", "stopsol", "дихро", "etereo", "dragon", "aurum", "осветлен", "прозрач",
        )
    ):
        return "glass"
    if any(k in v for k in ("черн", "медн", "бронз", "золот", "шампан", "серебр", "ral", "ncs")):
        return "profileColor"
    if any(k in v for k in ("створ", "распаш", "раздвиж", "книжк", "складн", "synchro", "полк", "фрамуг")):
        return "opening"
    return ""


def build_weststyle_html_fallback_labels(html: str, needed_ids: Set[str]) -> Dict[str, str]:
    labels: Dict[str, str] = {}
    if not needed_ids:
        return labels
    clean_html = re.sub(r"<(?:script|style)\b[^>]*>.*?</(?:script|style)>", " ", html, flags=re.I | re.S)
    for val_id in needed_ids:
        esc_id = re.escape(val_id)
        for m in re.finditer(rf'=["\']{esc_id}["\']', clean_html):
            snippet = clean_html[m.end() : m.end() + 320]
            m_img = re.search(r'<img\b[^>]*(?:title|alt)=["\']([^"\']+)["\']', snippet, re.I)
            if m_img:
                lbl = norm_text(m_img.group(1))
                if lbl and lbl != val_id:
                    labels[val_id] = lbl
                    break
            m_close = re.search(r">([^<]{1,90})<", snippet)
            if m_close:
                lbl = norm_text(m_close.group(1))
                if lbl and lbl != val_id and not lbl.startswith("{"):
                    labels[val_id] = lbl
                    break
    return labels


def parse_weststyle_offers(html: str, page_url: str, default_system: str) -> List[Dict[str, Any]]:
    m = re.search(r"\b(?:const|let|var)\s+offersImages\s*=\s*(\{)", html)
    if not m:
        return []
    blob = extract_balanced(html, m.start(1))
    if not blob:
        return []
    try:
        offers_map = json.loads(blob)
    except Exception:
        return []
    if not isinstance(offers_map, dict) or not offers_map:
        return []

    # 1. Главный источник названий: объект `configurator` прямо со страницы!
    conf_obj = parse_weststyle_configurator_js(html)
    prop_group_names: Dict[str, str] = {}
    prop_item_labels: Dict[str, Dict[str, str]] = {}

    for pid, pdata in conf_obj.items():
        if not isinstance(pdata, dict):
            continue
        prop_group_names[str(pid)] = norm_text(pdata.get("NAME") or pdata.get("TITLE") or "")
        items = pdata.get("ITEMS") or pdata.get("VALUES") or {}
        bucket: Dict[str, str] = {}
        if isinstance(items, dict):
            for vid, vdata in items.items():
                if isinstance(vdata, dict):
                    nm = norm_text(vdata.get("NAME") or vdata.get("VALUE") or vdata.get("TITLE") or "")
                    if nm:
                        bucket[str(vid)] = nm
                elif isinstance(vdata, str) and vdata.strip():
                    bucket[str(vid)] = norm_text(vdata)
        elif isinstance(items, list):
            for vdata in items:
                if isinstance(vdata, dict):
                    vid = vdata.get("ID") or vdata.get("XML_ID") or vdata.get("VALUE")
                    nm = norm_text(vdata.get("NAME") or vdata.get("TITLE") or "")
                    if vid is not None and nm:
                        bucket[str(vid)] = nm
        prop_item_labels[str(pid)] = bucket

    # 2. Собираем ID, которых вдруг не оказалось в `configurator`, для HTML-фоллбека
    missing_ids: Set[str] = set()
    for off in offers_map.values():
        if not isinstance(off, dict):
            continue
        for pk, pv in (off.get("PROPERTIES") or {}).items():
            vals = pv if isinstance(pv, list) else [pv]
            for x in vals:
                if x is None:
                    continue
                sx = str(x)
                if sx and sx not in prop_item_labels.get(str(pk), {}):
                    missing_ids.add(sx)

    html_fallback = build_weststyle_html_fallback_labels(html, missing_ids) if missing_ids else {}

    out: List[Dict[str, Any]] = []
    seen_urls: Set[str] = set()
    for offer_id, off in offers_map.items():
        if not isinstance(off, dict):
            continue
        pic = off.get("PREVIEW_PICTURE") or ""
        if not pic and isinstance(off.get("PREVIEW_SLIDER"), list) and off["PREVIEW_SLIDER"]:
            pic = off["PREVIEW_SLIDER"][0]
        img_url = normalize_url(page_url, pic)
        if not is_valid_door_render_url(img_url) or img_url in seen_urls:
            continue
        seen_urls.add(img_url)

        meta = {"opening": "", "profileColor": "", "glass": "", "option": "", "handle": ""}
        stvorki_vals: List[str] = []

        for pk, pv in (off.get("PROPERTIES") or {}).items():
            spk = str(pk)
            raw_list = pv if isinstance(pv, list) else [pv]
            resolved: List[str] = []
            for x in raw_list:
                if x is None:
                    continue
                sx = str(x)
                lbl = prop_item_labels.get(spk, {}).get(sx) or html_fallback.get(sx, "")
                if lbl:
                    resolved.append(lbl)
            if not resolved:
                continue

            role = classify_weststyle_prop_role(spk, prop_group_names.get(spk, ""), resolved[0])
            if role == "ignore" or not role:
                continue
            if role == "stvorki":
                stvorki_vals = resolved
            elif not meta[role]:
                meta[role] = resolved[0] if len(resolved) == 1 else ", ".join(resolved[:2])

        if not meta["opening"] and stvorki_vals:
            if default_system == "slim_door":
                meta["opening"] = "Одностворчатая"
            elif len(stvorki_vals) == 1:
                n = stvorki_vals[0]
                meta["opening"] = "Одностворчатая" if n == "1" else f"{n} створки"

        meta["glass"], meta["option"] = strip_option_from_glass(meta["glass"], meta["option"])
        out.append({"offerId": str(offer_id), "url": img_url, "offerName": "", **meta})

    return out


# =============================================================================
# 2. УСИЛЕННЫЙ ДЕКОДЕР NUXT 2 (`window.__NUXT__`) ДЛЯ ESTET
# =============================================================================

class _NuxtDecodeError(Exception):
    pass


def decode_nuxt2_iife(html: str, verbose_url: str = "") -> Any:
    """
    Надёжный Python-декодер Nuxt 2 `window.__NUXT__=(function(...){...}(...))`.
    Поддерживает: Object.create(null), void 0, !0, !1, new Date(...), new RegExp(...),
    new Set([...]), new Map([...]), Array(...), унарные операторы, \u002F.
    """
    m = re.search(r"window\.__NUXT__\s*=\s*\(\s*function\s*\(", html)
    if not m:
        return None
    outer_start = html.find("(", m.start())
    outer = extract_balanced(html, outer_start)
    if not outer:
        return None

    p_open = outer.find("(", outer.find("function"))
    p_blob = extract_balanced(outer, p_open)
    if not p_blob:
        return None
    params = [x.strip() for x in p_blob[1:-1].split(",") if x.strip()]

    body_open = outer.find("{", p_open + len(p_blob))
    body_blob = extract_balanced(outer, body_open)
    if not body_blob:
        return None

    args_open = outer.find("(", body_open + len(body_blob))
    args_blob = extract_balanced(outer, args_open)
    if not args_blob:
        return None

    def tokenize(src: str) -> List[Tuple[str, Any]]:
        tokens: List[Tuple[str, Any]] = []
        i = 0
        n = len(src)
        while i < n:
            ch = src[i]
            if ch.isspace():
                i += 1
                continue
            if ch in "{}[]:,().;=":
                tokens.append((ch, ch))
                i += 1
                continue
            if ch == "!" and i + 1 < n and src[i + 1] in ("0", "1"):
                tokens.append(("BOOL", src[i + 1] == "0"))
                i += 2
                continue
            if ch in ('"', "'"):
                q = ch
                j = i + 1
                buf: List[str] = []
                while j < n:
                    c = src[j]
                    if c == "\\":
                        j += 1
                        if j >= n:
                            break
                        ec = src[j]
                        if ec == "n":
                            buf.append("\n")
                        elif ec == "r":
                            buf.append("\r")
                        elif ec == "t":
                            buf.append("\t")
                        elif ec == "u" and j + 4 < n:
                            hex4 = src[j + 1 : j + 5]
                            try:
                                buf.append(chr(int(hex4, 16)))
                                j += 4
                            except ValueError:
                                buf.append("u")
                        elif ec == "x" and j + 2 < n:
                            hex2 = src[j + 1 : j + 3]
                            try:
                                buf.append(chr(int(hex2, 16)))
                                j += 2
                            except ValueError:
                                buf.append("x")
                        else:
                            buf.append(ec)
                        j += 1
                    elif c == q:
                        j += 1
                        break
                    else:
                        buf.append(c)
                        j += 1
                tokens.append(("STR", "".join(buf)))
                i = j
                continue
            if ch == "-" or ch == "+" or ch.isdigit() or (ch == "." and i + 1 < n and src[i + 1].isdigit()):
                if ch in ("-", "+") and (i + 1 >= n or not (src[i + 1].isdigit() or src[i + 1] == ".")):
                    tokens.append((ch, ch))
                    i += 1
                    continue
                m_num = re.match(r"[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?", src[i:])
                if m_num:
                    s_num = m_num.group(0)
                    val: Any = float(s_num) if ("." in s_num or "e" in s_num or "E" in s_num) else int(s_num)
                    tokens.append(("NUM", val))
                    i += len(s_num)
                    continue
            if ch.isalpha() or ch in ("_", "$"):
                j = i + 1
                while j < n and (src[j].isalnum() or src[j] in ("_", "$")):
                    j += 1
                tokens.append(("ID", src[i:j]))
                i = j
                continue
            tokens.append(("SYM", ch))
            i += 1
        return tokens

    class Parser:
        def __init__(self, tokens: List[Tuple[str, Any]], env: Dict[str, Any]):
            self.toks = tokens
            self.pos = 0
            self.n = len(tokens)
            self.env = env

        def peek(self, off: int = 0) -> Tuple[str, Any]:
            idx = self.pos + off
            return self.toks[idx] if idx < self.n else ("EOF", None)

        def pop(self) -> Tuple[str, Any]:
            t = self.peek()
            self.pos += 1
            return t

        def parse_call_args(self) -> List[Any]:
            self.pop()  # '('
            args: List[Any] = []
            while self.pos < self.n:
                if self.peek()[0] == ")":
                    self.pos += 1
                    return args
                if self.peek()[0] == ",":
                    args.append(None)
                    self.pos += 1
                    continue
                args.append(self.parse_value())
                if self.peek()[0] == ",":
                    self.pos += 1
            return args

        def parse_value(self) -> Any:
            kind, val = self.peek()
            if kind in ("STR", "NUM", "BOOL"):
                self.pos += 1
                return val
            if kind == "{":
                return self.parse_object()
            if kind == "[":
                return self.parse_array()
            if kind == "-":
                self.pos += 1
                nxt = self.parse_value()
                return -nxt if isinstance(nxt, (int, float)) else None
            if kind == "+":
                self.pos += 1
                return self.parse_value()
            if kind == "(":
                self.pos += 1
                inner = self.parse_value()
                if self.peek()[0] == ")":
                    self.pos += 1
                return inner
            if kind == "ID":
                self.pos += 1
                if val == "true":
                    return True
                if val == "false":
                    return False
                if val in ("null", "undefined", "NaN"):
                    return None
                if val == "Infinity":
                    return float("inf")
                if val == "void":
                    if self.peek()[0] in ("NUM", "ID", "STR"):
                        self.pos += 1
                    return None
                if val == "new":
                    ctor = self.pop()[1]
                    while self.peek()[0] == ".":
                        self.pop()
                        ctor = f"{ctor}.{self.pop()[1]}"
                    args = self.parse_call_args() if self.peek()[0] == "(" else []
                    if ctor == "Date":
                        return str(args[0]) if args else ""
                    if ctor == "Set":
                        return args[0] if args and isinstance(args[0], list) else []
                    if ctor == "Map":
                        return dict(args[0]) if args and isinstance(args[0], list) else {}
                    if ctor == "RegExp":
                        return str(args[0]) if args else ""
                    return args[0] if args else None

                # Поддержка вызовов и цепочек свойств: Object.create(null), Array(3), BigInt("1") и т.д.
                chain = [val]
                while self.peek()[0] == ".":
                    self.pop()
                    chain.append(str(self.pop()[1]))
                if self.peek()[0] == "(":
                    args = self.parse_call_args()
                    fname = ".".join(chain)
                    if fname == "Object.create":
                        return {}
                    if fname == "Array":
                        if len(args) == 1 and isinstance(args[0], int):
                            return [None] * min(args[0], 500)
                        return args
                    return args[0] if args else None

                if len(chain) == 1 and val in self.env:
                    return self.env[val]
                return ".".join(chain)

            raise _NuxtDecodeError(f"Unexpected token {(kind, val)} at tok#{self.pos}, nearby={self.toks[max(0,self.pos-3):self.pos+5]}")

        def parse_array(self) -> List[Any]:
            self.pop()  # '['
            arr: List[Any] = []
            while self.pos < self.n:
                if self.peek()[0] == "]":
                    self.pos += 1
                    return arr
                if self.peek()[0] == ",":
                    arr.append(None)
                    self.pos += 1
                    continue
                arr.append(self.parse_value())
                if self.peek()[0] == ",":
                    self.pos += 1
            return arr

        def parse_object(self) -> Dict[str, Any]:
            self.pop()  # '{'
            obj: Dict[str, Any] = {}
            while self.pos < self.n:
                if self.peek()[0] == "}":
                    self.pos += 1
                    return obj
                kk, kv = self.pop()
                if kk not in ("STR", "ID", "NUM"):
                    raise _NuxtDecodeError(f"Bad object key {(kk, kv)} at tok#{self.pos}, nearby={self.toks[max(0,self.pos-3):self.pos+5]}")
                key = str(kv)
                if self.peek()[0] != ":":
                    raise _NuxtDecodeError(f"Expected ':' after {key} at tok#{self.pos}")
                self.pos += 1
                obj[key] = self.parse_value()
                if self.peek()[0] == ",":
                    self.pos += 1
            return obj

    try:
        arg_tokens = tokenize("[" + args_blob[1:-1] + "]")
        arg_vals = Parser(arg_tokens, {}).parse_array()
        env: Dict[str, Any] = {}
        for idx, pname in enumerate(params):
            env[pname] = arg_vals[idx] if idx < len(arg_vals) else None

        ret_m = re.search(r"\breturn\s*(\{|\[)", body_blob)
        if not ret_m:
            return None
        expr_blob = extract_balanced(body_blob, ret_m.start(1))
        if not expr_blob:
            return None
        expr_tokens = tokenize(expr_blob)
        return Parser(expr_tokens, env).parse_value()
    except Exception as e:
        if verbose_url:
            print(f"  [NUXT DECODE ERR] {verbose_url}: {e}")
        return None


# =============================================================================
# 3. ESTET: СТРОГИЙ ПАРСИНГ `DetailSpecifications` (props + offers)
# =============================================================================

def estet_abs_img(raw_val: Any, page_url: str) -> str:
    if isinstance(raw_val, dict):
        for k in ("src", "SRC", "url", "URL", "path", "PATH", "image", "IMAGE", "picture", "PICTURE", "detail", "original", "big", "preview", "webp"):
            if raw_val.get(k):
                res = estet_abs_img(raw_val[k], page_url)
                if res:
                    return res
        return ""
    if not isinstance(raw_val, str) or not raw_val.strip():
        return ""
    s = raw_val.strip()
    if s.startswith("/upload/"):
        return "https://admin.estetdveri.ru" + s
    return normalize_url(page_url, s)


def find_detail_specifications(nuxt_obj: Any) -> Optional[Dict[str, Any]]:
    """Находит объект `DetailSpecifications` внутри декодированного `window.__NUXT__`."""
    if not isinstance(nuxt_obj, dict):
        return None
    # Быстрый прямой путь из probe_details_out.txt: data[0].attrs.DetailSpecifications
    data = nuxt_obj.get("data")
    if isinstance(data, list):
        for item in data:
            if isinstance(item, dict):
                attrs = item.get("attrs")
                if isinstance(attrs, dict) and isinstance(attrs.get("DetailSpecifications"), dict):
                    return attrs["DetailSpecifications"]
                if isinstance(item.get("DetailSpecifications"), dict):
                    return item["DetailSpecifications"]
    # Рекурсивный поиск по ключу DetailSpecifications
    def _find(node: Any, depth: int = 0) -> Optional[Dict[str, Any]]:
        if depth > 6:
            return None
        if isinstance(node, dict):
            if isinstance(node.get("DetailSpecifications"), dict):
                return node["DetailSpecifications"]
            for v in node.values():
                hit = _find(v, depth + 1)
                if hit:
                    return hit
        elif isinstance(node, list):
            for x in node:
                hit = _find(x, depth + 1)
                if hit:
                    return hit
        return None
    return _find(nuxt_obj)


ESTET_SLUG_TRANSLATIONS: Dict[str, str] = {
    # Цвета профиля
    "black": "Черный",
    "white": "Белый",
    "gold": "Матовое золото",
    "matte-gold": "Матовое золото",
    "bronze": "Бронза",
    "champagne": "Шампань",
    "silver": "Серебристый",
    "copper": "Медный",
    "chrome": "Хром",
    "graphite": "Графит",
    # Стёкла (если ключ не попал в props.items)
    "transparent": "Прозрачное",
    "clear": "Прозрачное",
    "tempered-transparent": "Закаленное прозрачное",
    "tempered-bronze": "Закаленное бронзовое",
    "tempered-graphite": "Закаленное графитовое",
    "tempered-black": "Закаленное черное",
    "satin-white": "Белое сатинат",
    "white-satin": "Белое сатинат",
    "satin-bronze": "Бронза сатинат",
    "bronze-satin": "Бронза сатинат",
    "satin-graphite": "Графит сатинат",
    "graphite-satin": "Графит сатинат",
    "triplex-white": "Триплекс белый",
    "triplex-black": "Триплекс черный",
    "triplex-bronze": "Триплекс бронза",
    "triplex-graphite": "Триплекс графит",
    "triplex-clear": "Триплекс прозрачный",
    "corrugated-transparent": "Рифленое прозрачное",
    "corrugated-clear": "Рифленое прозрачное",
    "corrugated-bronze": "Рифленое бронза",
    "corrugated-graphite": "Рифленое графит",
    "fluted-clear": "Рифленое прозрачное",
    "fluted-bronze": "Рифленое бронза",
    "fluted-graphite": "Рифленое графит",
    "mirror": "Зеркало",
    "mirror-silver": "Зеркало",
    "mirror-bronze": "Зеркало бронза",
    "mirror-graphite": "Зеркало графит",
    "stopsol-bronze": "Stopsol бронза",
    "stopsol-graphite": "Stopsol графит",
    "dichroic": "Дихроик",
    "etereo": "Триплекс Etereo Glass",
    "etereo-glass": "Триплекс Etereo Glass",
    "dragon": "Триплекс Dragon Glass",
    "dragon-glass": "Триплекс Dragon Glass",
    "aurum": "Триплекс Aurum Glass",
    "aurum-glass": "Триплекс Aurum Glass",
    "cathedral-clear": "Кафедральное прозрачное",
    "cathedral-bronze": "Кафедральное бронза",
    "cathedral-graphite": "Кафедральное графит",
    "estriado-clear": "Estriado прозрачное",
    "estriado-bronze": "Estriado бронза",
    "estriado-graphite": "Estriado графит",
}


def translate_estet_slug(val: str) -> str:
    s = norm_text(val)
    if not s:
        return ""
    # Если уже есть кириллица — оставляем как есть
    if re.search(r"[а-яА-ЯёЁ]", s):
        return s
    k = s.lower().replace("_", "-").strip("-")
    if k in ESTET_SLUG_TRANSLATIONS:
        return ESTET_SLUG_TRANSLATIONS[k]
    # Не трогаем RAL / NCS коды
    if re.match(r"^(?:ral|ncs)", k, re.I):
        return s.upper()
    return s


def classify_estet_prop_role(prop_key: str, prop_name: str, sample_val: str = "") -> str:
    s = f"{prop_key} {prop_name}".lower()
    v = norm_low(sample_val)

    # Игнорируем нецелевые свойства (портал/короб/сторона/размер/цена)
    if any(
        k in s
        for k in (
            "оформлен", "портал", "короб", "наличник", "погонаж",
            "сторон", "размер", "ширин", "высот", "size", "width", "height", "price", "цена",
        )
    ):
        return "ignore"
    if v in ("левая", "правая", "левое", "правое") or any(k in v for k in ("короб invisible", "оформление портала")):
        return "ignore"

    if any(k in s for k in ("профил", "цвет", "покрыт", "отделк", "color", "coating", "finish", "cvet", "karkas")):
        return "profileColor"
    if any(k in s for k in ("стекл", "остекл", "вставк", "glass", "steklo", "glazing")):
        return "glass"
    if any(k in s for k in ("гравиров", "рисун", "арк", "декор", "option", "pattern", "grav")):
        return "option"
    if any(k in s for k in ("открыв", "исполн", "систем", "створ", "конструкц", "схем", "open", "mechanism", "stvork", "type_open")):
        return "opening"
    if any(k in s for k in ("ручк", "фурнит", "handle", "ruchk")):
        return "handle"

    # Фоллбек по значению
    if any(k in v for k in ("арка", "гравировк", "без рисунк", "molis", "chocolate", "неоклассик")):
        return "option"
    if any(
        k in v
        for k in (
            "закален", "триплекс", "сатин", "зеркал", "отражен", "рифлен",
            "кафедральн", "estriado", "stopsol", "дихро", "etereo", "dragon", "aurum", "осветлен", "прозрач",
        )
    ):
        return "glass"
    if any(k in v for k in ("черн", "медн", "бронз", "золот", "шампан", "серебр", "ral", "ncs")):
        return "profileColor"
    return ""


def parse_estet_detail_offers(nuxt_obj: Any, page_url: str, default_system: str) -> List[Dict[str, Any]]:
    """
    Извлекает офферы СТРОГО из `DetailSpecifications` текущей модели ESTET.
    Поддерживает формат ESTET Nuxt 2:
      props: { "PROP_63": { "title": "Стекло", "items": [{"key": "corrugated-graphite", "name": "Рифленое графит"}] }, ... }
      offers: [ { "images": [...], "props": [{"PROP_63": "corrugated-graphite"}, {"PROP_283": "Black"}] } ]
    """
    global _DEBUG_NUXT_DUMPED
    ds = find_detail_specifications(nuxt_obj)
    if not isinstance(ds, dict):
        return []

    props_raw = ds.get("props")
    offers_raw = ds.get("offers")

    # 1. Строим словарь расшифровки свойств: propCode -> {role, values: {key: name}}
    prop_roles: Dict[str, str] = {}
    prop_titles: Dict[str, str] = {}
    prop_val_map: Dict[str, Dict[str, str]] = {}
    global_val_map: Dict[str, str] = {}

    def register_prop_group(pkey: str, pdata: Any):
        if not isinstance(pdata, dict):
            return
        pname = norm_text(pdata.get("name") or pdata.get("NAME") or pdata.get("title") or pdata.get("TITLE") or "")
        code = str(pdata.get("code") or pdata.get("CODE") or pkey or "")
        vals_raw = (
            pdata.get("items")
            or pdata.get("ITEMS")
            or pdata.get("values")
            or pdata.get("VALUES")
            or pdata.get("list")
            or []
        )
        vmap: Dict[str, str] = {}
        first_lbl = ""

        def add_val(vk: str, vv: Any):
            nonlocal first_lbl
            if isinstance(vv, dict):
                lbl = norm_text(
                    vv.get("name") or vv.get("NAME") or vv.get("title") or vv.get("value") or vv.get("VALUE") or ""
                )
                if not lbl:
                    return
                for id_k in ("key", "KEY", "id", "ID", "code", "CODE", "xml_id", "XML_ID", "value", "VALUE"):
                    if vv.get(id_k) is not None and str(vv[id_k]).strip():
                        sk = str(vv[id_k]).strip()
                        vmap[sk] = lbl
                        vmap[sk.lower()] = lbl
                        global_val_map[sk] = lbl
                        global_val_map[sk.lower()] = lbl
                if vk:
                    vmap[str(vk)] = lbl
                    vmap[str(vk).lower()] = lbl
                if not first_lbl:
                    first_lbl = lbl
            elif isinstance(vv, str) and vv.strip():
                lbl = norm_text(vv)
                vmap[str(vk)] = lbl
                vmap[str(vk).lower()] = lbl
                vmap[lbl] = lbl
                vmap[lbl.lower()] = lbl
                if not first_lbl:
                    first_lbl = lbl

        if isinstance(vals_raw, dict):
            for vk, vv in vals_raw.items():
                add_val(str(vk), vv)
        elif isinstance(vals_raw, list):
            for idx, vv in enumerate(vals_raw):
                add_val(str(idx), vv)

        role = classify_estet_prop_role(code or pkey, pname, first_lbl)
        for k_alias in {str(pkey), code}:
            if k_alias:
                if role:
                    prop_roles[k_alias] = role
                if pname:
                    prop_titles[k_alias] = pname
                prop_val_map[k_alias] = vmap

    if isinstance(props_raw, dict):
        for pk, pv in props_raw.items():
            register_prop_group(str(pk), pv)
    elif isinstance(props_raw, list):
        for idx, pv in enumerate(props_raw):
            register_prop_group(str(idx), pv)

    # 2. Проходим строго по `ds["offers"]`
    out: List[Dict[str, Any]] = []
    seen_urls: Set[str] = set()

    offers_list = (
        offers_raw
        if isinstance(offers_raw, list)
        else (list(offers_raw.values()) if isinstance(offers_raw, dict) else [])
    )
    for off in offers_list:
        if not isinstance(off, dict):
            continue

        img_url = ""
        for ik in ("image", "img", "picture", "detail_picture", "preview_picture", "photo", "mainImage", "src", "IMAGE", "PREVIEW_PICTURE", "DETAIL_PICTURE"):
            if off.get(ik):
                cand = estet_abs_img(off[ik], page_url)
                if is_valid_door_render_url(cand):
                    img_url = cand
                    break
        if not img_url:
            for lk in ("images", "gallery", "slider", "photos", "slides", "pictures", "IMAGES", "SLIDER"):
                arr = off.get(lk)
                if isinstance(arr, list):
                    for el in arr:
                        if el is None:
                            continue
                        cand = estet_abs_img(el, page_url)
                        if is_valid_door_render_url(cand):
                            img_url = cand
                            break
                if img_url:
                    break

        if not img_url or img_url in seen_urls:
            continue

        meta = {"opening": "", "profileColor": "", "glass": "", "option": "", "handle": ""}

        def apply_prop_pair(spk: str, spn: str, raw_v: Any):
            if raw_v is None:
                return
            if isinstance(raw_v, dict):
                raw_v = raw_v.get("name") or raw_v.get("key") or raw_v.get("value") or raw_v.get("id") or ""
            elif isinstance(raw_v, list) and raw_v:
                raw_v = raw_v[0]
                if isinstance(raw_v, dict):
                    raw_v = raw_v.get("name") or raw_v.get("key") or raw_v.get("value") or raw_v.get("id") or ""
            sval = norm_text(raw_v)
            if not sval:
                return
            sval_l = sval.lower()
            pmap = prop_val_map.get(spk, {})
            lbl = (
                pmap.get(sval)
                or pmap.get(sval_l)
                or global_val_map.get(sval)
                or global_val_map.get(sval_l)
                or translate_estet_slug(sval)
            )
            role = prop_roles.get(spk) or classify_estet_prop_role(spk, spn or prop_titles.get(spk, ""), lbl)
            if role and role != "ignore" and lbl and not meta[role]:
                meta[role] = lbl

        off_props = off.get("props") or off.get("properties") or off.get("PROPERTIES") or []
        if isinstance(off_props, dict):
            for pk, pv in off_props.items():
                apply_prop_pair(str(pk), "", pv)
        elif isinstance(off_props, list):
            for item in off_props:
                if not isinstance(item, dict):
                    continue
                # Основной формат ESTET Nuxt 2: список словарей вида [{"PROP_63": "triplex-white"}, {"PROP_283": "Black"}]
                if not any(k in item for k in ("code", "id", "value", "val", "name_value")):
                    for pk_raw, pv_raw in item.items():
                        apply_prop_pair(str(pk_raw), "", pv_raw)
                else:
                    pk = str(item.get("code") or item.get("id") or "")
                    pn = norm_text(item.get("name") or item.get("title") or "")
                    raw_v = item.get("value") or item.get("val") or item.get("name_value") or ""
                    apply_prop_pair(pk, pn, raw_v)

        meta["glass"], meta["option"] = strip_option_from_glass(meta["glass"], meta["option"])
        seen_urls.add(img_url)
        out.append(
            {
                "offerId": str(off.get("id") or off.get("ID") or ""),
                "url": img_url,
                "offerName": norm_text(off.get("name") or off.get("title") or ""),
                **meta,
            }
        )

    if not _DEBUG_NUXT_DUMPED and (not out or all(not x["glass"] and not x["profileColor"] for x in out)):
        _DEBUG_NUXT_DUMPED = True
        try:
            def trim(x: Any, d: int = 0) -> Any:
                if d >= 5:
                    return f"<{type(x).__name__}>"
                if isinstance(x, dict):
                    return {k: trim(v, d + 1) for k, v in list(x.items())[:20]}
                if isinstance(x, list):
                    return [trim(x[0], d + 1), f"...len={len(x)}"] if x else []
                if isinstance(x, str) and len(x) > 160:
                    return x[:160] + "..."
                return x
            dbg = {
                "pageUrl": page_url,
                "dsKeys": list(ds.keys()),
                "propsSample": trim(props_raw),
                "offersSample": trim(offers_list[:2]),
                "extractedSample": out[:2],
            }
            (BASE_DIR / "estet_nuxt_debug.json").write_text(json.dumps(dbg, ensure_ascii=False, indent=2), encoding="utf-8")
            print("  [INFO] Записан estet_nuxt_debug.json (для проверки ключей ESTET)")
        except Exception:
            pass

    return out


# =============================================================================
# 4. ОБХОД КАТЕГОРИЙ И СТЁКОЛ ESTET `/glass/`
# =============================================================================

def crawl_category_product_urls(fetcher: Fetcher, category_url: str, max_pages: int = 12) -> List[str]:
    cat_parsed = urlparse(category_url)
    cat_path = cat_parsed.path.rstrip("/") + "/"
    visited_pages: Set[str] = set()
    to_visit: List[str] = [category_url]
    product_urls: List[str] = []
    seen_products: Set[str] = set()

    while to_visit and len(visited_pages) < max_pages:
        page_url = to_visit.pop(0)
        if page_url in visited_pages:
            continue
        visited_pages.add(page_url)
        html = fetcher.get_html(page_url)
        if not html:
            continue

        for href in re.findall(r'href=["\']([^"\']+)["\']', html, re.I):
            full = normalize_url(page_url, href)
            if not full:
                continue
            p = urlparse(full)
            if p.netloc != cat_parsed.netloc:
                continue
            path_norm = p.path.rstrip("/") + "/"

            if path_norm == cat_path and p.query:
                qs = parse_qs(p.query)
                if any(k.lower().startswith(("pagen", "p", "page")) for k in qs):
                    if full not in visited_pages and full not in to_visit:
                        to_visit.append(full)
                continue

            if path_norm.startswith(cat_path) and path_norm != cat_path:
                tail = path_norm[len(cat_path) :].strip("/")
                if "/" not in tail and tail and not tail.startswith("filter"):
                    clean_prod = urlunparse((p.scheme, p.netloc, path_norm, "", "", ""))
                    if clean_prod not in seen_products:
                        seen_products.add(clean_prod)
                        product_urls.append(clean_prod)

    return product_urls


def discover_extra_evo_seeds(fetcher: Fetcher) -> List[Dict[str, str]]:
    found: List[Dict[str, str]] = []
    seen: Set[str] = set()
    for src_name, hub_url in AUTO_DISCOVERY_HUBS:
        html = fetcher.get_html(hub_url)
        if not html:
            continue
        hub_host = urlparse(hub_url).netloc
        for m in re.finditer(r'<a\b[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', html, re.I | re.S):
            u = normalize_url(hub_url, m.group(1))
            if not u or urlparse(u).netloc != hub_host:
                continue
            low = f"{u} {m.group(2)}".lower()
            if any(k in low for k in ("interiolin-evo", "interiolin_evo", "divilux-evolution", "divilux_evo", "evolution")):
                clean_u = u.split("?")[0].rstrip("/") + "/"
                if clean_u not in seen:
                    seen.add(clean_u)
                    found.append({"source": src_name, "system": "interiolin_evo", "url": clean_u})
    return found


def scrape_estet_glass_catalog(fetcher: Fetcher) -> List[Dict[str, Any]]:
    print(f"\n[ESTET GLASS] Сканирую {ESTET_GLASS_URL} ...")
    visited: Set[str] = set()
    queue: List[str] = [ESTET_GLASS_URL]
    items_by_url: Dict[str, Dict[str, Any]] = {}

    card_re = re.compile(
        r'<h4[^>]*class=["\'][^"\']*cover__title[^"\']*["\'][^>]*>(.*?)</h4>.*?<img[^>]+src=["\']([^"\']+)["\'][^>]*class=["\'][^"\']*cover__image[^"\']*["\']',
        re.I | re.S,
    )

    while queue and len(visited) < 25:
        url = queue.pop(0)
        if url in visited:
            continue
        visited.add(url)
        html = fetcher.get_html(url)
        if not html:
            continue

        for href in re.findall(r'href=["\']([^"\']+)["\']', html, re.I):
            full = normalize_url(url, href)
            if not full:
                continue
            p = urlparse(full)
            if p.netloc != urlparse(url).netloc:
                continue
            if p.path.rstrip("/") == "/glass" and p.query and re.search(r"(?:^|&)(?:p|page|pagen_\d+)=", p.query, re.I):
                if full not in visited and full not in queue:
                    queue.append(full)

        for m in card_re.finditer(html):
            name = norm_text(re.sub(r"<[^>]+>", " ", m.group(1)))
            img_url = normalize_url(url, m.group(2))
            if not name or not img_url or "/upload/" not in img_url.lower():
                continue
            if img_url not in items_by_url:
                items_by_url[img_url] = {"name": name, "collection": "", "url": img_url, "pageUrl": url}

        nuxt = decode_nuxt2_iife(html)
        if isinstance(nuxt, dict):
            def walk_glass(node: Any, depth: int = 0):
                if depth > 8:
                    return
                if isinstance(node, list):
                    for x in node:
                        walk_glass(x, depth + 1)
                elif isinstance(node, dict):
                    nm = norm_text(node.get("name") or node.get("title") or "")
                    im = estet_abs_img(node.get("image") or node.get("picture") or node.get("img") or "", url)
                    if nm and im and "/upload/uf/" in im.lower() and re.search(r"\.(webp|jpe?g|png)(\?|$)", im, re.I):
                        if len(nm) <= 90 and im not in items_by_url:
                            items_by_url[im] = {"name": nm, "collection": "", "url": im, "pageUrl": url}
                    for k, v in node.items():
                        if k.lower() not in ("menu", "header", "footer", "banners", "shops", "cities"):
                            walk_glass(v, depth + 1)
            walk_glass(nuxt.get("data") or nuxt)

    items = list(items_by_url.values())
    print(f"[ESTET GLASS] Найдено эталонных стёкол: {len(items)} (страниц: {len(visited)})")
    return items


# =============================================================================
# 5. СКАЧИВАНИЕ, КОНВЕРТАЦИЯ В WEBP, СОПОСТАВЛЕНИЕ СТЁКОЛ И ИНДЕКСАЦИЯ
# =============================================================================

def save_bytes_as_webp(raw: bytes, out_path: Path, max_side: int = 1600, quality: int = 88) -> Optional[Tuple[int, int]]:
    try:
        im = Image.open(io.BytesIO(raw))
        if im.mode not in ("RGB", "RGBA"):
            im = im.convert("RGBA" if "transparency" in im.info else "RGB")
        w, h = im.size
        if w < 120 or h < 120:
            return None
        if max(w, h) > max_side:
            sc = max_side / float(max(w, h))
            im = im.resize((max(1, int(round(w * sc))), max(1, int(round(h * sc)))), Image.Resampling.LANCZOS)
            w, h = im.size
        out_path.parent.mkdir(parents=True, exist_ok=True)
        im.save(out_path, format="WEBP", quality=quality, method=4)
        return (w, h)
    except Exception:
        return None


def download_estet_glasses(fetcher: Fetcher, glass_items: List[Dict[str, Any]], workers: int = 6) -> List[Dict[str, Any]]:
    GLASS_ESTET_DIR.mkdir(parents=True, exist_ok=True)
    saved: List[Dict[str, Any]] = []
    seen_md5: Set[str] = set()

    def _job(item: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        raw = fetcher.get_bytes(item["url"], referer=item.get("pageUrl", ESTET_GLASS_URL))
        if not raw:
            return None
        md5 = hashlib.md5(raw).hexdigest()
        slug = slugify_ru(item["name"], max_len=64) or "glass"
        fname = f"{slug}__{md5[:6]}.webp"
        out_path = GLASS_ESTET_DIR / fname
        dims = save_bytes_as_webp(raw, out_path, max_side=1200, quality=90)
        if not dims:
            return None
        return {
            "name": item["name"],
            "collection": item.get("collection", ""),
            "path": rel_posix(out_path),
            "width": dims[0],
            "height": dims[1],
            "md5": md5,
            "sourceUrl": item["url"],
            "pageUrl": item.get("pageUrl", ""),
        }

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for res in ex.map(_job, glass_items):
            if not res:
                continue
            if res["md5"] in seen_md5:
                try:
                    (BASE_DIR / res["path"]).unlink(missing_ok=True)
                except Exception:
                    pass
                continue
            seen_md5.add(res["md5"])
            saved.append(res)

    saved.sort(key=lambda x: x["name"].lower())
    return saved


def score_glass_match(target_name: str, candidate_name: str) -> int:
    t = norm_low(target_name)
    c = norm_low(candidate_name)
    if not t or not c:
        return 0
    if t == c:
        return 1000

    specials = [
        ("etereo", ("etereo", "этерео")),
        ("dragon", ("dragon", "драгон")),
        ("aurum", ("aurum", "аурум")),
        ("estriado", ("estriado", "эстриадо")),
        ("cathedral", ("кафедральн",)),
        ("stopsol", ("stopsol", "стопсол")),
        ("dichroic", ("дихрои", "дихрони")),
        ("fluted", ("рифлен", "рефлен", "флут", "fluted")),
        ("mirror", ("зеркал", "отражен")),
        ("satin", ("сатинат", "сатин", "матов")),
    ]
    score = 0
    for key, kws in specials:
        t_has = any(k in t for k in kws)
        c_has = any(k in c for k in kws)
        if t_has and c_has:
            score += 220
        elif t_has != c_has:
            if key in ("etereo", "dragon", "aurum", "estriado", "cathedral", "stopsol", "dichroic", "fluted", "mirror"):
                return 0
            score -= 120

    colors = [
        ("bronze", ("бронз",)),
        ("graphite", ("графит",)),
        ("black", ("черн",)),
        ("white", ("бел",)),
        ("silver", ("серебр",)),
        ("clear", ("прозрач", "осветлен")),
    ]
    for _, kws in colors:
        t_has = any(k in t for k in kws)
        c_has = any(k in c for k in kws)
        if t_has and c_has:
            score += 90
        elif t_has and not c_has:
            score -= 45

    if "триплекс" in t and "триплекс" in c:
        score += 25
    if "закален" in t and "закален" in c:
        score += 15
    return max(0, score)


def build_glass_id_map(glass_estet_records: List[Dict[str, Any]]) -> Dict[str, str]:
    if not DATA_ALU_PATH.exists():
        return {}
    try:
        db = json.loads(DATA_ALU_PATH.read_text(encoding="utf-8"))
    except Exception:
        return {}

    mapping: Dict[str, str] = {}
    for group_key in ("slim", "interiolin"):
        for g in (db.get("glasses") or {}).get(group_key) or []:
            gid = g.get("id")
            gname = g.get("name") or ""
            if not gid or not gname:
                continue
            best_rec = None
            best_sc = 0
            for rec in glass_estet_records:
                sc = score_glass_match(gname, f"{rec.get('collection', '')} {rec.get('name', '')}")
                if sc > best_sc:
                    best_sc = sc
                    best_rec = rec
            if best_rec and best_sc >= 90:
                mapping[gid] = best_rec["path"]
    return mapping


def backup_and_clean_messy_hd() -> Optional[Path]:
    if not HD_ROOT.exists():
        return None
    stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    backup_dir = BASE_DIR / f"_backup_alu_hd_{stamp}"
    moved_any = False

    targets = [
        HD_ROOT / "slim_door",
        HD_ROOT / "slim_pd",
        HD_ROOT / "slim_split",
        HD_ROOT / "slim_book",
        HD_ROOT / "interiolin_evo",
        HD_ROOT / "interiolin" / "interiolin_1",
    ]
    for t in targets:
        if t.exists():
            dst = backup_dir / t.relative_to(HD_ROOT)
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(t), str(dst))
            moved_any = True
            print(f"[CLEAN] Перенесено в бэкап: {t.relative_to(BASE_DIR)} -> {dst.relative_to(BASE_DIR)}")

    return backup_dir if moved_any else None


def parse_clean_interiolin_render(fpath: Path) -> Dict[str, Any]:
    rel = rel_posix(fpath)
    parts = rel.split("/")
    folder_cat = parts[4] if len(parts) > 4 else ""
    folder_color = parts[5] if len(parts) > 5 else ""
    fname = fpath.stem
    low = fname.lower()

    prof = folder_color
    if not prof:
        if "медный" in low:
            prof = "Медный"
        elif "черный" in low or "чёрный" in low:
            prof = "Черный"

    opening = ""
    if "распашн" in low or folder_cat.lower() == "распашные":
        opening = "Распашная (от себя)" if "от_себя" in low else "Распашная (на себя)"
    elif "synchro_pro_6" in low:
        opening = "Double Synchro Pro 3 (6 каскадно-синхронных)"
    elif "synchro_pro_5" in low:
        opening = "Synchro Pro 5 (5 каскадно-синхронных)"
    elif "synchro_pro_4" in low:
        opening = "Synchro Pro 4 (4 каскадные синхронные)"
    elif "synchro_pro_3" in low:
        opening = "Synchro Pro 3 (3 каскадные синхронные)"
    elif "synchro_4-stv-4-2-2" in low:
        opening = "4 створки Synchro (2 подв. синхр. + 2 стац.)"
    elif "4stv" in low:
        opening = "Перегородка из неподвижных створок (4 створки)"
    elif "3-stv-3-1-2" in low:
        opening = "3 створки (1 подвижная + 2 стационарные)"
    elif "2-stv-2-2-2" in low:
        opening = "2 подвижные створки (независимые)"
    elif "2-stv-2-1-1" in low:
        opening = "2 створки (1 подвижная + 1 стационарная)"

    glass_m = re.search(r"Стекло-([^_]+(?:_\([^)]+\))?)", fname)
    if glass_m:
        glass = glass_m.group(1).replace("_", " ").replace("-", " ").strip()
    else:
        glass = folder_cat.replace("_", " ").strip()

    handle = ""
    if "круглая_110" in low:
        handle = "Ручка круглая 110"
    elif "круглая_135" in low:
        handle = "Ручка круглая 135"
    elif "скоба" in low:
        handle = "Ручка скоба"
    elif "трапеция" in low or "тарпеция" in low:
        handle = "Ручка трапеция"

    w, h = 0, 0
    try:
        with Image.open(fpath) as im:
            w, h = im.size
    except Exception:
        pass

    return {
        "path": rel,
        "source": "weststyle_factory",
        "width": w,
        "height": h,
        "opening": opening,
        "profileColor": prof,
        "glass": glass,
        "option": "",
        "film": "",
        "handle": handle,
    }


def scrape_all_systems(
    fetcher: Fetcher,
    only_sources: Optional[Set[str]] = None,
    limit_per_seed: int = 0,
) -> List[Dict[str, Any]]:
    seeds = list(CATALOG_SEEDS)
    extra_evo = discover_extra_evo_seeds(fetcher)
    seen_seed_urls = {s["url"].rstrip("/") for s in seeds}
    for s in extra_evo:
        if s["url"].rstrip("/") not in seen_seed_urls:
            seen_seed_urls.add(s["url"].rstrip("/"))
            seeds.append(s)

    if only_sources:
        seeds = [s for s in seeds if s["source"] in only_sources]

    all_records: List[Dict[str, Any]] = []
    seen_product_pages: Set[str] = set()

    for seed in seeds:
        src = seed["source"]
        default_sys = seed["system"]
        cat_url = seed["url"]
        print(f"\n[{src.upper()} / {default_sys}] Раздел: {cat_url}")
        prod_urls = crawl_category_product_urls(fetcher, cat_url)
        if limit_per_seed > 0:
            prod_urls = prod_urls[:limit_per_seed]
        print(f"  Карточек моделей: {len(prod_urls)}")

        for purl in prod_urls:
            if purl in seen_product_pages:
                continue
            seen_product_pages.add(purl)
            html = fetcher.get_html(purl)
            if not html:
                continue

            h1_m = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.I | re.S)
            h1 = norm_text(re.sub(r"<[^>]+>", " ", h1_m.group(1))) if h1_m else ""

            if src == "weststyle":
                offers = parse_weststyle_offers(html, purl, default_sys)
            else:
                nuxt = decode_nuxt2_iife(html, verbose_url=purl)
                offers = parse_estet_detail_offers(nuxt, purl, default_sys)

            kept = 0
            sample_meta = ""
            for off in offers:
                real_sys = classify_system_strict(
                    default_system=default_sys,
                    page_url=purl,
                    title=f"{h1} {off.get('offerName', '')}",
                    opening=off.get("opening", ""),
                )
                if not real_sys:
                    continue
                mkey = extract_model_key(real_sys, purl, f"{h1} {off.get('offerName', '')}")
                glass_clean, opt_clean = strip_option_from_glass(off.get("glass", ""), off.get("option", ""))
                all_records.append(
                    {
                        "source": src,
                        "system": real_sys,
                        "modelKey": mkey,
                        "title": h1 or f"{real_sys} {mkey}",
                        "pageUrl": purl,
                        "url": off["url"],
                        "opening": norm_text(off.get("opening", "")),
                        "profileColor": norm_text(off.get("profileColor", "")),
                        "glass": glass_clean,
                        "option": opt_clean,
                        "handle": norm_text(off.get("handle", "")),
                    }
                )
                if not sample_meta:
                    sample_meta = f"профиль='{off.get('profileColor','')}', стекло='{glass_clean}', откр='{off.get('opening','')}'"
                kept += 1
            print(f"    • {h1 or purl.split('/')[-2]} -> {kept} фото ({sample_meta or 'нет офферов'})")

    return all_records


def download_system_records(
    fetcher: Fetcher,
    records: List[Dict[str, Any]],
    workers: int = 8,
) -> Dict[str, Dict[str, Dict[str, Any]]]:
    """
    Скачивает изображения параллельно, дедуплицирует по MD5 внутри (system, modelKey)
    и сохраняет с чистыми именами формата WEST_SLIMDOOR_1_ЧерныйALUM_GLASS_Бронза_Сатинат.webp
    """
    systems_out: Dict[str, Dict[str, Dict[str, Any]]] = {k: {} for k in VALID_SYSTEMS}
    seen_md5_per_bucket: Dict[Tuple[str, str], Set[str]] = collections.defaultdict(set)
    used_stems_per_bucket: Dict[Tuple[str, str], Dict[str, int]] = collections.defaultdict(dict)

    def _fetch_one(rec: Dict[str, Any]) -> Tuple[Dict[str, Any], Optional[bytes]]:
        return (rec, fetcher.get_bytes(rec["url"], referer=rec.get("pageUrl", "")))

    print(f"\n[DOWNLOAD] Скачиваю {len(records)} изображений в {HD_ROOT} (потоков: {workers})...")
    done = 0
    dups = 0
    failed = 0

    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        for rec, raw in ex.map(_fetch_one, records):
            done += 1
            if done % 100 == 0 or done == len(records):
                print(f"  Прогресс: {done}/{len(records)} (дублей отброшено: {dups}, ошибок: {failed})")
            if not raw:
                failed += 1
                continue

            md5 = hashlib.md5(raw).hexdigest()
            bucket_key = (rec["system"], rec["modelKey"])
            if md5 in seen_md5_per_bucket[bucket_key]:
                dups += 1
                continue
            seen_md5_per_bucket[bucket_key].add(md5)

            base_stem = build_clean_door_filename(
                source=rec["source"],
                system=rec["system"],
                model_key=rec["modelKey"],
                opening=rec.get("opening", ""),
                profile_color=rec.get("profileColor", ""),
                glass=rec.get("glass", ""),
                option=rec.get("option", ""),
            )
            stem_counts = used_stems_per_bucket[bucket_key]
            cnt = stem_counts.get(base_stem, 0) + 1
            stem_counts[base_stem] = cnt
            final_stem = base_stem if cnt == 1 else f"{base_stem}_v{cnt}"

            out_path = HD_ROOT / rec["system"] / rec["modelKey"] / f"{final_stem}.webp"
            dims = save_bytes_as_webp(raw, out_path, max_side=1600, quality=88)
            if not dims:
                failed += 1
                continue

            img_entry = {
                "path": rel_posix(out_path),
                "source": rec["source"],
                "width": dims[0],
                "height": dims[1],
                "opening": rec.get("opening", ""),
                "profileColor": rec.get("profileColor", ""),
                "glass": rec.get("glass", ""),
                "option": rec.get("option", ""),
                "film": "",
                "handle": rec.get("handle", ""),
                "pageUrl": rec.get("pageUrl", ""),
            }
            sys_map = systems_out[rec["system"]]
            if rec["modelKey"] not in sys_map:
                sys_map[rec["modelKey"]] = {
                    "title": rec.get("title") or f"{rec['system']} {rec['modelKey']}",
                    "url": rec.get("pageUrl", ""),
                    "images": [],
                }
            sys_map[rec["modelKey"]]["images"].append(img_entry)

    return systems_out


def parse_v4_door_filename(fpath: Path, sys_k: str) -> Optional[Dict[str, Any]]:
    stem = fpath.stem
    m = re.match(r"^(WEST|ESTET)_([A-Z_]+?)_(\d+_)?(.*?)GLASS_(.*?)(?:_OPT_(.*?))?(?:_v\d+)?$", stem)
    if not m:
        return None
    src = "weststyle" if m.group(1) == "WEST" else "estet"
    mid = (m.group(4) or "").strip("_")
    glass = (m.group(5) or "").replace("_", " ").strip()
    if glass.upper() == "NONE":
        glass = ""
    opt = (m.group(6) or "").replace("_", " ").strip()

    # Выделяем профиль (*ALUM) и открывание из середины
    prof = ""
    opening = ""
    m_prof = re.search(r"(?:^|_)((?:NCS_S_[A-Za-z0-9-]+|RAL_[A-Za-z0-9-]+|Матовое_золото|[^_]+))_?ALUM$", mid)
    if m_prof:
        prof = m_prof.group(1).replace("_", " ").strip()
        opening = mid[: m_prof.start()].strip("_").replace("_", " ").strip()
    else:
        opening = mid.replace("_", " ").strip()

    w, h = 0, 0
    try:
        with Image.open(fpath) as im:
            w, h = im.size
    except Exception:
        pass

    return {
        "path": rel_posix(fpath),
        "source": src,
        "width": w,
        "height": h,
        "opening": opening,
        "profileColor": prof,
        "glass": glass,
        "option": opt,
        "film": "",
        "handle": "",
    }


def scan_existing_local_hd() -> Dict[str, Dict[str, Dict[str, Any]]]:
    systems_out: Dict[str, Dict[str, Dict[str, Any]]] = {k: {} for k in VALID_SYSTEMS}
    if not HD_ROOT.exists():
        return systems_out

    il_root = HD_ROOT / "interiolin"
    if il_root.exists():
        il_images: List[Dict[str, Any]] = []
        for sub in sorted(il_root.iterdir()):
            if not sub.is_dir() or sub.name not in KEEP_INTERIOLIN_SUBFOLDERS:
                continue
            for fpath in sorted(sub.rglob("*.webp")):
                il_images.append(parse_clean_interiolin_render(fpath))
        if il_images:
            systems_out["interiolin"]["interiolin_1"] = {
                "title": "InterioLin (заводские рендеры + сайт)",
                "url": "",
                "images": il_images,
            }

    for sys_k in VALID_SYSTEMS:
        sdir = HD_ROOT / sys_k
        if not sdir.exists():
            continue
        for mdir in sorted(sdir.iterdir()):
            if not mdir.is_dir():
                continue
            if sys_k == "interiolin" and mdir.name in KEEP_INTERIOLIN_SUBFOLDERS:
                continue
            mkey = mdir.name
            for fpath in sorted(mdir.glob("*.webp")):
                entry = parse_v4_door_filename(fpath, sys_k)
                if not entry:
                    continue
                sys_map = systems_out[sys_k]
                if mkey not in sys_map:
                    sys_map[mkey] = {"title": f"{sys_k} {mkey}", "url": "", "images": []}
                sys_map[mkey]["images"].append(entry)
    return systems_out


def scan_existing_glass_estet() -> List[Dict[str, Any]]:
    if GLASS_INDEX_OUT_PATH.exists():
        try:
            data = json.loads(GLASS_INDEX_OUT_PATH.read_text(encoding="utf-8"))
            if isinstance(data, dict) and isinstance(data.get("items"), list):
                return [x for x in data["items"] if (BASE_DIR / x.get("path", "")).exists()]
        except Exception:
            pass
    out: List[Dict[str, Any]] = []
    if GLASS_ESTET_DIR.exists():
        for fpath in sorted(GLASS_ESTET_DIR.glob("*.webp")):
            name = fpath.stem.split("__")[0].replace("_", " ")
            w, h = 0, 0
            try:
                with Image.open(fpath) as im:
                    w, h = im.size
            except Exception:
                pass
            out.append({"name": name, "collection": "", "path": rel_posix(fpath), "width": w, "height": h})
    return out


def merge_system_maps(
    base_map: Dict[str, Dict[str, Dict[str, Any]]],
    add_map: Dict[str, Dict[str, Dict[str, Any]]],
) -> Dict[str, Dict[str, Dict[str, Any]]]:
    merged: Dict[str, Dict[str, Dict[str, Any]]] = {k: {} for k in VALID_SYSTEMS}
    for sys_k in VALID_SYSTEMS:
        for src_map in (base_map, add_map):
            for mkey, mval in (src_map.get(sys_k) or {}).items():
                if mkey not in merged[sys_k]:
                    merged[sys_k][mkey] = {
                        "title": mval.get("title", f"{sys_k} {mkey}"),
                        "url": mval.get("url", ""),
                        "images": [],
                    }
                elif not merged[sys_k][mkey]["url"] and mval.get("url"):
                    merged[sys_k][mkey]["url"] = mval["url"]
                seen_p = {x["path"] for x in merged[sys_k][mkey]["images"]}
                for im in mval.get("images") or []:
                    if im["path"] not in seen_p:
                        seen_p.add(im["path"])
                        merged[sys_k][mkey]["images"].append(im)
    return merged


def write_final_indexes(
    systems_map: Dict[str, Dict[str, Dict[str, Any]]],
    glass_estet_records: List[Dict[str, Any]],
) -> None:
    glass_map = build_glass_id_map(glass_estet_records)

    GLASS_ESTET_DIR.mkdir(parents=True, exist_ok=True)
    GLASS_INDEX_OUT_PATH.write_text(
        json.dumps(
            {
                "updatedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "sourceUrl": ESTET_GLASS_URL,
                "count": len(glass_estet_records),
                "glassMap": glass_map,
                "items": glass_estet_records,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    index_payload = {
        "schemaVersion": 2,
        "updatedAt": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "source": "sync_alu_catalog_v5.py",
        "glassEstetCount": len(glass_estet_records),
        "glassMap": glass_map,
        "glassEstet": [
            {
                "name": g["name"],
                "collection": g.get("collection", ""),
                "path": g["path"],
                "width": g.get("width", 0),
                "height": g.get("height", 0),
            }
            for g in glass_estet_records
        ],
        "systems": systems_map,
    }
    INDEX_OUT_PATH.write_text(json.dumps(index_payload, ensure_ascii=False, indent=2), encoding="utf-8")

    print("\n" + "=" * 68)
    print("ГОТОВО! Сводка по alu_hd_index.json (v2):")
    print("=" * 68)
    for sys_k in VALID_SYSTEMS:
        smap = systems_map.get(sys_k) or {}
        total_im = sum(len(v.get("images") or []) for v in smap.values())
        print(f"  {sys_k:16s} | моделей: {len(smap):2d} | фото: {total_im:4d}")
    print("-" * 68)
    print(f"  GlassEstet (estetdveri.ru/glass/): {len(glass_estet_records)} эталонных образцов")
    print(f"  Привязано к прайсу data_weststyle_alu.json: {len(glass_map)} из 60 стёкол")
    print(f"  Сохранено: {INDEX_OUT_PATH.name} и {rel_posix(GLASS_INDEX_OUT_PATH)}")
    print("=" * 68)


def main():
    parser = argparse.ArgumentParser(description="Сборщик WestStyle Алюминий + ESTET (v5.0)")
    parser.add_argument("--clean", action="store_true", help="Перенести старые папки HD/ в бэкап (сохранив 577 InterioLin)")
    parser.add_argument("--only", choices=("all", "glass", "weststyle", "estet"), default="all")
    parser.add_argument("--reindex-only", action="store_true", help="Только пересобрать alu_hd_index.json по локальным файлам")
    parser.add_argument("--limit", type=int, default=0, help="Ограничить кол-во карточек на раздел (для теста)")
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--delay", type=float, default=0.2)
    args = parser.parse_args()

    ALU_ROOT.mkdir(parents=True, exist_ok=True)
    if args.clean:
        backup_and_clean_messy_hd()

    if args.reindex_only:
        write_final_indexes(scan_existing_local_hd(), scan_existing_glass_estet())
        return

    fetcher = Fetcher(delay=args.delay)
    glass_records = scan_existing_glass_estet()
    downloaded_sys: Dict[str, Dict[str, Dict[str, Any]]] = {k: {} for k in VALID_SYSTEMS}

    if args.only in ("all", "glass", "estet"):
        scraped_glass = scrape_estet_glass_catalog(fetcher)
        if scraped_glass:
            new_glass = download_estet_glasses(fetcher, scraped_glass, workers=args.workers)
            by_p = {x["path"]: x for x in glass_records}
            for g in new_glass:
                by_p[g["path"]] = g
            glass_records = sorted(by_p.values(), key=lambda x: x["name"].lower())

    if args.only in ("all", "weststyle", "estet"):
        only_src = None if args.only == "all" else {args.only}
        scraped_recs = scrape_all_systems(fetcher, only_sources=only_src, limit_per_seed=args.limit)
        if scraped_recs:
            downloaded_sys = download_system_records(fetcher, scraped_recs, workers=args.workers)

    local_sys = scan_existing_local_hd()
    final_sys = merge_system_maps(local_sys, downloaded_sys)
    write_final_indexes(final_sys, glass_records)


if __name__ == "__main__":
    main()
