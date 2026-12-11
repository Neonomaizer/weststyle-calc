#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Шаг 3 (межкомнатные двери WestStyle): Точечная докачка недостающих реальных фото плёнок
и редких стёкол с estetdveri.ru по подтверждённой карте estet_model_map.json.

Что делает скрипт:
  1. Читает estet_model_map.json (из Шага 2), estet_missing_matrix.json (из Шага 1) и photos_index.json.
  2. Автоматически объединяет суффиксы стёкол (например «SE 2 Etereo Glass» -> «SE 2»), чтобы
     каждая карточка ESTET скачивалась ровно 1 раз и складывалась в папку базовой модели.
  3. Поддерживает все форматы карточек Bitrix на estetdveri.ru:
     • offersImages + configurator (как на WestStyle)
     • JCCatalogElement / OFFERS + SKU_PROPS
     • HTML-блоки SKU / галереи
  4. Отбирает ТОЛЬКО нужные реальные фото:
     • недостающие плёнки из estet_missing_matrix.json (по точным правилам app.js)
     • редкие стёкла (Кафедральное, Etereo Glass, Dragon Glass, Дихроик/Дихроник, Рифлёное, Фацет)
  5. Удаляет дубликаты по пиксельному MD5 (сравнивая и с уже лежащими в папке фото),
     конвертирует в оптимизированный WebP (до 1280 px) и кладёт в:
       img/WestStyle/<Коллекция>/<Модель>/<файл>.webp
  6. Делает бэкап photos_index.json в %TEMP% и дописывает новые записи в photos_index.json.

Запуск:
  # 1. Быстрая проверка на первых 5 моделях без скачивания (покажет, сколько реальных фото нашлось):
  python estet_fetch_missing_photos.py --dry-run --limit 5

  # 2. Проверить весь список без скачивания:
  python estet_fetch_missing_photos.py --dry-run

  # 3. Скачать все найденные реальные фото в WebP и обновить photos_index.json:
  python estet_fetch_missing_photos.py
"""

import argparse
import hashlib
import html as html_lib
import io
import json
import os
import re
import shutil
import sys
import tempfile
import time
from collections import defaultdict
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
    print("Установите Pillow: pip install pillow requests")
    sys.exit(1)

DEFAULT_REPO_ROOT = r"C:\Users\NNMZ\Documents\GitHub\weststyle-calc"
WEBP_QUALITY = 88
MAX_DIM = 1280

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}

GLASS_SUFFIX_RE = re.compile(
    r"\s+(?:etereo\s*glass|dragon\s*glass|фацет(?:\s+сатинат|\s+зеркальный)?|"
    r"рифл[её]н[а-я]*|рефл[её]н[а-я]*|стекло\b.*|зеркало\b.*)$",
    re.I,
)

RARE_GLASS_RE = re.compile(
    r"кафедральн|etereo|этерео|dragon|драгон|дихрои|дихрони|aurum|аурум|"
    r"estriado|stopsol|рифл[её]н|рефл[её]н|фацет|кризет|уф",
    re.I,
)


def make_session():
    s = requests.Session()
    s.headers.update(HEADERS)
    return s


def fetch_html(session, url, timeout=22, retries=2):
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


def fetch_bytes(session, url, timeout=22, retries=2):
    for attempt in range(retries + 1):
        try:
            r = session.get(url, timeout=timeout, allow_redirects=True)
            if r.status_code == 200 and len(r.content) > 600:
                return r.content
            if r.status_code in (403, 429, 503):
                time.sleep(1.2 * (attempt + 1))
                continue
            return b""
        except Exception:
            if attempt < retries:
                time.sleep(0.8 * (attempt + 1))
    return b""


def clean_text(s):
    s = re.sub(r"<[^>]+>", " ", str(s or ""))
    s = html_lib.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def norm_rel(p):
    return str(p or "").replace("\\", "/").lstrip("./")


def fix_common_typos(val):
    s = str(val or "").replace("ё", "е").replace("Ё", "Е")
    s = re.sub(r"indastrial|indusrial", "industrial", s, flags=re.I)
    s = re.sub(r"tuch", "touch", s, flags=re.I)
    s = re.sub(r"софт[\s_-]*тач", "soft touch", s, flags=re.I)
    s = re.sub(r"coverfleks|koverfleks|коверфлекс", "coverflex", s, flags=re.I)
    s = re.sub(r"emleir|emleier|emlaer|емлеер|эмлеер|емлейер|эмлейер", "emlayer", s, flags=re.I)
    s = re.sub(r"vudeks|woodex", "вудекс", s, flags=re.I)
    s = re.sub(r"venecia|veneciya", "venezia", s, flags=re.I)
    s = re.sub(r"ekzotika", "экзотика", s, flags=re.I)
    s = re.sub(r"дихроик", "дихроник", s, flags=re.I)
    return s.strip()


def norm_token(s):
    s = str(s or "").lower().replace("ё", "е")
    s = re.sub(r"\.(jpe?g|png|webp)$", "", s, flags=re.I)
    s = re.sub(r"межкомнатная[\s_-]*дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"[-_]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def detect_series_tag(text):
    low = norm_token(fix_common_typos(text))
    if not low:
        return ""
    if re.search(r"\bemlayer\b", low):
        return "emlayer"
    if re.search(r"\bcoverflex\b", low):
        return "coverflex"
    if re.search(r"\bsoft\s*touch\b|\bсофт\b", low):
        return "soft touch"
    if re.search(r"\bвудекс\b", low):
        return "вудекс"
    if re.search(r"\b(?:ral|ncs)\s*\d{3,4}\b|\bэмаль\b", low):
        return "enamel"
    return ""


def strip_series_and_tech(text):
    s = norm_token(fix_common_typos(text))
    s = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", s)
    s = re.sub(r"\([^)]*\)", " ", s)
    s = re.sub(r"\b(?:emlayer|coverflex|soft\s*touch|touch|софт|вудекс|пвх|эмаль|экошпон|клен|fl|фл|мат|мч)\b", " ", s, flags=re.I)
    s = re.sub(r"(?:^|\s)(?:ст\.?|стекл[оа]?)\s*(?:№\s*)?\d+(?=\s|$)", " ", s, flags=re.I)
    return re.sub(r"\s+", " ", s).strip()


def match_estet_film_to_missing(estet_film_raw, estet_series_raw, missing_item):
    """Строгое сопоставление плёнки ESTET с недостающей плёнкой WestStyle (совместимо с app.js)."""
    ws_color = missing_item.get("color") or ""
    ws_series = missing_item.get("series") or ""

    color_target = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+$", "", norm_token(fix_common_typos(ws_color))).strip()
    color_target = re.sub(r"\([^)]*\)", "", color_target).strip()
    if not color_target:
        return False

    ef_raw = norm_token(fix_common_typos(estet_film_raw))
    es_raw = norm_token(fix_common_typos(estet_series_raw))
    if not ef_raw:
        return False

    want_series = detect_series_tag(ws_series)
    # На ESTET серии плёнок брендированы как «Boonlayer Wood / Soft touch / Ultratex / Loft» —
    # это маркетинговые названия тех же плёнок WestStyle (Coverflex / Emlayer / Вудекс / Soft touch),
    # поэтому конфликт серии проверяем только если ESTET не использует бренд Boonlayer
    es_is_boonlayer = "boonlayer" in es_raw
    rec_series = "" if es_is_boonlayer else detect_series_tag(ef_raw + " " + es_raw)
    if want_series and rec_series and want_series != rec_series:
        return False

    want_cv = bool(re.search(r"(?:^|\s)cv(?:\s|$)", color_target, re.I))
    rec_cv = bool(re.search(r"(?:^|\s)cv(?:\s|$)", ef_raw + " " + es_raw, re.I))
    if want_cv != rec_cv:
        return False

    ct_clean = strip_series_and_tech(color_target) or color_target
    ef_clean = strip_series_and_tech(ef_raw) or ef_raw
    if not ct_clean or not ef_clean:
        return False

    if ef_clean == ct_clean:
        return True

    # Для однословных цветов ("серый", "белый", "бежевый") — ТОЛЬКО точное совпадение!
    if " " not in ct_clean:
        return False

    # Для составных названий ("иссинская глина", "цветущий миндаль", "дуб эссе")
    if len(ef_clean) >= 5 and (ef_clean in ct_clean or ct_clean in ef_clean):
        if " " not in ef_clean and len(ef_clean) < 7:
            return False
        return True
    return False


def sanitize_segment(name):
    s = str(name or "").strip()
    s = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", s)
    s = re.sub(r"\([^)]*\)", "", s).strip()
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", s)
    s = re.sub(r"\s+", "_", s)
    s = re.sub(r"_+", "_", s).strip("._- ")
    if len(s) > 72:
        h = hashlib.md5(s.encode("utf-8", errors="ignore")).hexdigest()[:6]
        s = s[:64].rstrip("._-") + "_" + h
    return s or "item"


def extract_js_json_object(html_txt, var_name):
    m = re.search(rf"\b(?:const|let|var)\s+{re.escape(var_name)}\s*=\s*(\{{)", html_txt)
    if not m:
        return None
    dec = json.JSONDecoder()
    try:
        obj, _ = dec.raw_decode(html_txt, m.start(1))
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def extract_bitrix_jc_object(html_txt):
    """Извлекает JSON-аргумент из new JCCatalogElement({...}) или BX.Catalog.Element."""
    for pat in (
        r"new\s+JCCatalogElement\s*\(\s*(\{)",
        r"new\s+JCCatalogSection\s*\(\s*(\{)",
        r"window\.arOffers\s*=\s*(\{)",
    ):
        m = re.search(pat, html_txt)
        if not m:
            continue
        dec = json.JSONDecoder()
        try:
            obj, _ = dec.raw_decode(html_txt, m.start(1))
            if isinstance(obj, dict) and (obj.get("OFFERS") or obj.get("SKU_PROPS")):
                return obj
        except Exception:
            # В Bitrix иногда используют одинарные кавычки — мягкий fallback
            pass
    return None


def classify_prop_role(prop_name):
    low = prop_name.lower().replace("ё", "е")
    if any(k in low for k in ("стекл", "остекл", "вставк", "зеркал")):
        return "glass"
    if any(k in low for k in ("кромк", "торц", "молдинг")):
        return "edge"
    if any(k in low for k in ("открыван", "исполнен", "систем", "створк", "cтворк")):
        return "opening"
    if any(k in low for k in ("профил", "алюмин")):
        return "profileColor"
    if any(k in low for k in ("высот", "ширин", "размер", "толщин")):
        return "size"
    if any(k in low for k in ("покрыт", "серия", "материал", "тип отделк")):
        return "series"
    if any(k in low for k in ("цвет", "пленк", "отделк", "декор")):
        return "film"
    return "other"



def _split_js_top_level(s, sep=","):
    parts = []
    cur = []
    depth = 0
    in_str = None
    i = 0
    n = len(s)
    while i < n:
        c = s[i]
        if in_str:
            cur.append(c)
            if c == "\\" and i + 1 < n:
                i += 1
                cur.append(s[i])
            elif c == in_str:
                in_str = None
        else:
            if c in ('"', "'"):
                in_str = c
                cur.append(c)
            elif c in "([{":
                depth += 1
                cur.append(c)
            elif c in ")]}":
                depth -= 1
                cur.append(c)
            elif c == sep and depth == 0:
                parts.append("".join(cur).strip())
                cur = []
            else:
                cur.append(c)
        i += 1
    tail = "".join(cur).strip()
    if tail or parts:
        parts.append(tail)
    return parts


def _decode_js_str(tok):
    if tok.startswith('"') and tok.endswith('"'):
        try:
            return json.loads(tok)
        except Exception:
            return tok[1:-1]
    if tok.startswith("'") and tok.endswith("'"):
        inner = tok[1:-1].replace('\\"', '"').replace('"', '\\"').replace("\\'", "'")
        try:
            return json.loads('"' + inner + '"')
        except Exception:
            return tok[1:-1]
    return tok


def _parse_js_arg_val(tok):
    if tok in ("null", "void 0", "undefined", ""):
        return None
    if tok == "true":
        return True
    if tok == "false":
        return False
    if tok == "{}":
        return {}
    if tok == "[]":
        return []
    am = re.match(r"^Array\((\d+)\)$", tok)
    if am:
        return [None] * int(am.group(1))
    if tok.startswith(('"', "'")):
        return _decode_js_str(tok)
    try:
        if "." in tok or "e" in tok.lower():
            return float(tok)
        return int(tok)
    except Exception:
        return tok


class _NuxtJSEval:
    def __init__(self, s, env):
        self.s = s
        self.n = len(s)
        self.i = 0
        self.env = env

    def skip_ws(self):
        while self.i < self.n and self.s[self.i] in " \t\r\n":
            self.i += 1

    def parse_val(self):
        self.skip_ws()
        if self.i >= self.n:
            return None
        c = self.s[self.i]
        if c == "{":
            return self.parse_obj()
        if c == "[":
            return self.parse_arr()
        if c in ('"', "'"):
            return self.parse_str()
        if c in "-0123456789":
            return self.parse_num()
        if self.s.startswith("void 0", self.i):
            self.i += 6
            return None
        m_id = re.match(r"[A-Za-z_$][A-Za-z0-9_$]*", self.s[self.i:])
        if m_id:
            ident = m_id.group(0)
            self.i += len(ident)
            if ident in ("null", "undefined"):
                return None
            if ident == "true":
                return True
            if ident == "false":
                return False
            if ident == "Array" and self.i < self.n and self.s[self.i] == "(":
                ep = self.s.find(")", self.i)
                cnt = int(self.s[self.i + 1:ep]) if ep != -1 and self.s[self.i + 1:ep].isdigit() else 0
                self.i = (ep + 1) if ep != -1 else self.n
                return [None] * cnt
            return self.env.get(ident, ident)
        return None

    def parse_str(self):
        q = self.s[self.i]
        start = self.i
        self.i += 1
        while self.i < self.n:
            ch = self.s[self.i]
            if ch == "\\":
                self.i += 2
                continue
            if ch == q:
                self.i += 1
                break
            self.i += 1
        return _decode_js_str(self.s[start:self.i])

    def parse_num(self):
        m_num = re.match(r"-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?", self.s[self.i:])
        if not m_num:
            self.i += 1
            return 0
        tok = m_num.group(0)
        self.i += len(tok)
        return float(tok) if ("." in tok or "e" in tok.lower()) else int(tok)

    def parse_arr(self):
        self.i += 1
        arr = []
        while self.i < self.n:
            self.skip_ws()
            if self.i < self.n and self.s[self.i] == "]":
                self.i += 1
                break
            arr.append(self.parse_val())
            self.skip_ws()
            if self.i < self.n and self.s[self.i] == ",":
                self.i += 1
        return arr

    def parse_obj(self):
        self.i += 1
        obj = {}
        while self.i < self.n:
            self.skip_ws()
            if self.i < self.n and self.s[self.i] == "}":
                self.i += 1
                break
            if self.s[self.i] in ('"', "'"):
                key = self.parse_str()
            else:
                m_k = re.match(r"[A-Za-z0-9_$-]+", self.s[self.i:])
                key = m_k.group(0) if m_k else ""
                self.i += len(key)
            self.skip_ws()
            if self.i < self.n and self.s[self.i] == ":":
                self.i += 1
            val = self.parse_val()
            obj[key] = val
            self.skip_ws()
            if self.i < self.n and self.s[self.i] == ",":
                self.i += 1
        return obj


def extract_nuxt_detail_specs(html_txt):
    """
    Чисто-Python декодер Nuxt 2 `window.__NUXT__=(function(a,b,...){...return {...}}(v1,v2,...))`
    для карточек estetdveri.ru. Извлекает DetailSpecifications (offers + props) без Node.js.
    """
    m = re.search(r"window\.__NUXT__\s*=\s*\(\s*function\s*\(([^)]*)\)\s*\{", html_txt)
    if not m:
        return None
    params = [p.strip() for p in m.group(1).split(",") if p.strip()]
    n = len(html_txt)
    i = m.end()
    depth = 1
    in_str = None
    while i < n and depth > 0:
        ch = html_txt[i]
        if in_str:
            if ch == "\\":
                i += 2
                continue
            if ch == in_str:
                in_str = None
        else:
            if ch in ('"', "'"):
                in_str = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
        i += 1
    if depth != 0:
        return None
    body = html_txt[m.end():i - 1]

    j = i
    while j < n and html_txt[j] in " \t\r\n":
        j += 1
    if j >= n or html_txt[j] != "(":
        return None
    arg_start = j + 1
    j += 1
    adepth = 1
    in_str = None
    while j < n and adepth > 0:
        ch = html_txt[j]
        if in_str:
            if ch == "\\":
                j += 2
                continue
            if ch == in_str:
                in_str = None
        else:
            if ch in ('"', "'"):
                in_str = ch
            elif ch == "(":
                adepth += 1
            elif ch == ")":
                adepth -= 1
        j += 1
    if adepth != 0:
        return None
    args_str = html_txt[arg_start:j - 1]

    arg_tokens = _split_js_top_level(args_str, ",")
    env = {}
    for idx, pname in enumerate(params):
        env[pname] = _parse_js_arg_val(arg_tokens[idx]) if idx < len(arg_tokens) else None

    ret_idx = body.find("return {")
    if ret_idx == -1:
        ret_idx = body.find("return{")
    if ret_idx == -1:
        return None
    preamble = body[:ret_idx]
    ret_expr = body[ret_idx + 6:].strip()

    for stmt in _split_js_top_level(preamble, ";"):
        if not stmt or "=" not in stmt:
            continue
        eq = stmt.find("=")
        lhs = stmt[:eq].strip()
        rhs = stmt[eq + 1:].strip()
        m_arr = re.match(r"^([A-Za-z_$][A-Za-z0-9_$]*)\[(\d+)\]$", lhs)
        if m_arr:
            vn, ii = m_arr.group(1), int(m_arr.group(2))
            tgt = env.get(vn)
            if isinstance(tgt, list) and ii < len(tgt):
                try:
                    tgt[ii] = _NuxtJSEval(rhs, env).parse_val()
                except Exception:
                    pass
            continue
        m_prop = re.match(r"^([A-Za-z_$][A-Za-z0-9_$]*)\.([A-Za-z_$][A-Za-z0-9_$]*)$", lhs)
        if m_prop:
            vn, pn = m_prop.group(1), m_prop.group(2)
            tgt = env.get(vn)
            if isinstance(tgt, dict):
                try:
                    tgt[pn] = _NuxtJSEval(rhs, env).parse_val()
                except Exception:
                    pass

    ds_m = re.search(r"DetailSpecifications\s*:\s*\{", ret_expr)
    if not ds_m:
        return None
    return _NuxtJSEval(ret_expr[ds_m.end() - 1:], env).parse_obj()


def parse_estet_product_variants(page_html, page_url):
    """
    Извлекает все визуальные комбинации (плёнка + серия + стекло + кромка + URL картинки)
    с карточки товара на estetdveri.ru.
    """
    parsed = urlparse(page_url)
    base_origin = f"{parsed.scheme}://{parsed.netloc}"
    variants = []
    seen_urls = set()

    def add_var(img_url, film="", series="", glass="", edge="", raw_label=""):
        if not img_url:
            return
        full_u = urljoin(base_origin, str(img_url).replace("\\/", "/").strip())
        low_u = full_u.lower()
        if any(b in low_u for b in ("logo", "icon", "placeholder", "no_photo", ".svg")):
            return
        sig = (full_u, film.lower(), glass.lower())
        if sig in seen_urls:
            return
        seen_urls.add(sig)
        variants.append({
            "imageUrl": full_u,
            "film": clean_text(film),
            "series": clean_text(series),
            "glass": clean_text(glass),
            "edge": clean_text(edge),
            "rawLabel": clean_text(raw_label),
        })

    # --- Способ 0: Nuxt 2 window.__NUXT__ -> DetailSpecifications (основной формат estetdveri.ru!) ---
    ds = extract_nuxt_detail_specs(page_html)
    if isinstance(ds, dict) and isinstance(ds.get("offers"), list) and ds["offers"]:
        props_cfg = ds.get("props") or {}
        prop_meta = {}
        for pid, pdata in props_cfg.items():
            if not isinstance(pdata, dict):
                continue
            pname = clean_text(pdata.get("title") or pdata.get("NAME") or "")
            role = classify_prop_role(pname)
            imap = {}
            for it in (pdata.get("items") or []):
                if not isinstance(it, dict):
                    continue
                k = str(it.get("key") or "")
                nm = clean_text(it.get("name") or "")
                dc = clean_text(it.get("description") or "")
                if k:
                    imap[k] = (nm, dc)
            prop_meta[str(pid)] = (role, pname, imap)

        nuxt_raw = []
        for off in ds["offers"]:
            if not isinstance(off, dict):
                continue
            imgs = off.get("images") or []
            if isinstance(imgs, str):
                imgs = [imgs]
            pic = next((u for u in imgs if isinstance(u, str) and u.strip()), "")
            if not pic:
                continue

            rec = {"film": "", "series": "", "glass": "", "edge": "", "opening": ""}
            raw_props = off.get("props") or []
            pairs = []
            if isinstance(raw_props, list):
                for pdict in raw_props:
                    if isinstance(pdict, dict):
                        pairs.extend(pdict.items())
            elif isinstance(raw_props, dict):
                pairs.extend(raw_props.items())

            for pid, val_key in pairs:
                role, _, imap = prop_meta.get(str(pid), ("other", "", {}))
                nm, dc = imap.get(str(val_key), (str(val_key), ""))
                if role == "film":
                    rec["film"] = dc or nm
                    if dc and nm and nm.lower() != dc.lower():
                        rec["series"] = nm
                elif role == "glass":
                    if nm and dc and dc.lower() not in nm.lower() and len(dc) < 40:
                        rec["glass"] = f"{nm} {dc}".strip()
                    else:
                        rec["glass"] = nm or dc
                elif role in ("edge", "opening"):
                    rec[role] = nm or dc
                elif role == "series":
                    rec["series"] = nm or dc

            nuxt_raw.append((pic, rec, off.get("id")))

        # Для межкомнатных дверей отсекаем двустворчатые (bivalve), если есть одностворчатые фото
        has_single = any("двуствор" not in (r["opening"] or "").lower() for _, r, _ in nuxt_raw)
        for pic, rec, oid in nuxt_raw:
            if has_single and "двуствор" in (rec["opening"] or "").lower():
                continue
            add_var(pic, rec["film"], rec["series"], rec["glass"], rec["edge"], f"nuxt:{oid}")
        if variants:
            return variants, "nuxt_ssr"

    # --- Способ 1: offersImages + configurator (фирменный конфигуратор WestStyle / ESTET) ---
    offers = extract_js_json_object(page_html, "offersImages")
    config = extract_js_json_object(page_html, "configurator")
    if offers and config:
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
            pic = odata.get("DETAIL_PICTURE") or odata.get("PREVIEW_PICTURE") or ""
            if not pic:
                continue
            rec = {"film": "", "series": "", "glass": "", "edge": ""}
            raw_props = odata.get("PROPERTIES") or {}
            if isinstance(raw_props, dict):
                for pid, vid in raw_props.items():
                    role, _, imap = prop_meta.get(str(pid), ("other", "", {}))
                    val = imap.get(str(vid), str(vid))
                    if role in rec and val:
                        rec[role] = val
            add_var(pic, rec["film"], rec["series"], rec["glass"], rec["edge"], f"offer:{oid}")
        if variants:
            return variants, "offersImages+configurator"

    # --- Способ 2: Стандартный Bitrix JCCatalogElement (OFFERS + SKU_PROPS) ---
    jc = extract_bitrix_jc_object(page_html)
    if jc and isinstance(jc.get("OFFERS"), list):
        # Строим справочник значений SKU_PROPS
        sku_vals = {}
        sku_roles = {}
        raw_sku_props = jc.get("SKU_PROPS") or []
        if isinstance(raw_sku_props, dict):
            raw_sku_props = list(raw_sku_props.values())
        for sp in raw_sku_props:
            if not isinstance(sp, dict):
                continue
            pid = str(sp.get("ID") or sp.get("CODE") or "")
            prop_key = f"PROP_{pid}" if pid.isdigit() else pid
            pname = clean_text(sp.get("NAME", ""))
            sku_roles[prop_key] = classify_prop_role(pname)
            vmap = {}
            vals = sp.get("VALUES") or {}
            if isinstance(vals, dict):
                for vid, vobj in vals.items():
                    if isinstance(vobj, dict):
                        vmap[str(vid)] = clean_text(vobj.get("NAME", str(vid)))
            sku_vals[prop_key] = vmap

        for off in jc["OFFERS"]:
            if not isinstance(off, dict):
                continue
            pic = ""
            for k in ("DETAIL_PICTURE", "PREVIEW_PICTURE"):
                pv = off.get(k)
                if isinstance(pv, dict) and pv.get("SRC"):
                    pic = pv["SRC"]
                    break
                elif isinstance(pv, str) and pv:
                    pic = pv
                    break
            if not pic and isinstance(off.get("SLIDER"), list) and off["SLIDER"]:
                s0 = off["SLIDER"][0]
                pic = s0.get("SRC", "") if isinstance(s0, dict) else str(s0)
            if not pic:
                continue

            rec = {"film": "", "series": "", "glass": "", "edge": ""}
            tree = off.get("TREE") or {}
            if isinstance(tree, dict):
                for pk, vid in tree.items():
                    role = sku_roles.get(pk, "other")
                    val = sku_vals.get(pk, {}).get(str(vid), "")
                    if role in rec and val:
                        rec[role] = val
            # Также пробуем извлечь из NAME оффера
            oname = clean_text(off.get("NAME", ""))
            add_var(pic, rec["film"], rec["series"], rec["glass"], rec["edge"], oname)
        if variants:
            return variants, "JCCatalogElement"

    # --- Способ 3: Универсальный поиск JSON-массивов офферов / data-атрибутов в HTML ---
    # Ищем объекты вида {"...": ".../upload/iblock/..."} рядом с названиями цвета/стекла
    for m in re.finditer(
        r'data-(?:img|image|src|picture)=["\']([^"\']+/upload/(?:iblock|resize_cache)/[^"\']+\.(?:webp|png|jpe?g))["\'][^>]{0,400}',
        page_html,
        re.I,
    ):
        tag = m.group(0)
        img_u = m.group(1)
        title_m = re.search(r'(?:title|data-name|data-color|alt)=["\']([^"\']+)["\']', tag, re.I)
        lbl = clean_text(title_m.group(1)) if title_m else ""
        if lbl:
            if RARE_GLASS_RE.search(lbl) or "стекл" in lbl.lower() or "зеркал" in lbl.lower():
                add_var(img_u, "", "", lbl, "", lbl)
            else:
                add_var(img_u, lbl, "", "", "", lbl)

    if variants:
        return variants, "html-data-attrs"

    return [], "none"


def compute_pixel_md5(pil_img):
    im = pil_img.convert("RGB")
    h = hashlib.md5()
    h.update(f"{im.size[0]}x{im.size[1]}:".encode("ascii"))
    h.update(im.tobytes())
    return h.hexdigest()


def collect_existing_model_md5s(repo_root, model_dir_rel):
    md5s = set()
    abs_dir = os.path.join(repo_root, model_dir_rel)
    if not os.path.isdir(abs_dir):
        return md5s
    for fn in os.listdir(abs_dir):
        if os.path.splitext(fn)[1].lower() not in (".webp", ".png", ".jpg", ".jpeg"):
            continue
        fp = os.path.join(abs_dir, fn)
        try:
            with Image.open(fp) as im:
                im.load()
                md5s.add(compute_pixel_md5(im))
        except Exception:
            pass
    return md5s


def save_bytes_as_webp(raw_bytes, dst_abs, existing_md5s):
    with Image.open(io.BytesIO(raw_bytes)) as im:
        im.load()
        w, h = im.size
        has_alpha = False
        if "A" in im.getbands():
            mn, _ = im.getchannel("A").getextrema()
            has_alpha = mn < 250
        out = im.convert("RGBA" if has_alpha else "RGB")
        if max(w, h) > MAX_DIM:
            sc = MAX_DIM / float(max(w, h))
            out = out.resize((max(1, int(round(w * sc))), max(1, int(round(h * sc)))), Image.LANCZOS)
        pmd5 = compute_pixel_md5(out)
        if pmd5 in existing_md5s:
            return None, pmd5, 0
        os.makedirs(os.path.dirname(dst_abs), exist_ok=True)
        out.save(dst_abs, format="WEBP", quality=WEBP_QUALITY, method=4)
        existing_md5s.add(pmd5)
        return dst_abs, pmd5, os.path.getsize(dst_abs)


def main():
    parser = argparse.ArgumentParser(description="Шаг 3: Точечная докачка реальных фото плёнок и редких стёкол с ESTET")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--map", default="estet_model_map.json", help="Путь к файлу карты моделей (по умолчанию estet_model_map.json)")
    parser.add_argument("--dry-run", action="store_true", help="Только просканировать карточки и показать, сколько фото найдётся (без скачивания)")
    parser.add_argument("--limit", type=int, default=0, help="Ограничить количество моделей (для быстрого теста, например --limit 5)")
    parser.add_argument("--no-rare-glass", action="store_true", help="Не докачивать дополнительные редкие стёкла (только недостающие плёнки)")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "estet_model_map.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    map_path = args.map if os.path.isabs(args.map) else os.path.join(repo_root, args.map)
    matrix_path = os.path.join(repo_root, "estet_missing_matrix.json")
    pidx_path = os.path.join(repo_root, "photos_index.json")

    if not os.path.isfile(map_path):
        print(f"[!] Не найден файл карты моделей: {map_path}")
        print("    Сохрани estet_model_map.json из estet_match_review.html в корень репозитория.")
        sys.exit(1)
    if not os.path.isfile(matrix_path):
        print(f"[!] Не найден {matrix_path}. Сначала запусти estet_audit_gaps.py.")
        sys.exit(1)

    model_map = json.load(open(map_path, encoding="utf-8"))
    matrix = json.load(open(matrix_path, encoding="utf-8"))
    missing_by_id = {m["modelId"]: m for m in (matrix.get("models") or [])}

    # Объединяем суффиксы стёкол (SE 2 Etereo Glass -> SE 2) и дедуплицируем задачи по (базовая модель, estetUrl)
    tasks_by_key = {}
    for mid, rec in (model_map.get("models") or {}).items():
        col = rec.get("collection") or ""
        raw_code = rec.get("modelCode") or ""
        base_code = GLASS_SUFFIX_RE.sub("", raw_code).strip() or raw_code
        e_url = (rec.get("estetUrl") or "").strip()
        if not e_url:
            continue

        tkey = (col.lower(), base_code.lower(), e_url)
        if tkey not in tasks_by_key:
            tasks_by_key[tkey] = {
                "collection": col,
                "modelCode": base_code,
                "estetUrl": e_url,
                "estetTitle": rec.get("estetTitle") or "",
                "needFilms": [],
                "_seenFilmKeys": set(),
            }

        m_entry = missing_by_id.get(mid) or {}
        for nf in (m_entry.get("needFromEstet") or []):
            fk = (nf.get("series", "").lower(), nf.get("color", "").lower())
            if fk not in tasks_by_key[tkey]["_seenFilmKeys"]:
                tasks_by_key[tkey]["_seenFilmKeys"].add(fk)
                tasks_by_key[tkey]["needFilms"].append(nf)

    tasks = list(tasks_by_key.values())
    if args.limit > 0:
        tasks = tasks[: args.limit]

    print("=== ШАГ 3: ДОКАЧКА РЕАЛЬНЫХ ФОТО WESTSTYLE С ESTET ===")
    print(f"Репозиторий:          {repo_root}")
    print(f"Режим:                {'DRY-RUN (только разведка)' if args.dry_run else 'APPLY (скачивание WebP + photos_index.json)'}")
    print(f"Уникальных моделей:   {len(tasks)} (после склейки суффиксов стёкол)")

    # Сканируем карточки ESTET (6 потоков)
    print("\nЧитаю карточки товаров на estetdveri.ru (6 потоков)...")
    download_plan = []
    parsers_used = defaultdict(int)
    zero_var_urls = []

    def scan_task(t):
        s = make_session()
        html_txt, final_u = fetch_html(s, t["estetUrl"])
        if not html_txt:
            return t, [], "http_error", ""
        vlist, method = parse_estet_product_variants(html_txt, final_u)
        diag = ""
        if not vlist:
            # Краткая диагностика имён JS-переменных на странице (если вдруг структура новая)
            js_vars = sorted(set(re.findall(r"\b(?:const|let|var)\s+([A-Za-z_][A-Za-z0-9_]{3,30})\s*=\s*[\{\[]", html_txt)))
            diag = ", ".join(js_vars[:12])
        return t, vlist, method, diag

    done_scan = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(scan_task, t) for t in tasks]
        for fut in as_completed(futs):
            t, vlist, method, diag = fut.result()
            parsers_used[method] += 1
            done_scan += 1
            if not vlist:
                zero_var_urls.append((t["modelCode"], t["estetUrl"], method, diag))
            else:
                # 1. Ищем недостающие плёнки
                matched_urls_for_model = set()
                for v in vlist:
                    matched_ws = None
                    for nf in t["needFilms"]:
                        if match_estet_film_to_missing(v["film"], v["series"], nf):
                            matched_ws = nf
                            break
                    is_rare_glass = (not args.no_rare_glass) and bool(RARE_GLASS_RE.search(v["glass"]))
                    if not matched_ws and not is_rare_glass:
                        continue
                    if v["imageUrl"] in matched_urls_for_model:
                        continue
                    matched_urls_for_model.add(v["imageUrl"])
                    download_plan.append({
                        "collection": t["collection"],
                        "modelCode": t["modelCode"],
                        "wsColor": matched_ws["color"] if matched_ws else v["film"],
                        "wsSeries": matched_ws["series"] if matched_ws else v["series"],
                        "glass": v["glass"],
                        "edge": v["edge"],
                        "imageUrl": v["imageUrl"],
                        "reason": "missing_film" if matched_ws else "rare_glass",
                    })
            if done_scan % 15 == 0 or done_scan == len(tasks):
                print(f"  Проверено карточек: {done_scan}/{len(tasks)} • Найдено нужных фото: {len(download_plan)}")

    by_reason = defaultdict(int)
    for it in download_plan:
        by_reason[it["reason"]] += 1

    print("\n--- РЕЗУЛЬТАТ РАЗВЕДКИ ---")
    print(f"  Методы разбора страниц: {dict(parsers_used)}")
    print(f"  Найдено недостающих реальных фото плёнок: {by_reason['missing_film']}")
    print(f"  Найдено реальных фото редких стёкол:      {by_reason['rare_glass']}")
    print(f"  ВСЕГО к скачиванию:                       {len(download_plan)}")

    if zero_var_urls:
        print(f"\n  [!] Карточек без найденных вариантов: {len(zero_var_urls)}")
        for mc, u, meth, diag in zero_var_urls[:5]:
            print(f"      - {mc} ({meth}): {u}")
            if diag:
                print(f"        JS-переменные на странице: {diag}")

    if download_plan:
        print("\nПримеры найденных фото:")
        for it in download_plan[:12]:
            print(f"  • [{it['reason']}] {it['collection']} {it['modelCode']} | плёнка: {it['wsColor']} | стекло: {it['glass']}")

    if args.dry_run:
        print("\n[DRY-RUN] Файлы не скачивались. Для запуска докачки выполни:")
        print("  python estet_fetch_missing_photos.py")
        return

    if not download_plan:
        print("\n[!] Нечего скачивать. Если выше указаны JS-переменные — скинь вывод консоли, адаптирую парсер под разметку ESTET.")
        return

    # Группируем по папке модели, чтобы проверять дубликаты по пиксельному MD5
    by_model_dir = defaultdict(list)
    for it in download_plan:
        c_dir = sanitize_segment(it["collection"])
        m_dir = sanitize_segment(it["modelCode"])
        rel_dir = f"img/WestStyle/{c_dir}/{m_dir}"
        it["relDir"] = rel_dir
        by_model_dir[rel_dir].append(it)

    print(f"\nИндексирую существующие фото в {len(by_model_dir)} папках моделей (защита от дублей)...")
    existing_md5_map = {rd: collect_existing_model_md5s(repo_root, rd) for rd in by_model_dir}

    print(f"Скачиваю и конвертирую в WebP ({len(download_plan)} файлов, 8 потоков)...")
    saved_entries = []
    skipped_dups = 0
    failed_dl = 0
    total_bytes = 0

    def dl_worker(it):
        s = make_session()
        raw = fetch_bytes(s, it["imageUrl"])
        if not raw:
            return None, "http_fail", 0
        url_hash = hashlib.md5(it["imageUrl"].encode("utf-8")).hexdigest()[:6]
        m_seg = sanitize_segment(it["modelCode"])
        c_seg = sanitize_segment(it["wsColor"] or "color")
        g_seg = sanitize_segment(it["glass"]) if it["glass"] else ""
        fname = f"{m_seg}__{c_seg}" + (f"__{g_seg}" if g_seg else "") + f"__estet_{url_hash}.webp"
        rel_path = f"{it['relDir']}/{fname}"
        abs_path = os.path.join(repo_root, rel_path)
        try:
            saved_p, _, sz = save_bytes_as_webp(raw, abs_path, existing_md5_map[it["relDir"]])
            if not saved_p:
                return None, "dup", 0
            return {
                "path": norm_rel(rel_path),
                "srcGroup": "images",
                "collection": it["collection"],
                "model": it["modelCode"],
                "folder": os.path.basename(it["relDir"]),
                "file": fname,
                "color": re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", it["wsColor"] or "").strip(),
                "variant": it["glass"] or "",
                "edge": it["edge"] or "",
            }, "ok", sz
        except Exception:
            return None, "decode_err", 0

    done_dl = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(dl_worker, it) for it in download_plan]
        for fut in as_completed(futs):
            entry, status, sz = fut.result()
            done_dl += 1
            if status == "ok" and entry:
                saved_entries.append(entry)
                total_bytes += sz
            elif status == "dup":
                skipped_dups += 1
            else:
                failed_dl += 1
            if done_dl % 40 == 0 or done_dl == len(download_plan):
                print(f"  Прогресс: {done_dl}/{len(download_plan)} • сохранено: {len(saved_entries)} • дублей: {skipped_dups}")

    # Бэкап и обновление photos_index.json
    if saved_entries:
        bdir = os.path.join(tempfile.gettempdir(), f"weststyle_estet_backup_{time.strftime('%Y%m%d_%H%M%S')}")
        os.makedirs(bdir, exist_ok=True)
        if os.path.isfile(pidx_path):
            shutil.copy2(pidx_path, os.path.join(bdir, "photos_index.json"))
            cur_index = json.load(open(pidx_path, encoding="utf-8"))
        else:
            cur_index = []
        print(f"\nБэкап photos_index.json сохранён в: {bdir}")

        existing_paths = {norm_rel(x.get("path", "")).lower() for x in cur_index if isinstance(x, dict)}
        added = 0
        for e in saved_entries:
            if e["path"].lower() not in existing_paths:
                cur_index.append(e)
                existing_paths.add(e["path"].lower())
                added += 1

        with open(pidx_path, "w", encoding="utf-8", newline="\n") as f:
            json.dump(cur_index, f, ensure_ascii=False, indent=2)
        print(f"Обновлён photos_index.json: добавлено {added} реальных фото (всего в индексе: {len(cur_index)})")

    print("\n=== ИТОГ ШАГА 3 ===")
    print(f"  Новых реальных .webp сохранено: {len(saved_entries)} ({total_bytes / (1024*1024):.1f} МБ)")
    print(f"  Пропущено дубликатов (MD5):     {skipped_dups}")
    print(f"  Ошибок загрузки:                {failed_dl}")
    print("  Обнови сайт через Ctrl + F5 — новые реальные фото подхватятся автоматически!")


if __name__ == "__main__":
    main()
