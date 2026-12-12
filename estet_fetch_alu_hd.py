#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Отдельный парсер алюминиевых дверей и перегородок с estetdveri.ru для раздела «WestStyle Алюминий»:
  • ESTET MINOLI 1..21              -> WestStyle Slim Door 1..21   (img/WestStyleAlu/HD/slim_door/<1..21>/)
  • ESTET DiviLux / DiviLux Evo     -> WestStyle InterioLin / Evo  (img/WestStyleAlu/HD/interiolin/...)
  • Все редкие стёкла (Дихроик/Дихроник, Кафедральное, Etereo Glass, Dragon Glass, Aurum Glass,
    Estriado, Stopsol, Рифлёные, Сатинаты, Зеркала, Триплекс)

Ручное сопоставление НЕ требуется — модели MINOLI 1..21 совпадают с Slim Door 1..21 по номерам 1-в-1!

Что делает скрипт:
  1. Находит все карточки MINOLI и DiviLux в .estet_cache/catalog_index.json (если уже собирал на Шаге 2)
     И/ИЛИ напрямую сканирует разделы MINOLI и DiviLux на estetdveri.ru.
  2. Разбирает комбинации (Система открывания × Цвет профиля × Стекло × Ручка) через offersImages/configurator
     или JCCatalogElement.
  3. Удаляет дубли по пиксельному MD5, конвертирует в оптимизированный WebP (до 1400 px) и раскладывает
     в img/WestStyleAlu/HD/<system>/<model>/.
  4. Делает бэкап alu_hd_index.json в %TEMP% и аккуратно дописывает новые фото в alu_hd_index.json —
     в app.js (v3.38) они сразу загорятся зелёным 🟢 в списке стёкол, цветов профиля и моделей!

Запуск:
  # 1. Проверить, какие модели MINOLI и DiviLux найдены и сколько фото есть (без скачивания):
  python estet_fetch_alu_hd.py --dry-run

  # 2. Скачать все HD-фото алюминия в WebP и обновить alu_hd_index.json:
  python estet_fetch_alu_hd.py

  # (Опционально) парсить только MINOLI или только DiviLux:
  python estet_fetch_alu_hd.py --only minoli
  python estet_fetch_alu_hd.py --only divilux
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
DEFAULT_BASE_URL = "https://estetdveri.ru"
WEBP_QUALITY = 90
MAX_DIM = 1400

ALU_SECTION_URLS = [
    "/catalog/mezhkomnatnye-dveri/alyuminievye-dveri-minoli/",
    "/catalog/mezhkomnatnye-dveri/alyuminievye-dveri-na-sisteme-pivot/",
    "/catalog/mezhkomnatnye-peregorodki/razdvizhnye-alyuminievye-peregorodki-divilux/",
    "/catalog/mezhkomnatnye-peregorodki/raspashnye-alyuminievye-peregorodki-minoli/",
    "/catalog/mezhkomnatnye-peregorodki/razdvizhnye-alyuminievye-peregorodki-minoli-split/",
    "/catalog/mezhkomnatnye-peregorodki/minoli-book/",
    "/catalog/mezhkomnatnye-peregorodki/arochnye-peregorodki-minoli/",
    "/catalog/mezhkomnatnye-peregorodki/sistemy-otkryvaniya-minoli/",
    "/catalog/mezhkomnatnye-peregorodki/",
]

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}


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


def sanitize_segment(name):
    s = str(name or "").strip()
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", s)
    s = re.sub(r"\s+", "_", s)
    s = re.sub(r"_+", "_", s).strip("._- ")
    if len(s) > 72:
        h = hashlib.md5(s.encode("utf-8", errors="ignore")).hexdigest()[:6]
        s = s[:64].rstrip("._-") + "_" + h
    return s or "item"


def normalize_alu_glass_name(raw_glass):
    """Приводит названия стёкол ESTET к терминологии WestStyle (Дихроик -> Дихроник и т.п.)."""
    s = clean_text(raw_glass)
    if not s:
        return ""
    s = re.sub(r"дихроик", "Дихроник", s, flags=re.I)
    return s


def detect_alu_target(url, title=""):
    """Определяет систему и номер модели WestStyle по URL/названию карточки ESTET (MINOLI / DiviLux)."""
    full = f"{url} {title}".lower().replace("ё", "е")
    is_divilux = bool(re.search(r"divilux|дивилюкс|interiolin", full))
    is_minoli = bool(re.search(r"minoli|миноли|alyuminiev.*dver|slim[\s_-]*door", full))

    if is_divilux:
        if re.search(r"evo|evolution|моториз", full):
            return "interiolin_evo", "interiolin_1"
        return "interiolin", "interiolin_1"

    if is_minoli:
        if re.search(r"book|складн|книжк", full):
            sys_key = "slim_book"
        elif re.search(r"p[\s&_-]*d|распашн.*перегородк|raspashn.*peregorodk|арочн.*перегородк|arochn.*peregorodk", full):
            sys_key = "slim_pd"
        elif re.search(r"split|раздвижн|razdvizhn", full):
            sys_key = "slim_split"
        else:
            sys_key = "slim_door"

        for pat in (
            r"(?:minoli|миноли|slim)[\s_-]*(?:door|p[\s&_-]*d|pd|book|split)?[\s_-]*(\d{1,2})\b",
            r"[-_/](\d{1,2})/?$",
            r"\b(\d{1,2})\b",
        ):
            m = re.search(pat, full, re.I)
            if m:
                n = int(m.group(1))
                if 1 <= n <= 21:
                    return sys_key, str(n)
        return sys_key, "1"

    return "", ""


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
    for pat in (
        r"new\s+JCCatalogElement\s*\(\s*(\{)",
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
            pass
    return None


def classify_alu_prop_role(prop_name):
    low = prop_name.lower().replace("ё", "е")
    if any(k in low for k in ("открыван", "исполнен", "систем", "створк", "cтворк")):
        return "opening"
    if any(k in low for k in ("профил", "алюмин", "рамк", "каркас")):
        return "profileColor"
    if any(k in low for k in ("стекл", "остекл", "вставк", "зеркал")):
        return "glass"
    if "ручк" in low:
        return "handle"
    if any(k in low for k in ("высот", "ширин", "размер", "толщин")):
        return "size"
    if any(k in low for k in ("цвет", "пленк", "покрыт", "отделк")):
        # В алюминиевых дверях свойство «Цвет» часто означает цвет алюминиевого профиля!
        return "profileColor"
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


def parse_alu_card_variants(page_html, page_url):
    parsed = urlparse(page_url)
    base_origin = f"{parsed.scheme}://{parsed.netloc}"
    variants = []
    seen_combos = set()

    def add_var(img_url, opening="", profileColor="", glass="", handle="", film=""):
        if not img_url:
            return
        full_u = urljoin(base_origin, str(img_url).replace("\\/", "/").strip())
        low_u = full_u.lower()
        if any(b in low_u for b in ("logo", "icon", "placeholder", "no_photo", ".svg")):
            return
        g_norm = normalize_alu_glass_name(glass)
        p_norm = clean_text(profileColor)
        o_norm = clean_text(opening)
        h_norm = clean_text(handle)
        sig = (full_u, o_norm.lower(), p_norm.lower(), g_norm.lower(), h_norm.lower())
        if sig in seen_combos:
            return
        seen_combos.add(sig)
        variants.append({
            "imageUrl": full_u,
            "opening": o_norm,
            "profileColor": p_norm,
            "glass": g_norm,
            "handle": h_norm,
            "film": clean_text(film),
        })

    # 0. Nuxt 2 window.__NUXT__ -> DetailSpecifications (основной формат estetdveri.ru!)
    ds = extract_nuxt_detail_specs(page_html)
    if isinstance(ds, dict) and isinstance(ds.get("offers"), list) and ds["offers"]:
        props_cfg = ds.get("props") or {}
        prop_meta = {}
        for pid, pdata in props_cfg.items():
            if not isinstance(pdata, dict):
                continue
            pname = clean_text(pdata.get("title") or pdata.get("NAME") or "")
            role = classify_alu_prop_role(pname)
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

        for off in ds["offers"]:
            if not isinstance(off, dict):
                continue
            imgs = off.get("images") or []
            if isinstance(imgs, str):
                imgs = [imgs]
            pic = next((u for u in imgs if isinstance(u, str) and u.strip()), "")
            if not pic:
                continue

            rec = {"opening": "", "profileColor": "", "glass": "", "handle": "", "film": ""}
            raw_props = off.get("props") or []
            pairs = []
            if isinstance(raw_props, list):
                for pdict in raw_props:
                    if isinstance(pdict, dict):
                        pairs.extend(pdict.items())
            elif isinstance(raw_props, dict):
                pairs.extend(raw_props.items())

            glass_parts = []
            for pid, val_key in pairs:
                role, _, imap = prop_meta.get(str(pid), ("other", "", {}))
                nm, dc = imap.get(str(val_key), (str(val_key), ""))
                if role == "profileColor":
                    rec["profileColor"] = (dc if (dc and "boonlayer" not in dc.lower()) else nm) or nm or dc
                elif role == "glass":
                    val_g = f"{nm} {dc}".strip() if (nm and dc and dc.lower() not in nm.lower() and len(dc) < 40) else (nm or dc)
                    if val_g and val_g.lower() not in [x.lower() for x in glass_parts]:
                        glass_parts.append(val_g)
                elif role in ("opening", "handle", "film"):
                    rec[role] = nm or dc
            rec["glass"] = " ".join(glass_parts).strip()
            add_var(pic, **rec)
        if variants:
            return variants, "nuxt_ssr"

    # 1. offersImages + configurator
    offers = extract_js_json_object(page_html, "offersImages")
    config = extract_js_json_object(page_html, "configurator")
    if offers and config:
        prop_meta = {}
        for pid, pdata in config.items():
            if not isinstance(pdata, dict):
                continue
            pname = clean_text(pdata.get("NAME", ""))
            role = classify_alu_prop_role(pname)
            imap = {}
            raw_items = pdata.get("ITEMS", {})
            if isinstance(raw_items, dict):
                for vid, vdata in raw_items.items():
                    if isinstance(vdata, dict):
                        imap[str(vid)] = clean_text(vdata.get("NAME", str(vid)))
            prop_meta[str(pid)] = (role, pname, imap)

        for _, odata in offers.items():
            if not isinstance(odata, dict):
                continue
            pic = odata.get("DETAIL_PICTURE") or odata.get("PREVIEW_PICTURE") or ""
            if not pic:
                continue
            rec = {"opening": "", "profileColor": "", "glass": "", "handle": "", "film": ""}
            raw_props = odata.get("PROPERTIES") or {}
            if isinstance(raw_props, dict):
                for pid, vid in raw_props.items():
                    role, _, imap = prop_meta.get(str(pid), ("other", "", {}))
                    val = imap.get(str(vid), str(vid))
                    if role in rec and val:
                        rec[role] = val
            add_var(pic, **rec)
        if variants:
            return variants, "offersImages+configurator"

    # 2. JCCatalogElement
    jc = extract_bitrix_jc_object(page_html)
    if jc and isinstance(jc.get("OFFERS"), list):
        sku_vals = {}
        sku_roles = {}
        raw_sp = jc.get("SKU_PROPS") or []
        if isinstance(raw_sp, dict):
            raw_sp = list(raw_sp.values())
        for sp in raw_sp:
            if not isinstance(sp, dict):
                continue
            pid = str(sp.get("ID") or sp.get("CODE") or "")
            pk = f"PROP_{pid}" if pid.isdigit() else pid
            sku_roles[pk] = classify_alu_prop_role(clean_text(sp.get("NAME", "")))
            vmap = {}
            vals = sp.get("VALUES") or {}
            if isinstance(vals, dict):
                for vid, vobj in vals.items():
                    if isinstance(vobj, dict):
                        vmap[str(vid)] = clean_text(vobj.get("NAME", str(vid)))
            sku_vals[pk] = vmap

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
            rec = {"opening": "", "profileColor": "", "glass": "", "handle": "", "film": ""}
            tree = off.get("TREE") or {}
            if isinstance(tree, dict):
                for pk, vid in tree.items():
                    role = sku_roles.get(pk, "other")
                    val = sku_vals.get(pk, {}).get(str(vid), "")
                    if role in rec and val:
                        rec[role] = val
            add_var(pic, **rec)
        if variants:
            return variants, "JCCatalogElement"

    return [], "none"


def discover_alu_urls(repo_root, base_url, only_filter=""):
    found = {}  # url -> (sys_key, model_key, title)

    # 1. Сначала берём из .estet_cache/catalog_index.json (если уже запускали Шаг 2)
    cache_cat = os.path.join(repo_root, ".estet_cache", "catalog_index.json")
    if os.path.isfile(cache_cat):
        try:
            cat = json.load(open(cache_cat, encoding="utf-8"))
            for it in cat or []:
                u = (it.get("url") or "").strip()
                t = it.get("title") or ""
                sk, mk = detect_alu_target(u, t)
                if sk:
                    found[u] = (sk, mk, t)
        except Exception:
            pass

    # 2. Досканируем прямые разделы MINOLI и DiviLux на estetdveri.ru
    s = make_session()
    for rel in ALU_SECTION_URLS:
        sec_url = urljoin(base_url, rel)
        ht, _ = fetch_html(s, sec_url, timeout=18, retries=1)
        if not ht:
            continue
        ht_unesc = ht.replace("\\u002F", "/")
        for m in re.finditer(r'(?:href=["\']|["\'])(/catalog/mezhkomnatnye-(?:dveri|peregorodki)/[^"\']+)["\']', ht_unesc, re.I):
            u = urljoin(base_url, html_lib.unescape(m.group(1))).split("?")[0]
            if not u.endswith("/"):
                u += "/"
            segs = [x for x in urlparse(u).path.split("/") if x]
            if len(segs) < 4:
                continue
            sk, mk = detect_alu_target(u, "")
            if sk and u not in found:
                found[u] = (sk, mk, segs[-1].replace("-", " ").title())

    # Фильтр --only minoli | divilux
    out = []
    for u, (sk, mk, title) in sorted(found.items()):
        if only_filter == "minoli" and not sk.startswith("slim"):
            continue
        if only_filter == "divilux" and not sk.startswith("interiolin"):
            continue
        out.append({"url": u, "sysKey": sk, "modelKey": mk, "title": title})
    return out


def compute_pixel_md5(pil_img):
    im = pil_img.convert("RGB")
    h = hashlib.md5()
    h.update(f"{im.size[0]}x{im.size[1]}:".encode("ascii"))
    h.update(im.tobytes())
    return h.hexdigest()


def main():
    parser = argparse.ArgumentParser(description="Парсер HD-фото алюминия (MINOLI 1–21 и DiviLux) с estetdveri.ru")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--base-url", default=DEFAULT_BASE_URL, help=f"Сайт ESTET (по умолчанию {DEFAULT_BASE_URL})")
    parser.add_argument("--only", choices=["", "minoli", "divilux"], default="", help="Парсить только minoli (Slim) или только divilux (InterioLin)")
    parser.add_argument("--dry-run", action="store_true", help="Только разведка без скачивания и изменения alu_hd_index.json")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "data_weststyle_alu.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    print("=== ПАРСЕР АЛЮМИНИЯ ESTET (MINOLI → Slim Door, DiviLux → InterioLin) ===")
    print(f"Репозиторий: {repo_root}")
    print(f"Режим:       {'DRY-RUN (только просмотр)' if args.dry_run else 'APPLY (скачивание WebP + alu_hd_index.json)'}")

    cards = discover_alu_urls(repo_root, args.base_url, only_filter=args.only)
    print(f"\nНайдено карточек алюминия на ESTET: {len(cards)}")
    for c in cards:
        print(f"  • [{c['sysKey']:14s} #{c['modelKey']:12s}] {c['title']} -> {c['url']}")

    if not cards:
        print("[!] Карточки MINOLI / DiviLux не найдены. Проверь --base-url или доступность estetdveri.ru.")
        return

    print("\nЧитаю комбинации (Стекло × Профиль × Открывание) с карточек (6 потоков)...")
    plan = []
    methods = defaultdict(int)

    def scan_one(card):
        s = make_session()
        ht, fu = fetch_html(s, card["url"])
        if not ht:
            return card, [], "http_error"
        vlist, meth = parse_alu_card_variants(ht, fu)
        return card, vlist, meth

    with ThreadPoolExecutor(max_workers=6) as pool:
        futs = [pool.submit(scan_one, c) for c in cards]
        for fut in as_completed(futs):
            card, vlist, meth = fut.result()
            methods[meth] += 1
            for v in vlist:
                plan.append({**card, **v})

    print(f"\nМетоды разбора: {dict(methods)}")
    print(f"Всего найдено визуальных комбинаций алюминия: {len(plan)}")
    for it in plan[:12]:
        print(f"  • {it['sysKey']} #{it['modelKey']} | {it['opening']} | {it['profileColor']} | {it['glass']}")

    if args.dry_run or not plan:
        if args.dry_run:
            print("\n[DRY-RUN] Файлы не скачивались. Для запуска выполни: python estet_fetch_alu_hd.py")
        return

    # Собираем MD5 уже существующих фото в целевых папках
    existing_md5_by_dir = {}

    def get_dir_md5s(rel_dir):
        if rel_dir not in existing_md5_by_dir:
            s_md5 = set()
            ad = os.path.join(repo_root, rel_dir)
            if os.path.isdir(ad):
                for fn in os.listdir(ad):
                    if os.path.splitext(fn)[1].lower() in (".webp", ".png", ".jpg", ".jpeg"):
                        try:
                            with Image.open(os.path.join(ad, fn)) as im:
                                im.load()
                                s_md5.add(compute_pixel_md5(im))
                        except Exception:
                            pass
            existing_md5_by_dir[rel_dir] = s_md5
        return existing_md5_by_dir[rel_dir]

    print(f"\nСкачиваю и конвертирую в WebP ({len(plan)} шт., 8 потоков)...")
    saved_by_sys_mod = defaultdict(list)
    dup_cnt = 0
    err_cnt = 0
    total_bytes = 0

    def dl_one(it):
        s = make_session()
        raw = fetch_bytes(s, it["imageUrl"])
        if not raw:
            return None, "http_fail", 0
        sk = it["sysKey"]
        mk = it["modelKey"]
        rel_dir = f"img/WestStyleAlu/HD/{sk}/{sanitize_segment(mk)}"
        parts = [
            sanitize_segment(sk),
            sanitize_segment(mk),
            sanitize_segment(it["profileColor"] or "prof"),
            sanitize_segment(it["glass"] or "glass"),
        ]
        if it.get("opening"):
            parts.append(sanitize_segment(it["opening"]))
        base_stem = "__".join(parts)
        abs_dir = os.path.join(repo_root, rel_dir)
        fname = f"{base_stem}.webp"
        idx_c = 2
        while os.path.exists(os.path.join(abs_dir, fname)):
            fname = f"{base_stem}_{idx_c}.webp"
            idx_c += 1
        rel_path = f"{rel_dir}/{fname}"
        abs_path = os.path.join(repo_root, rel_path)
        try:
            with Image.open(io.BytesIO(raw)) as im:
                im.load()
                w, h = im.size
                has_alpha = "A" in im.getbands() and im.getchannel("A").getextrema()[0] < 250
                out = im.convert("RGBA" if has_alpha else "RGB")
                if max(w, h) > MAX_DIM:
                    sc = MAX_DIM / float(max(w, h))
                    w = max(1, int(round(w * sc)))
                    h = max(1, int(round(h * sc)))
                    out = out.resize((w, h), Image.LANCZOS)
                pmd5 = compute_pixel_md5(out)
                md5_set = get_dir_md5s(rel_dir)
                if pmd5 in md5_set:
                    return None, "dup", 0
                os.makedirs(os.path.dirname(abs_path), exist_ok=True)
                out.save(abs_path, format="WEBP", quality=WEBP_QUALITY, method=4)
                md5_set.add(pmd5)
                sz = os.path.getsize(abs_path)
                return {
                    "sysKey": sk,
                    "modelKey": mk,
                    "title": it["title"],
                    "url": it["url"],
                    "rec": {
                        "path": norm_rel(rel_path),
                        "width": w,
                        "height": h,
                        "opening": it["opening"],
                        "profileColor": it["profileColor"],
                        "glass": it["glass"],
                        "film": it["film"],
                        "handle": it["handle"],
                    },
                }, "ok", sz
        except Exception:
            return None, "decode_err", 0

    done = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = [pool.submit(dl_one, it) for it in plan]
        for fut in as_completed(futs):
            res, st, sz = fut.result()
            done += 1
            if st == "ok" and res:
                saved_by_sys_mod[(res["sysKey"], res["modelKey"])].append(res)
                total_bytes += sz
            elif st == "dup":
                dup_cnt += 1
            else:
                err_cnt += 1
            if done % 30 == 0 or done == len(plan):
                print(f"  Прогресс: {done}/{len(plan)} • дублей: {dup_cnt}")

    # Бэкап и обновление alu_hd_index.json
    hd_path = os.path.join(repo_root, "alu_hd_index.json")
    bdir = os.path.join(tempfile.gettempdir(), f"weststyle_alu_estet_backup_{time.strftime('%Y%m%d_%H%M%S')}")
    os.makedirs(bdir, exist_ok=True)
    if os.path.isfile(hd_path):
        shutil.copy2(hd_path, os.path.join(bdir, "alu_hd_index.json"))
        hd_idx = json.load(open(hd_path, encoding="utf-8"))
    else:
        hd_idx = {"updatedAt": "", "source": "estet_alu", "systems": {}}
    print(f"\nБэкап alu_hd_index.json сохранён в: {bdir}")

    hd_idx["updatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    hd_idx.setdefault("systems", {})
    total_added = 0

    for (sk, mk), items in saved_by_sys_mod.items():
        sys_map = hd_idx["systems"].setdefault(sk, {})
        entry = sys_map.setdefault(mk, {
            "title": items[0]["title"],
            "url": items[0]["url"],
            "images": [],
        })
        seen_p = {norm_rel(x.get("path", "")).lower() for x in (entry.get("images") or []) if isinstance(x, dict)}
        for x in items:
            p_low = x["rec"]["path"].lower()
            if p_low not in seen_p:
                entry.setdefault("images", []).append(x["rec"])
                seen_p.add(p_low)
                total_added += 1

    # Синхронизируем interiolin -> interiolin_evo если есть
    if "interiolin" in hd_idx["systems"] and "interiolin_1" in hd_idx["systems"]["interiolin"]:
        hd_idx["systems"].setdefault("interiolin_evo", {})["interiolin_1"] = hd_idx["systems"]["interiolin"]["interiolin_1"]

    with open(hd_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(hd_idx, f, ensure_ascii=False, indent=2)

    print("\n=== ИТОГ ПО АЛЮМИНИЮ ===")
    print(f"  Новых .webp добавлено в alu_hd_index.json: {total_added} ({total_bytes / (1024*1024):.1f} МБ)")
    print(f"  Пропущено дубликатов (MD5):                {dup_cnt}")
    print(f"  Ошибок загрузки:                           {err_cnt}")
    print("  Обнови сайт через Ctrl + F5 — новые фото сразу загорятся зелёным 🟢 в WestStyle Алюминий!")


if __name__ == "__main__":
    main()
