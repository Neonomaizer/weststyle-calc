#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Шаг 3 (v3 — межкомнатные двери WestStyle):
Точечная докачка недостающих реальных фото плёнок и стёкол с estetdveri.ru
по подтверждённой карте estet_model_map.json.

Что исправлено в v3:
  1. Точное совпадение папок с существующей базой: использует clean_ws_model_folder
     (например «SE 2» -> img/WestStyle/Sensation/SE2/, а НЕ SE_2/), плюс проверяет
     реальную папку модели из photos_index.json — новые фото ложатся рядом с твоими.
  2. Чистые имена файлов БЕЗ «__estet_xxxxxx»:
       SE2__Сенди__Сатинат_Бронза__Стекло_1.webp
       SE2__Макиато__Сатинат_Графит__Без_рисунка.webp
  3. Исправлена потеря названия стекла: ESTET хранит цвет/тип стекла («Сатинат Белое»,
     «Сатинат Бронза», «Сатинат Графит», «Чёрный триплекс», «Зеркало», «Etereo Glass»...)
     и рисунок («Без рисунка», «Стекло 0», «Стекло 1») в РАЗНЫХ свойствах — v3 объединяет
     оба свойства и больше никогда не затирает название стекла рисунком!
  4. Автоматическая очистка старых файлов *__estet_*.webp (от прошлого запуска v2),
     удаление их записей из photos_index.json и удаление пустых папок-дублей вроде SE_2/.
     Твои родные фото НЕ трогаются никогда.

Запуск:
  # 1. Проверить план и новые чистые имена (без скачивания и без удаления):
  python estet_fetch_missing_photos.py --dry-run --limit 5

  # 2. Только очистить старые *__estet_*.webp и пустые дубли-папки (если хочешь сначала прибраться):
  python estet_fetch_missing_photos.py --clean-only

  # 3. Очистить старые *__estet_*.webp + скачать всё чисто в родные папки и обновить photos_index.json:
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
import threading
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

GLASS_PATTERN_VAL_RE = re.compile(
    r"^(?:без\s*рисунк[а-я]*|(?:[a-zа-я]{1,6}\s*\d*\s+)?(?:ст\.?|стекл[оа]?)\s*(?:№\s*)?\d+|"
    r"рисун[а-я]*\s*\d*|гравиров[а-я]*|уф[\s-]*печат[а-я]*|молто?\s*\d+|molto?\s*\d+)$",
    re.I,
)

GLASS_COLOR_VAL_RE = re.compile(
    r"сатин|триплекс|зеркал|сияни|бронз|графит|прозрач|лакобел|lacobel|мателак|matelac|"
    r"белоснеж|бел(?:ое|ый|ая)|ч[её]рн|etereo|этерео|dragon|драгон|aurum|аурум|"
    r"кафедральн|рифл[её]н|estriado|stopsol|дихрои|дихрони|кризет|фацет|осветл|матов",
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


HOMOGLYPHS = str.maketrans("авекмнорстух", "abekmhopctyx")


def compact_model_code(s):
    return re.sub(r"[^a-zа-я0-9]", "", norm_token(s).translate(HOMOGLYPHS))


# --- Точная схема именования папок (1-в-1 как в organize_repo_media.py!) ---
def sanitize_folder(name, collapse_spaces=False):
    s = str(name or "").strip()
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', " ", s)
    s = re.sub(r"\s+", "" if collapse_spaces else "_", s)
    s = s.strip("._- ")
    return s or "Other"


def clean_ws_collection_folder(col_name):
    s = str(col_name or "").strip()
    s = re.sub(r"[«»\"'()]+", "", s)
    s = re.sub(r"\s+", "_", s).strip("._- ")
    return sanitize_folder(s, collapse_spaces=False)


def clean_ws_model_folder(model_code):
    # "SE 2" -> "SE2", "SE 1FL" -> "SE1FL", "Monte 9 FL" -> "Monte9FL", "IN 40" -> "IN40"
    s = str(model_code or "").strip()
    s = GLASS_SUFFIX_RE.sub("", s).strip()
    s = re.sub(r"[\s_-]+(фл|fl)$", "FL", s, flags=re.I)
    return sanitize_folder(s, collapse_spaces=True)


def sanitize_segment(name):
    s = str(name or "").strip()
    s = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", s)
    s = re.sub(r"\([^)]*\)", "", s).strip()
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", s)
    s = re.sub(r"\s+", "_", s)
    s = re.sub(r"_+", "_", s).strip("._- ")
    if len(s) > 64:
        h = hashlib.md5(s.encode("utf-8", errors="ignore")).hexdigest()[:6]
        s = s[:56].rstrip("._-") + "_" + h
    return s or "item"


def clean_glass_pattern_label(raw_pat):
    """Убирает префикс чужой модели ESTET из названия рисунка: 'S2 Стекло 1' -> 'Стекло 1'."""
    s = clean_text(raw_pat)
    if not s:
        return ""
    s = re.sub(r"^[A-Za-zА-Яа-я]{1,5}\s*\d+[A-Za-zА-Яа-я]*\s+(?=(?:ст\.?|стекл[оа]?|рисун|уф|фацет))", "", s, flags=re.I).strip()
    return s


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
    if " " not in ct_clean:
        return False
    if len(ef_clean) >= 5 and (ef_clean in ct_clean or ct_clean in ef_clean):
        if " " not in ef_clean and len(ef_clean) < 7:
            return False
        return True
    return False


def classify_prop_role(prop_name, sample_values=None):
    """Различает цвет/тип стекла (glass) и рисунок/гравировку стекла (glass_pattern)."""
    low = prop_name.lower().replace("ё", "е")
    if any(k in low for k in ("рисун", "гравиров", "орнамент", "узор", "декор стекл", "вариант стекл", "вид рисун")):
        return "glass_pattern"
    if any(k in low for k in ("стекл", "остекл", "вставк", "зеркал", "триплекс", "витраж", "тониров")):
        # Проверяем, не список ли рисунков («Без рисунка», «S2 Стекло 1») под названием «Вариант стекла»
        if sample_values:
            pat_hits = sum(1 for v in sample_values if GLASS_PATTERN_VAL_RE.match(v.strip()))
            col_hits = sum(1 for v in sample_values if GLASS_COLOR_VAL_RE.search(v))
            if pat_hits >= max(1, len(sample_values) // 2) and col_hits == 0:
                return "glass_pattern"
        return "glass"
    if any(k in low for k in ("кромк", "торц", "молдинг")):
        return "edge"
    if any(k in low for k in ("открыван", "систем", "створк", "cтворк")):
        return "opening"
    if any(k in low for k in ("портал", "наличник", "короб")):
        return "portal"
    if any(k in low for k in ("профил", "алюмин")):
        return "profileColor"
    if any(k in low for k in ("высот", "ширин", "размер", "толщин")):
        return "size"
    if any(k in low for k in ("покрыт", "серия", "материал", "тип отделк")):
        return "series"
    if any(k in low for k in ("цвет", "пленк", "отделк", "декор")):
        return "film"

    # Авто-определение по значениям, если заголовок свойства на ESTET нестандартный (напр. «Исполнение»)
    if sample_values:
        pat_hits = sum(1 for v in sample_values if GLASS_PATTERN_VAL_RE.match(v.strip()))
        col_hits = sum(1 for v in sample_values if GLASS_COLOR_VAL_RE.search(v))
        if col_hits >= max(2, len(sample_values) // 2):
            return "glass"
        if pat_hits >= max(1, len(sample_values) // 2):
            return "glass_pattern"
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


def combine_glass_and_pattern(glass_parts, pattern_parts):
    """Аккуратно объединяет цвет/тип стекла и рисунок в единую понятную строку без дублей."""
    g_clean = []
    for g in glass_parts:
        val = clean_text(g)
        if val and val.lower() not in [x.lower() for x in g_clean]:
            g_clean.append(val)

    p_clean = []
    for p in pattern_parts:
        val = clean_glass_pattern_label(p)
        if val and val.lower() not in [x.lower() for x in p_clean]:
            # Не дублируем, если это уже есть в g_clean
            if not any(val.lower() in x.lower() for x in g_clean):
                p_clean.append(val)

    glass_str = " ".join(g_clean).strip()
    pat_str = " ".join(p_clean).strip()
    full_str = " ".join(x for x in (glass_str, pat_str) if x).strip()
    return glass_str, pat_str, full_str


def parse_estet_product_variants(page_html, page_url):
    parsed = urlparse(page_url)
    base_origin = f"{parsed.scheme}://{parsed.netloc}"
    variants = []
    seen_urls = set()

    def add_var(img_url, film="", series="", glass_color="", glass_pattern="", edge="", raw_label=""):
        if not img_url:
            return
        full_u = urljoin(base_origin, str(img_url).replace("\\/", "/").strip())
        low_u = full_u.lower()
        if any(b in low_u for b in ("logo", "icon", "placeholder", "no_photo", ".svg")):
            return
        full_glass = " ".join(x for x in (clean_text(glass_color), clean_text(glass_pattern)) if x).strip()
        sig = (full_u, film.lower(), full_glass.lower())
        if sig in seen_urls:
            return
        seen_urls.add(sig)
        variants.append({
            "imageUrl": full_u,
            "film": clean_text(film),
            "series": clean_text(series),
            "glassColor": clean_text(glass_color),
            "glassPattern": clean_text(glass_pattern),
            "glass": full_glass,
            "edge": clean_text(edge),
            "rawLabel": clean_text(raw_label),
        })

    ds = extract_nuxt_detail_specs(page_html)
    if isinstance(ds, dict) and isinstance(ds.get("offers"), list) and ds["offers"]:
        props_cfg = ds.get("props") or {}
        prop_meta = {}
        for pid, pdata in props_cfg.items():
            if not isinstance(pdata, dict):
                continue
            pname = clean_text(pdata.get("title") or pdata.get("NAME") or "")
            imap = {}
            sample_vals = []
            for it in (pdata.get("items") or []):
                if not isinstance(it, dict):
                    continue
                k = str(it.get("key") or "")
                nm = clean_text(it.get("name") or "")
                dc = clean_text(it.get("description") or "")
                if k:
                    imap[k] = (nm, dc)
                    val_disp = (f"{nm} {dc}".strip() if (nm and dc and dc.lower() not in nm.lower() and len(dc) < 40) else (nm or dc))
                    if val_disp:
                        sample_vals.append(val_disp)
            role = classify_prop_role(pname, sample_vals)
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

            rec = {"film": "", "series": "", "edge": "", "opening": ""}
            glass_parts = []
            pattern_parts = []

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
                disp = (f"{nm} {dc}".strip() if (nm and dc and dc.lower() not in nm.lower() and len(dc) < 40) else (nm or dc))

                if role == "film":
                    rec["film"] = dc or nm
                    if dc and nm and nm.lower() != dc.lower():
                        rec["series"] = nm
                elif role == "glass":
                    if disp:
                        if GLASS_PATTERN_VAL_RE.match(disp.strip()) and not GLASS_COLOR_VAL_RE.search(disp):
                            pattern_parts.append(disp)
                        else:
                            glass_parts.append(disp)
                elif role == "glass_pattern":
                    if disp:
                        if GLASS_COLOR_VAL_RE.search(disp) and not GLASS_PATTERN_VAL_RE.match(disp.strip()):
                            glass_parts.append(disp)
                        else:
                            pattern_parts.append(disp)
                elif role in ("edge", "opening"):
                    rec[role] = nm or dc
                elif role == "series":
                    rec["series"] = nm or dc

            g_col, g_pat, _ = combine_glass_and_pattern(glass_parts, pattern_parts)
            rec["glassColor"] = g_col
            rec["glassPattern"] = g_pat
            nuxt_raw.append((pic, rec, off.get("id")))

        has_single = any("двуствор" not in (r["opening"] or "").lower() for _, r, _ in nuxt_raw)
        for pic, rec, oid in nuxt_raw:
            if has_single and "двуствор" in (rec["opening"] or "").lower():
                continue
            add_var(pic, rec["film"], rec["series"], rec["glassColor"], rec["glassPattern"], rec["edge"], f"nuxt:{oid}")
        if variants:
            return variants, "nuxt_ssr"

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


def cleanup_previous_estet_files(repo_root, dry_run=False):
    """
    Удаляет старые файлы *__estet_*.webp (от прошлого запуска v2), их записи из photos_index.json
    и опустевшие папки-дубли вроде SE_2/. Родные фото НЕ трогает!
    """
    ws_root = os.path.join(repo_root, "img", "WestStyle")
    pidx_path = os.path.join(repo_root, "photos_index.json")

    old_files = []
    if os.path.isdir(ws_root):
        for dp, _, fns in os.walk(ws_root):
            for fn in sorted(fns):
                if "__estet_" in fn.lower() and fn.lower().endswith(".webp"):
                    old_files.append(os.path.join(dp, fn))

    removed_idx = 0
    if os.path.isfile(pidx_path):
        try:
            idx = json.load(open(pidx_path, encoding="utf-8"))
            if isinstance(idx, list):
                kept = []
                for x in idx:
                    p = norm_rel(x.get("path", "")).lower() if isinstance(x, dict) else ""
                    if "__estet_" in p:
                        removed_idx += 1
                    else:
                        kept.append(x)
                if not dry_run and removed_idx > 0:
                    with open(pidx_path, "w", encoding="utf-8", newline="\n") as f:
                        json.dump(kept, f, ensure_ascii=False, indent=2)
        except Exception:
            pass

    if not old_files and removed_idx == 0:
        return 0, 0, 0

    if dry_run:
        print(f"[Очистка v2 — просмотр] Будет удалено старых *__estet_*.webp: {len(old_files)}, записей из photos_index.json: {removed_idx}")
        return len(old_files), removed_idx, 0

    rm_files = 0
    touched_dirs = set()
    for fp in old_files:
        try:
            os.remove(fp)
            rm_files += 1
            touched_dirs.add(os.path.dirname(fp))
        except Exception:
            pass

    rm_dirs = 0
    for d in sorted(touched_dirs, key=len, reverse=True):
        try:
            if os.path.isdir(d) and not os.listdir(d):
                os.rmdir(d)
                rm_dirs += 1
        except Exception:
            pass

    print(f"[Очистка v2] Удалено старых *__estet_*.webp: {rm_files}, пустых дубль-папок: {rm_dirs}, записей в photos_index.json: {removed_idx}")
    return rm_files, removed_idx, rm_dirs


def build_existing_model_folder_lookup(repo_root, cur_index):
    """
    Находит уже существующие родные папки моделей в img/WestStyle/<Коллекция>/<Модель>
    (как по photos_index.json, так и по реальным папкам на диске), чтобы новые фото
    ложились ровно в ту же папку, где уже лежат твои двери!
    """
    lookup = {}  # (col_compact, mod_compact) -> rel_dir

    # 1. Из реального дерева img/WestStyle/<Col>/<Mod>
    ws_root = os.path.join(repo_root, "img", "WestStyle")
    if os.path.isdir(ws_root):
        for col_d in sorted(os.listdir(ws_root)):
            col_abs = os.path.join(ws_root, col_d)
            if not os.path.isdir(col_abs) or col_d.startswith("_"):
                continue
            ck = compact_model_code(col_d)
            for mod_d in sorted(os.listdir(col_abs)):
                mod_abs = os.path.join(col_abs, mod_d)
                if not os.path.isdir(mod_abs) or mod_d.startswith("_"):
                    continue
                mk = compact_model_code(mod_d)
                rel = f"img/WestStyle/{col_d}/{mod_d}"
                # Предпочитаем папку без подчёркивания (SE2 вместо SE_2)
                key = (ck, mk)
                if key not in lookup or ("_" in os.path.basename(lookup[key]) and "_" not in mod_d):
                    lookup[key] = rel

    # 2. Из существующего photos_index.json (не-estet записи)
    for x in cur_index or []:
        if not isinstance(x, dict):
            continue
        p = norm_rel(x.get("path", ""))
        if not p.startswith("img/WestStyle/") or "__estet_" in p.lower():
            continue
        parts = p.split("/")
        if len(parts) < 4:
            continue
        rel = "/".join(parts[:4])
        if not os.path.isdir(os.path.join(repo_root, rel)):
            continue
        ck = compact_model_code(x.get("collection") or parts[2])
        mk = compact_model_code(x.get("model") or parts[3])
        if ck and mk and (ck, mk) not in lookup:
            lookup[(ck, mk)] = rel

    return lookup


def resolve_model_rel_dir(collection, model_code, folder_lookup):
    ck = compact_model_code(collection)
    mk = compact_model_code(GLASS_SUFFIX_RE.sub("", model_code).strip() or model_code)
    if (ck, mk) in folder_lookup:
        return folder_lookup[(ck, mk)]
    c_dir = clean_ws_collection_folder(collection)
    m_dir = clean_ws_model_folder(model_code)
    return f"img/WestStyle/{c_dir}/{m_dir}"


def pick_unique_filename(abs_dir, base_stem, reserved_names):
    cand = f"{base_stem}.webp"
    if cand.lower() not in reserved_names and not os.path.exists(os.path.join(abs_dir, cand)):
        reserved_names.add(cand.lower())
        return cand
    i = 2
    while True:
        cand = f"{base_stem}_{i}.webp"
        if cand.lower() not in reserved_names and not os.path.exists(os.path.join(abs_dir, cand)):
            reserved_names.add(cand.lower())
            return cand
        i += 1


def main():
    parser = argparse.ArgumentParser(description="Шаг 3 (v3): Точечная докачка реальных фото плёнок и стёкол с ESTET")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--map", default="estet_model_map.json", help="Путь к карте моделей (по умолчанию estet_model_map.json)")
    parser.add_argument("--dry-run", action="store_true", help="Только показать план и новые чистые имена без скачивания")
    parser.add_argument("--clean-only", action="store_true", help="Только удалить старые *__estet_*.webp и пустые папки-дубли")
    parser.add_argument("--no-cleanup", action="store_true", help="Не удалять старые *__estet_*.webp перед загрузкой")
    parser.add_argument("--limit", type=int, default=0, help="Ограничить количество моделей (для быстрого теста)")
    parser.add_argument("--no-rare-glass", action="store_true", help="Не докачивать дополнительные редкие стёкла")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "estet_model_map.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    pidx_path = os.path.join(repo_root, "photos_index.json")

    if args.clean_only:
        cleanup_previous_estet_files(repo_root, dry_run=args.dry_run)
        return

    map_path = args.map if os.path.isabs(args.map) else os.path.join(repo_root, args.map)
    matrix_path = os.path.join(repo_root, "estet_missing_matrix.json")

    if not os.path.isfile(map_path):
        print(f"[!] Не найден файл карты моделей: {map_path}")
        sys.exit(1)
    if not os.path.isfile(matrix_path):
        print(f"[!] Не найден {matrix_path}. Сначала запусти estet_audit_gaps.py.")
        sys.exit(1)

    print("=== ШАГ 3 (v3): ДОКАЧКА РЕАЛЬНЫХ ФОТО WESTSTYLE С ESTET ===")
    print(f"Репозиторий: {repo_root}")
    print(f"Режим:       {'DRY-RUN (только просмотр)' if args.dry_run else 'APPLY (очистка старых + скачивание WebP + photos_index.json)'}")

    # Бэкап photos_index.json до любых изменений
    if not args.dry_run and os.path.isfile(pidx_path):
        bdir = os.path.join(tempfile.gettempdir(), f"weststyle_estet_backup_{time.strftime('%Y%m%d_%H%M%S')}")
        os.makedirs(bdir, exist_ok=True)
        shutil.copy2(pidx_path, os.path.join(bdir, "photos_index.json"))
        print(f"Бэкап photos_index.json сохранён в: {bdir}")

    if not args.no_cleanup:
        cleanup_previous_estet_files(repo_root, dry_run=args.dry_run)

    cur_index = json.load(open(pidx_path, encoding="utf-8")) if os.path.isfile(pidx_path) else []
    folder_lookup = build_existing_model_folder_lookup(repo_root, cur_index)

    model_map = json.load(open(map_path, encoding="utf-8"))
    matrix = json.load(open(matrix_path, encoding="utf-8"))
    missing_by_id = {m["modelId"]: m for m in (matrix.get("models") or [])}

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
                "relDir": resolve_model_rel_dir(col, base_code, folder_lookup),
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

    print(f"Уникальных моделей к проверке: {len(tasks)}")
    print("\nЧитаю карточки товаров на estetdveri.ru (6 потоков)...")

    download_plan = []
    parsers_used = defaultdict(int)

    def scan_task(t):
        s = make_session()
        html_txt, final_u = fetch_html(s, t["estetUrl"])
        if not html_txt:
            return t, [], "http_error"
        vlist, method = parse_estet_product_variants(html_txt, final_u)
        return t, vlist, method

    done_scan = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(scan_task, t) for t in tasks]
        for fut in as_completed(futs):
            t, vlist, method = fut.result()
            parsers_used[method] += 1
            done_scan += 1
            matched_urls = set()
            for v in vlist:
                matched_ws = None
                for nf in t["needFilms"]:
                    if match_estet_film_to_missing(v["film"], v["series"], nf):
                        matched_ws = nf
                        break
                is_rare_glass = (not args.no_rare_glass) and bool(RARE_GLASS_RE.search(v["glass"]))
                if not matched_ws and not is_rare_glass:
                    continue
                if v["imageUrl"] in matched_urls:
                    continue
                matched_urls.add(v["imageUrl"])
                download_plan.append({
                    "collection": t["collection"],
                    "modelCode": t["modelCode"],
                    "relDir": t["relDir"],
                    "wsColor": matched_ws["color"] if matched_ws else v["film"],
                    "wsSeries": matched_ws["series"] if matched_ws else v["series"],
                    "glassColor": v["glassColor"],
                    "glassPattern": v["glassPattern"],
                    "glass": v["glass"],
                    "edge": v["edge"],
                    "imageUrl": v["imageUrl"],
                    "reason": "missing_film" if matched_ws else "rare_glass",
                })
            if done_scan % 15 == 0 or done_scan == len(tasks):
                print(f"  Проверено карточек: {done_scan}/{len(tasks)} • Найдено нужных фото: {len(download_plan)}")

    def build_clean_stem(it):
        m_seg = clean_ws_model_folder(it["modelCode"])
        c_seg = sanitize_segment(it["wsColor"] or "color")
        parts = [m_seg, c_seg]
        if it["glassColor"]:
            parts.append(sanitize_segment(it["glassColor"]))
        if it["glassPattern"]:
            parts.append(sanitize_segment(it["glassPattern"]))
        return "__".join(parts)

    print(f"\n--- РЕЗУЛЬТАТ РАЗВЕДКИ ---")
    print(f"  Методы разбора:  {dict(parsers_used)}")
    print(f"  Всего к загрузке: {len(download_plan)}")
    print("\nПримеры НОВЫХ папок и чистых имён (со стеклом и БЕЗ слова estet):")
    for it in download_plan[:15]:
        print(f"  • {it['relDir']}/{build_clean_stem(it)}.webp")

    if args.dry_run or not download_plan:
        if args.dry_run:
            print("\n[DRY-RUN] Изменений на диске не вносилось. Для запуска выполни: python estet_fetch_missing_photos.py")
        return

    # Индексируем существующие родные фото в целевых папках (защита от дублей)
    unique_dirs = sorted({it["relDir"] for it in download_plan})
    print(f"\nИндексирую существующие фото в {len(unique_dirs)} родных папках моделей (защита от дублей)...")
    existing_md5_map = {rd: collect_existing_model_md5s(repo_root, rd) for rd in unique_dirs}
    reserved_names_map = defaultdict(set)
    dir_locks = {rd: threading.Lock() for rd in unique_dirs}

    print(f"Скачиваю и конвертирую в WebP ({len(download_plan)} шт., 8 потоков)...")
    saved_entries = []
    skipped_dups = 0
    failed_dl = 0
    total_bytes = 0

    def dl_worker(it):
        s = make_session()
        raw = fetch_bytes(s, it["imageUrl"])
        if not raw:
            return None, "http_fail", 0
        rd = it["relDir"]
        abs_dir = os.path.join(repo_root, rd)
        stem = build_clean_stem(it)
        try:
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                w, h = im.size
                has_alpha = "A" in im.getbands() and im.getchannel("A").getextrema()[0] < 250
                out = im.convert("RGBA" if has_alpha else "RGB")
                if max(w, h) > MAX_DIM:
                    sc = MAX_DIM / float(max(w, h))
                    out = out.resize((max(1, int(round(w * sc))), max(1, int(round(h * sc)))), Image.LANCZOS)
                pmd5 = compute_pixel_md5(out)

            with dir_locks[rd]:
                if pmd5 in existing_md5_map[rd]:
                    return None, "dup", 0
                os.makedirs(abs_dir, exist_ok=True)
                fname = pick_unique_filename(abs_dir, stem, reserved_names_map[rd])
                abs_path = os.path.join(abs_dir, fname)
                out.save(abs_path, format="WEBP", quality=WEBP_QUALITY, method=4)
                existing_md5_map[rd].add(pmd5)
                sz = os.path.getsize(abs_path)

            rel_path = f"{rd}/{fname}"
            return {
                "path": norm_rel(rel_path),
                "srcGroup": "images",
                "source": "estet",
                "collection": it["collection"],
                "model": it["modelCode"],
                "folder": os.path.basename(rd),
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

    # Перечитываем актуальный photos_index.json (уже очищенный от *__estet_*) и добавляем новые чистые записи
    cur_index = json.load(open(pidx_path, encoding="utf-8")) if os.path.isfile(pidx_path) else []
    existing_paths = {norm_rel(x.get("path", "")).lower() for x in cur_index if isinstance(x, dict)}
    added = 0
    for e in saved_entries:
        if e["path"].lower() not in existing_paths:
            cur_index.append(e)
            existing_paths.add(e["path"].lower())
            added += 1

    with open(pidx_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(cur_index, f, ensure_ascii=False, indent=2)

    print("\n=== ИТОГ (v3) ===")
    print(f"  Новых .webp добавлено в родные папки: {len(saved_entries)} ({total_bytes / (1024*1024):.1f} МБ)")
    print(f"  Пропущено дубликатов (MD5):           {skipped_dups}")
    print(f"  Ошибок загрузки:                      {failed_dl}")
    print(f"  Обновлён photos_index.json (+{added}, всего {len(cur_index)} записей)")
    print("  Обнови сайт через Ctrl + F5!")


if __name__ == "__main__":
    main()
