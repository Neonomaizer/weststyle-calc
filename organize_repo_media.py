#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Организатор и оптимизатор медиафайлов для репозитория weststyle-calc.

Что делает скрипт:
  1. Собирает все изображения из images/, photos/, doorline_hd_images/, img/ и корня репозитория.
  2. Раскладывает строго по чистой структуре:
       img/WestStyle/<Коллекция>/<Модель>/<файл>.webp     (напр. img/WestStyle/Sensation/SE1/...)
       img/DoorLine/<Серия>/<Модель>/<файл>.webp           (напр. img/DoorLine/400/Eva/...)
       img/WestStyleAlu/<Раздел>/<файл>.webp               (Models / Glass / Handles / Schemes / HD/<system>/<model>)
  3. Удаляет все дубликаты (сравнение по пиксельному MD5 — находит дубли даже между PNG и JPG).
  4. Перекодирует все изображения в оптимизированный WebP без изменения размеров (чтобы не съехала ни одна маска!).
  5. Автоматически обновляет все JSON-файлы сайта:
       data.json, data_doorline.json, data_weststyle_alu.json,
       photos_index.json, photos_index_doorline.json, alu_hd_index.json,
       glass_masks.json, film_recipes.json, img_path_map.json
     + сохраняет srcGroup ("photos"/"images") для 100% точного совпадения масок.
  6. Проверяет, что в обновлённых JSON нет ни одной битой ссылки (0 broken links),
     и только после этого удаляет старые папки images/, photos/, doorline_hd_images/ и лишний мусор.
  7. Перед перезаписью сохраняет резервную копию всех исходных JSON во временную папку ОС (%TEMP%),
     чтобы не захламлять Git-репозиторий.

Запуск:
  # Шаг 1 — Безопасный просмотр плана (ничего не меняет на диске):
  python organize_repo_media.py --dry-run

  # Шаг 2 — Полная реорганизация + конвертация в WebP + удаление старых папок и мусора:
  python organize_repo_media.py

  # Дополнительно указать путь к репозиторию вручную:
  python organize_repo_media.py --root "C:\\Users\\NNMZ\\Documents\\GitHub\\weststyle-calc"
"""

import argparse
import hashlib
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

try:
    from PIL import Image
except ImportError:
    print("Установите Pillow: pip install pillow")
    sys.exit(1)

DEFAULT_REPO_ROOT = r"C:\Users\NNMZ\Documents\GitHub\weststyle-calc"
IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff", ".gif"}
WEBP_QUALITY = 86

# Файлы и папки в корне репозитория, которые НИКОГДА не удаляются
PROTECTED_ROOT_ITEMS = {
    ".git", ".github", ".gitignore", ".gitattributes", ".nojekyll", "cname",
    "readme.md", "license", "index.html", "style.css", "styles.css", "app.js",
    "favicon.ico", "favicon.png", "favicon.webp", "robots.txt", "sitemap.xml",
    "data.json", "data_doorline.json", "data_weststyle_alu.json",
    "photos_index.json", "photos_index_doorline.json", "alu_hd_index.json",
    "glass_masks.json", "film_recipes.json", "img_path_map.json",
    "organize_repo_media.py", "parse_weststyle_alu_hd.py", "img",
}

# Старые папки с изображениями (удаляются только после 100% успешной проверки ссылок)
LEGACY_IMG_DIRS = {"images", "photos", "doorline_hd_images"}

# Расширения/шаблоны мусорных файлов в корне (архивы, старые бэкапы app_v*, сохранённые страницы и т.д.)
JUNK_EXTS = {".7z", ".zip", ".rar", ".bak", ".tmp", ".log"}
JUNK_EXACT_FILES = {
    "thumbs.db", ".ds_store", "desktop.ini",
    "weststyle_alu_harvester.user.js", "download_alu_hd.py", "alu_hd_manifest.json",
}

HOMOGLYPHS = str.maketrans({
    "а": "a", "в": "b", "е": "e", "к": "k", "м": "m",
    "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x"
})


def norm_rel(p):
    return str(p or "").replace("\\", "/").lstrip("./")


def fix_typos(s):
    s = str(s or "").replace("ё", "е").replace("Ё", "Е")
    s = re.sub(r"indastrial|indusrial", "industrial", s, flags=re.I)
    s = re.sub(r"venecia|veneciya", "venezia", s, flags=re.I)
    return s.strip()


def norm_token(s):
    s = fix_typos(s).lower()
    s = re.sub(r"\.(jpe?g|png|webp|bmp|gif|tiff?)$", "", s, flags=re.I)
    s = re.sub(r"межкомнатная[\s_-]*дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"[-_]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def compact_code(s):
    t = norm_token(s).translate(HOMOGLYPHS)
    return re.sub(r"[^a-zа-я0-9]", "", t)


def has_fl_marker(s):
    return bool(re.search(r"(?:\d\s*(?:fl|фл)|(?:^|[^a-zа-я0-9])(?:fl|фл))(?:$|[^a-zа-я0-9])", str(s or ""), re.I))


def is_subsequence(short_s, full_s):
    if not short_s or not full_s:
        return False
    i = 0
    for ch in full_s:
        if i < len(short_s) and ch == short_s[i]:
            i += 1
    return i == len(short_s)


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
    # "SE 1" -> "SE1", "SE 1FL" -> "SE1FL", "Monte 9 FL" -> "Monte9FL", "IN 40" -> "IN40"
    s = str(model_code or "").strip()
    s = re.sub(r"\s+(?:etereo\s*glass|dragon\s*glass|фацет(?:\s+сатинат|\s+зеркальный)?|рифл[её]н[а-я]*|рефл[её]н[а-я]*)$", "", s, flags=re.I)
    s = re.sub(r"[\s_-]+(фл|fl)$", "FL", s, flags=re.I)
    return sanitize_folder(s, collapse_spaces=True)


def clean_dl_collection_folder(col_name):
    low = str(col_name or "").lower()
    if "400" in low or "авс" in low or "abs" in low:
        return "400"
    if "500" in low or "модерн" in low:
        return "500"
    m = re.search(r"\b(\d{3})\b", low)
    if m:
        return m.group(1)
    s = re.sub(r"серия\s*", "", str(col_name or ""), flags=re.I)
    s = re.sub(r"\([^)]*\)", "", s).strip()
    return sanitize_folder(s, collapse_spaces=False)


def clean_dl_model_folder(model_code):
    # "ДГ Eva" / "ДО Eva" -> "Eva" (внутри папки Eva лежат и глухие, и остеклённые файлы с префиксом DG/DO)
    s = str(model_code or "").strip()
    s = re.sub(r"^(?:ДГ|ДО|ДУ)[\s_-]+", "", s, flags=re.I)
    s = re.sub(r"\([^)]*\)", "", s).strip()
    return sanitize_folder(s, collapse_spaces=True)


def sanitize_filename_stem(stem):
    s = str(stem or "img").strip()
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", s)
    s = re.sub(r"\s+", "_", s)
    s = re.sub(r"_+", "_", s).strip("._- ")
    if len(s) > 96:
        h = hashlib.md5(s.encode("utf-8", errors="ignore")).hexdigest()[:6]
        s = s[:88].rstrip("._-") + "_" + h
    return s or "img"


def load_json_safe(path):
    if not os.path.exists(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"  [!] Ошибка чтения {path}: {e}")
        return None


def save_json_safe(path, data):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def analyze_image_file(abs_path):
    """Читает изображение, проверяет валидность, возвращает (pixel_md5, width, height, has_alpha, size_bytes)."""
    try:
        raw_sz = os.path.getsize(abs_path)
        with Image.open(abs_path) as im:
            im.load()
            w, h = im.size
            has_alpha = False
            if "A" in im.getbands():
                alpha = im.getchannel("A")
                mn, _ = alpha.getextrema()
                has_alpha = mn < 250
            conv = im.convert("RGBA" if has_alpha else "RGB")
            # Стабильный пиксельный хэш — ловит дубли даже между PNG, JPG и WebP!
            h_obj = hashlib.md5()
            h_obj.update(f"{conv.mode}:{w}x{h}:".encode("ascii"))
            h_obj.update(conv.tobytes())
            return {
                "pixel_md5": h_obj.hexdigest(),
                "width": w,
                "height": h,
                "has_alpha": has_alpha,
                "raw_bytes": raw_sz,
            }
    except Exception:
        return None


def convert_to_webp(src_abs, dst_abs, quality=WEBP_QUALITY, max_dim=0):
    """Конвертирует изображение в WebP (без изменения размеров по умолчанию, чтобы не съехали маски)."""
    os.makedirs(os.path.dirname(dst_abs), exist_ok=True)
    with Image.open(src_abs) as im:
        im.load()
        w, h = im.size
        has_alpha = False
        if "A" in im.getbands():
            mn, _ = im.getchannel("A").getextrema()
            has_alpha = mn < 250
        out_im = im.convert("RGBA" if has_alpha else "RGB")
        if max_dim and max(w, h) > max_dim:
            sc = max_dim / float(max(w, h))
            nw = max(1, int(round(w * sc)))
            nh = max(1, int(round(h * sc)))
            out_im = out_im.resize((nw, nh), Image.LANCZOS)
            w, h = nw, nh
        out_im.save(dst_abs, format="WEBP", quality=quality, method=4)
    return w, h, os.path.getsize(dst_abs)


class WestStyleCatalogMatcher:
    """Точное сопоставление любой картинки WestStyle с (Коллекция, Модель) из data.json."""

    def __init__(self, ws_data):
        self.models = []  # list of dict(col, col_c, code, code_c, is_fl, col_dir, mod_dir, base_image)
        self.by_exact = defaultdict(list)
        if not ws_data or not isinstance(ws_data.get("collections"), list):
            return
        for col in ws_data["collections"]:
            cname = str(col.get("name") or "").strip()
            col_c = compact_code(cname)
            col_dir = clean_ws_collection_folder(cname)
            for m in col.get("models") or []:
                mcode = str(m.get("code") or "").strip()
                is_fl = has_fl_marker(mcode)
                mc = compact_code(mcode).replace("фл", "fl")
                if is_fl and mc and not mc.endswith("fl"):
                    mc += "fl"
                mod_dir = clean_ws_model_folder(mcode)
                rec = {
                    "col": cname,
                    "col_c": col_c,
                    "code": mcode,
                    "code_c": mc,
                    "is_fl": is_fl,
                    "col_dir": col_dir,
                    "mod_dir": mod_dir,
                    "model_id": m.get("id") or "",
                    "base_image": norm_rel(m.get("image") or ""),
                }
                self.models.append(rec)
                keys = {mc}
                if col_c:
                    if not mc.startswith(col_c):
                        keys.add(col_c + mc)
                    else:
                        tail = mc[len(col_c):]
                        if tail:
                            keys.add(tail)
                if col_c == "industrial" and re.match(r"^in(?!s\d)[a-zа-я]", mc):
                    no_in = mc[2:]
                    if no_in:
                        keys.add(no_in)
                        keys.add(col_c + no_in)
                    fm = re.match(r"^inflain(\d+[a-zа-я0-9]*)$", mc)
                    if fm:
                        num = fm.group(1)
                        keys.update({"flain" + num, "industrialflain" + num, "ifl" + num, "industrialifl" + num})
                pm = re.match(r"^([a-zа-я]+)(\d+[a-zа-я0-9]*)$", mc)
                if col_c and pm:
                    pref, num = pm.group(1), pm.group(2)
                    if len(pref) <= 3 and is_subsequence(pref, col_c) and pref not in ("inm", "ins"):
                        keys.add(col_c + num)
                for k in keys:
                    if k:
                        self.by_exact[k].append(rec)

    def match(self, collection_hint, model_hint, full_path_hint=""):
        fl_src = f"{model_hint} {full_path_hint}"
        want_fl = has_fl_marker(fl_src)
        col_c = compact_code(collection_hint)
        mod_c = compact_code(model_hint).replace("фл", "fl")
        if want_fl and mod_c and not mod_c.endswith("fl"):
            mod_c += "fl"

        def pick_best(cands):
            if not cands:
                return None
            # Фильтруем по FL
            fl_ok = [c for c in cands if c["is_fl"] == want_fl]
            pool = fl_ok or cands
            if col_c:
                col_ok = [c for c in pool if c["col_c"] == col_c or c["col_c"] in col_c or col_c in c["col_c"]]
                if col_ok:
                    return col_ok[0]
            return pool[0]

        if mod_c in self.by_exact:
            hit = pick_best(self.by_exact[mod_c])
            if hit:
                return hit

        if col_c and mod_c and not mod_c.startswith(col_c):
            if (col_c + mod_c) in self.by_exact:
                hit = pick_best(self.by_exact[col_c + mod_c])
                if hit:
                    return hit

        if col_c and mod_c.startswith(col_c):
            stripped = mod_c[len(col_c):]
            if stripped in self.by_exact:
                hit = pick_best(self.by_exact[stripped])
                if hit:
                    return hit

        # Fallback: пробуем по полному пути / имени файла
        fname = os.path.splitext(os.path.basename(full_path_hint))[0]
        fc = compact_code(fname)
        for cand_len_model in sorted(self.models, key=lambda x: len(x["code_c"]), reverse=True):
            if cand_len_model["is_fl"] != want_fl:
                continue
            cc = cand_len_model["code_c"]
            if len(cc) >= 3 and (fc.startswith(cc) or (cand_len_model["col_c"] and fc.startswith(cand_len_model["col_c"] + cc))):
                if not col_c or cand_len_model["col_c"] in col_c or col_c in cand_len_model["col_c"]:
                    return cand_len_model

        return None


class DoorLineCatalogMatcher:
    """Точное сопоставление любой картинки DoorLine с (Серия, Модель) из data_doorline.json."""

    def __init__(self, dl_data):
        self.models = []
        self.by_code = defaultdict(list)
        if not dl_data or not isinstance(dl_data.get("collections"), list):
            return
        for col in dl_data["collections"]:
            cname = str(col.get("name") or "").strip()
            col_dir = clean_dl_collection_folder(cname)
            for m in col.get("models") or []:
                mcode = str(m.get("code") or "").strip()
                mc = compact_code(mcode)
                mc_no_pref = re.sub(r"^(?:дг|до|ду)", "", mc)
                mod_dir = clean_dl_model_folder(mcode)
                rec = {
                    "col": cname,
                    "col_dir": col_dir,
                    "code": mcode,
                    "code_c": mc,
                    "code_no_pref": mc_no_pref,
                    "mod_dir": mod_dir,
                    "base_image": norm_rel(m.get("image") or ""),
                }
                self.models.append(rec)
                for k in (mc, mc_no_pref):
                    if k:
                        self.by_code[k].append(rec)

    def match(self, collection_hint, model_hint):
        mc = compact_code(model_hint)
        mc_no_pref = re.sub(r"^(?:дг|до|ду)", "", mc)
        col_dir_hint = clean_dl_collection_folder(collection_hint) if collection_hint else ""
        cands = self.by_code.get(mc) or self.by_code.get(mc_no_pref) or []
        if not cands:
            return None
        if col_dir_hint:
            for c in cands:
                if c["col_dir"] == col_dir_hint:
                    return c
        return cands[0]


def find_all_repo_images(repo_root):
    """Возвращает словарь {rel_path_lower: rel_path_actual} для всех изображений в репозитории."""
    found = {}
    for dirpath, dirnames, filenames in os.walk(repo_root):
        # Не заходим в .git, node_modules, *_files (сохранённые html-папки)
        dirnames[:] = [
            d for d in dirnames
            if d not in (".git", ".github", "node_modules", "__pycache__")
            and not d.endswith("_files")
            and not d.startswith("_backup")
        ]
        for fn in filenames:
            ext = os.path.splitext(fn)[1].lower()
            if ext not in IMG_EXTS:
                continue
            full = os.path.join(dirpath, fn)
            rel = norm_rel(os.path.relpath(full, repo_root))
            found[rel.lower()] = rel
    return found


def resolve_existing_file(rel_path, all_images_map, repo_root):
    """Находит реальный файл на диске (с учётом регистра и запасных папок DoorLine)."""
    r = norm_rel(rel_path)
    if not r:
        return None
    if r.lower() in all_images_map:
        return all_images_map[r.lower()]
    if os.path.isfile(os.path.join(repo_root, r)):
        return r
    # Запасные пути DoorLine (как в app.js)
    if r.startswith("images/doorline/"):
        tail = r[len("images/doorline/"):]
        for alt in (f"doorline_hd_images/{tail}", f"images/doorline_hd_images/{tail}", f"images/{tail}"):
            if alt.lower() in all_images_map:
                return all_images_map[alt.lower()]
    return None


def collect_alu_paths(obj, out_list, key_hint=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str) and (os.path.splitext(v)[1].lower() in IMG_EXTS or "images/alu/" in v.lower() or "img/weststylealu/" in v.lower()):
                out_list.append((obj, k, v, key_hint))
            else:
                collect_alu_paths(v, out_list, k)
    elif isinstance(obj, list):
        for it in obj:
            collect_alu_paths(it, out_list, key_hint)


def classify_alu_subpath(old_rel, key_hint=""):
    low = norm_rel(old_rel).lower()
    base = sanitize_filename_stem(os.path.splitext(os.path.basename(old_rel))[0])
    if "/glass/" in low or key_hint == "glasses":
        return f"img/WestStyleAlu/Glass/{base}.webp"
    if "/handles/" in low or key_hint == "handles":
        return f"img/WestStyleAlu/Handles/{base}.webp"
    if "/hardware/" in low or key_hint == "hardware":
        return f"img/WestStyleAlu/Hardware/{base}.webp"
    if "/options/" in low or key_hint == "options":
        return f"img/WestStyleAlu/Options/{base}.webp"
    if "/schemes/" in low or key_hint == "scheme":
        return f"img/WestStyleAlu/Schemes/{base}.webp"
    if "/models/" in low or key_hint == "modelImage":
        return f"img/WestStyleAlu/Models/{base}.webp"
    if "/hd/" in low:
        parts = norm_rel(old_rel).split("/")
        try:
            hd_i = [x.lower() for x in parts].index("hd")
            tail = parts[hd_i + 1:]
            if len(tail) >= 2:
                sys_dir = sanitize_folder(tail[0])
                stem = sanitize_filename_stem(os.path.splitext(tail[-1])[0])
                mod_m = re.match(r"^([a-zA-Z0-9_-]+?)_[0-9a-f]{8,12}$", stem)
                mod_dir = sanitize_folder(mod_m.group(1), collapse_spaces=True) if mod_m else "General"
                return f"img/WestStyleAlu/HD/{sys_dir}/{mod_dir}/{stem}.webp"
        except ValueError:
            pass
    return f"img/WestStyleAlu/Misc/{base}.webp"


def detect_junk_items(repo_root):
    """Находит мусорные файлы и папки в корне и внутри дерева, не трогая защищённые файлы и Excel-прайсы."""
    junk_files = []
    junk_dirs = []
    for item in sorted(os.listdir(repo_root)):
        low = item.lower()
        full = os.path.join(repo_root, item)
        if low in PROTECTED_ROOT_ITEMS:
            continue
        if os.path.isdir(full):
            if low in LEGACY_IMG_DIRS or low.endswith("_files") or low == "__pycache__":
                junk_dirs.append(item)
            continue
        ext = os.path.splitext(item)[1].lower()
        # Не трогаем Excel-прайсы (*.xlsm / *.xlsx / *.xls) — их лучше хранить или удалять вручную
        if ext in (".xlsx", ".xlsm", ".xls"):
            continue
        is_old_app_backup = bool(re.match(r"^app_v\d+.*\.js$", low))
        is_saved_html = (ext in (".html", ".htm") and low != "index.html")
        is_loose_img = (ext in IMG_EXTS)
        if low in JUNK_EXACT_FILES or ext in JUNK_EXTS or is_old_app_backup or is_saved_html or is_loose_img:
            junk_files.append(item)
    return junk_files, junk_dirs


def main():
    parser = argparse.ArgumentParser(description="Реорганизация медиафайлов weststyle-calc в img/ + WebP + дедупликация")
    parser.add_argument("--root", default="", help=f"Путь к папке репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--dry-run", action="store_true", help="Показать подробный план без изменения файлов на диске")
    parser.add_argument("--quality", type=int, default=WEBP_QUALITY, help=f"Качество WebP (по умолчанию {WEBP_QUALITY})")
    parser.add_argument("--max-dim", type=int, default=0, help="Макс. сторона в px (0 = сохранять исходный размер для 100%% точности масок)")
    parser.add_argument("--keep-old", action="store_true", help="Не удалять старые папки images/, photos/, doorline_hd_images/ и мусор")
    args = parser.parse_args()

    # Определяем корень репозитория
    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "data.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    print(f"=== Организатор медиа weststyle-calc ===")
    print(f"Папка репозитория: {repo_root}")
    print(f"Режим: {'DRY-RUN (только просмотр, без изменений)' if args.dry_run else 'APPLY (конвертация в WebP + обновление JSON)'}")
    if not os.path.isdir(repo_root):
        print(f"[!] Папка не найдена: {repo_root}")
        sys.exit(1)

    # 1. Загружаем все JSON-файлы репозитория
    ws_data = load_json_safe(os.path.join(repo_root, "data.json"))
    dl_data = load_json_safe(os.path.join(repo_root, "data_doorline.json"))
    alu_data = load_json_safe(os.path.join(repo_root, "data_weststyle_alu.json"))
    ws_idx = load_json_safe(os.path.join(repo_root, "photos_index.json"))
    dl_idx = load_json_safe(os.path.join(repo_root, "photos_index_doorline.json"))
    alu_hd_idx = load_json_safe(os.path.join(repo_root, "alu_hd_index.json"))
    glass_masks = load_json_safe(os.path.join(repo_root, "glass_masks.json"))
    film_recipes = load_json_safe(os.path.join(repo_root, "film_recipes.json"))
    old_path_map = load_json_safe(os.path.join(repo_root, "img_path_map.json")) or {}

    ws_matcher = WestStyleCatalogMatcher(ws_data)
    dl_matcher = DoorLineCatalogMatcher(dl_data)

    # 2. Индексируем все существующие файлы изображений в репозитории
    all_images = find_all_repo_images(repo_root)
    print(f"Найдено файлов изображений в репозитории: {len(all_images)}")
    if not all_images:
        print("[!] Изображения не найдены.")
        return

    # 3. Параллельно вычисляем пиксельные хэши и размеры всех файлов
    print("Анализирую изображения и ищу дубликаты (8 потоков)...")
    meta_by_rel = {}
    corrupt_files = []
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {
            pool.submit(analyze_image_file, os.path.join(repo_root, rel)): rel
            for rel in all_images.values()
        }
        for fut in as_completed(futs):
            rel = futs[fut]
            info = fut.result()
            if info:
                meta_by_rel[rel] = info
            else:
                corrupt_files.append(rel)

    total_orig_bytes = sum(m["raw_bytes"] for m in meta_by_rel.values())
    print(f"Валидных картинок: {len(meta_by_rel)} ({total_orig_bytes / (1024*1024):.1f} МБ), битых/пропущено: {len(corrupt_files)}")

    # 4. Назначаем каждой используемой картинке целевую папку:
    #    img/WestStyle/<Col>/<Model>/<file>.webp
    #    img/DoorLine/<Col>/<Model>/<file>.webp
    #    img/WestStyleAlu/<Sub>/.../<file>.webp
    #
    # Храним: src_rel -> list of (target_dir, preferred_stem, priority)
    assignments = defaultdict(list)

    def assign(raw_path, target_dir, stem="", priority=50):
        actual = resolve_existing_file(raw_path, all_images, repo_root)
        if not actual or actual not in meta_by_rel:
            return None
        st = sanitize_filename_stem(stem or os.path.splitext(os.path.basename(actual))[0])
        assignments[actual].append((norm_rel(target_dir).rstrip("/"), st, priority))
        return actual

    # (A) WestStyle photos_index.json (высокий приоритет: самые точные привязки к моделям)
    if isinstance(ws_idx, list):
        for entry in ws_idx:
            if not isinstance(entry, dict) or not entry.get("path"):
                continue
            p = entry["path"]
            m_hit = ws_matcher.match(entry.get("collection", ""), entry.get("model", ""), p)
            if m_hit:
                tdir = f"img/WestStyle/{m_hit['col_dir']}/{m_hit['mod_dir']}"
            else:
                cdir = clean_ws_collection_folder(entry.get("collection") or "Other")
                mdir = clean_ws_model_folder(entry.get("model") or os.path.splitext(os.path.basename(p))[0])
                tdir = f"img/WestStyle/{cdir}/{mdir}"
            stem = os.path.splitext(os.path.basename(entry.get("file") or p))[0]
            assign(p, tdir, stem=stem, priority=90)

    # (B) WestStyle data.json (базовые превью моделей)
    ws_base_usage = defaultdict(set)
    if isinstance(ws_data, dict):
        for col in ws_data.get("collections") or []:
            cdir = clean_ws_collection_folder(col.get("name") or "Other")
            for m in col.get("models") or []:
                img_p = m.get("image") or ""
                actual = resolve_existing_file(img_p, all_images, repo_root)
                if actual and actual in meta_by_rel:
                    mdir = clean_ws_model_folder(m.get("code") or m.get("id") or "Model")
                    ws_base_usage[actual].add((cdir, mdir))

        for actual, targets in ws_base_usage.items():
            if len(targets) == 1:
                cdir, mdir = next(iter(targets))
                assign(actual, f"img/WestStyle/{cdir}/{mdir}", stem=f"{mdir}_base", priority=80)
            else:
                # Одно и то же базовое фото делят несколько моделей — кладём 1 раз в _Common коллекции (или _Common)
                cols = {c for c, _ in targets}
                if len(cols) == 1:
                    cdir = next(iter(cols))
                    assign(actual, f"img/WestStyle/{cdir}/_Common", priority=75)
                else:
                    assign(actual, "img/WestStyle/_Common", priority=75)

    # (C) DoorLine photos_index_doorline.json
    if isinstance(dl_idx, list):
        for entry in dl_idx:
            if not isinstance(entry, dict) or not entry.get("path"):
                continue
            p = entry["path"]
            m_hit = dl_matcher.match(entry.get("collection", ""), entry.get("model", ""))
            if m_hit:
                tdir = f"img/DoorLine/{m_hit['col_dir']}/{m_hit['mod_dir']}"
            else:
                cdir = clean_dl_collection_folder(entry.get("collection") or "Other")
                mdir = clean_dl_model_folder(entry.get("model") or os.path.splitext(os.path.basename(p))[0])
                tdir = f"img/DoorLine/{cdir}/{mdir}"
            stem = os.path.splitext(os.path.basename(entry.get("file") or p))[0]
            assign(p, tdir, stem=stem, priority=90)

    # (D) DoorLine data_doorline.json
    dl_base_usage = defaultdict(set)
    if isinstance(dl_data, dict):
        for col in dl_data.get("collections") or []:
            cdir = clean_dl_collection_folder(col.get("name") or "Other")
            for m in col.get("models") or []:
                img_p = m.get("image") or ""
                actual = resolve_existing_file(img_p, all_images, repo_root)
                if actual and actual in meta_by_rel:
                    mdir = clean_dl_model_folder(m.get("code") or m.get("id") or "Model")
                    dl_base_usage[actual].add((cdir, mdir))

        for actual, targets in dl_base_usage.items():
            if len(targets) == 1:
                cdir, mdir = next(iter(targets))
                assign(actual, f"img/DoorLine/{cdir}/{mdir}", stem=f"{mdir}_base", priority=80)
            else:
                cols = {c for c, _ in targets}
                if len(cols) == 1:
                    assign(actual, f"img/DoorLine/{next(iter(cols))}/_Common", priority=75)
                else:
                    assign(actual, "img/DoorLine/_Common", priority=75)

    # (E) WestStyle Alumin: data_weststyle_alu.json + alu_hd_index.json
    alu_refs = []
    if isinstance(alu_data, dict):
        collect_alu_paths(alu_data, alu_refs)
        for _, _, old_v, k_hint in alu_refs:
            dst_full = classify_alu_subpath(old_v, k_hint)
            assign(old_v, os.path.dirname(dst_full), stem=os.path.splitext(os.path.basename(dst_full))[0], priority=92)

    if isinstance(alu_hd_idx, dict) and isinstance(alu_hd_idx.get("systems"), dict):
        for sys_k, sys_map in alu_hd_idx["systems"].items():
            if not isinstance(sys_map, dict):
                continue
            for mod_k, mod_entry in sys_map.items():
                if not isinstance(mod_entry, dict):
                    continue
                for img_rec in mod_entry.get("images") or []:
                    if not isinstance(img_rec, dict) or not img_rec.get("path"):
                        continue
                    sdir = sanitize_folder(sys_k)
                    mdir = sanitize_folder(mod_k, collapse_spaces=True)
                    assign(img_rec["path"], f"img/WestStyleAlu/HD/{sdir}/{mdir}", priority=95)

    # (F) Проверяем ссылки из glass_masks.json и film_recipes.json (если какие-то фото не попали в индексы)
    if isinstance(glass_masks, dict):
        for mk, rec in glass_masks.items():
            if not isinstance(rec, dict) or not rec.get("imagePath"):
                continue
            actual = resolve_existing_file(rec["imagePath"], all_images, repo_root)
            if actual and actual not in assignments:
                fac = rec.get("factory") or "weststyle"
                if fac == "doorline":
                    cdir = clean_dl_collection_folder(rec.get("collection") or "Other")
                    mdir = clean_dl_model_folder(rec.get("modelCode") or "Model")
                    assign(actual, f"img/DoorLine/{cdir}/{mdir}", priority=70)
                else:
                    m_hit = ws_matcher.match(rec.get("collection", ""), rec.get("modelCode", ""), actual)
                    if m_hit:
                        assign(actual, f"img/WestStyle/{m_hit['col_dir']}/{m_hit['mod_dir']}", priority=70)
                    else:
                        cdir = clean_ws_collection_folder(rec.get("collection") or "Other")
                        mdir = clean_ws_model_folder(rec.get("modelCode") or "Model")
                        assign(actual, f"img/WestStyle/{cdir}/{mdir}", priority=70)

    if isinstance(film_recipes, dict):
        for fk, rec in film_recipes.items():
            if not isinstance(rec, dict) or rec.get("deleted"):
                continue
            for fld in ("targetPath", "donorPath"):
                p = rec.get(fld)
                if not p:
                    continue
                actual = resolve_existing_file(p, all_images, repo_root)
                if actual and actual not in assignments:
                    m_hit = ws_matcher.match("", rec.get("modelCode", ""), actual)
                    if m_hit:
                        assign(actual, f"img/WestStyle/{m_hit['col_dir']}/{m_hit['mod_dir']}", priority=65)
                    else:
                        assign(actual, "img/WestStyle/_Common", priority=40)

    # (G) Специальные известные файлы (Harmony HR1–HR6, SE 1 FL, glass swatches etereo/dragon, favicon)
    extra_discovered_ws = []
    for rel in sorted(meta_by_rel.keys()):
        if rel in assignments:
            continue
        low = rel.lower()
        bn = os.path.basename(rel)
        bn_low = bn.lower()

        if bn_low.startswith("favicon"):
            continue  # favicon в корне остаётся нетронутым

        if ("/glass/" in f"/{low}" or "/_glass/" in f"/{low}") and any(k in bn_low for k in ("etereo", "dragon", "aurum")):
            assign(rel, "img/WestStyle/_Glass", stem=os.path.splitext(bn)[0].lower(), priority=90)
            continue

        if "harmony" in low and re.match(r"^hr\d", bn_low):
            mm = re.match(r"^(hr\d)", bn_low)
            mdir = mm.group(1).upper()
            assign(rel, f"img/WestStyle/Harmony/{mdir}", priority=88)
            extra_discovered_ws.append((rel, "Harmony", mdir, bn))
            continue

        if re.search(r"se[\s_-]*1[\s_-]*(?:fl|фл)", bn_low):
            assign(rel, "img/WestStyle/Sensation/SE1FL", stem="SE1FL", priority=88)
            extra_discovered_ws.append((rel, "Sensation", "SE 1FL", bn))
            continue

        if low.startswith("images/alu/") or low.startswith("img/weststylealu/"):
            dst_full = classify_alu_subpath(rel)
            assign(rel, os.path.dirname(dst_full), stem=os.path.splitext(os.path.basename(dst_full))[0], priority=85)
            continue

    # 5. Определяем итоговое размещение и ДЕДУПЛИКАЦИЮ по пиксельному хэшу
    #    - Сначала для каждого исходного файла выбираем лучшую целевую папку (по приоритету).
    #    - Затем в пределах одного (target_dir, pixel_md5) оставляем ОДИН канонический .webp.
    #    - Глобальные полные дубликаты в рамках одного раздела также схлопываем (сохраняя ссылку в path_map).
    chosen_target_by_src = {}
    for src_rel, opts in assignments.items():
        opts_sorted = sorted(opts, key=lambda x: (-x[2], x[0], x[1]))
        chosen_target_by_src[src_rel] = (opts_sorted[0][0], opts_sorted[0][1])

    # Группируем по (target_dir, pixel_md5) — дедупликация внутри каждой папки модели
    dir_hash_canonical = {}  # (target_dir, pixel_md5) -> dst_rel
    used_dst_paths = set()
    convert_jobs = []        # (src_rel, dst_rel)
    path_map = dict(old_path_map)  # old_rel -> new_rel
    duplicates_removed = 0

    # Стабильный порядок: сначала более короткие/чистые имена и файлы из images/ (обычно выше качество)
    sorted_srcs = sorted(
        chosen_target_by_src.keys(),
        key=lambda r: (0 if r.startswith("img/") else (1 if r.startswith("images/") else 2), len(r), r.lower())
    )

    for src_rel in sorted_srcs:
        tdir, stem = chosen_target_by_src[src_rel]
        p_md5 = meta_by_rel[src_rel]["pixel_md5"]
        dh_key = (tdir, p_md5)

        if dh_key in dir_hash_canonical:
            # Точный пиксельный дубликат в этой же папке! Не копируем второй раз, просто маппим путь.
            canonical_dst = dir_hash_canonical[dh_key]
            path_map[src_rel] = canonical_dst
            duplicates_removed += 1
            continue

        # Генерируем уникальное имя .webp в целевой папке
        cand_dst = f"{tdir}/{stem}.webp"
        if cand_dst.lower() in used_dst_paths:
            cand_dst = f"{tdir}/{stem}_{p_md5[:6]}.webp"
        idx_c = 2
        while cand_dst.lower() in used_dst_paths:
            cand_dst = f"{tdir}/{stem}_{p_md5[:6]}_{idx_c}.webp"
            idx_c += 1

        used_dst_paths.add(cand_dst.lower())
        dir_hash_canonical[dh_key] = cand_dst
        path_map[src_rel] = cand_dst
        convert_jobs.append((src_rel, cand_dst))

    unreferenced_imgs = [r for r in meta_by_rel.keys() if r not in chosen_target_by_src and not os.path.basename(r).lower().startswith("favicon")]

    # Статистика по папкам
    folder_counts = defaultdict(int)
    for _, dst_rel in convert_jobs:
        top2 = "/".join(dst_rel.split("/")[:2])
        folder_counts[top2] += 1

    junk_files, junk_dirs = detect_junk_items(repo_root)

    print("\n--- ПЛАН РЕОРГАНИЗАЦИИ ---")
    print(f"  Уникальных .webp файлов будет создано: {len(convert_jobs)}")
    for k, v in sorted(folder_counts.items()):
        print(f"    • {k}/... : {v} файлов")
    print(f"  Точных дубликатов (схлопнуто по пиксельному хэшу): {duplicates_removed}")
    print(f"  Лишних/неиспользуемых картинок (не переносим):     {len(unreferenced_imgs)}")
    if not args.keep_old:
        print(f"  Старые папки к удалению после проверки:            {junk_dirs or 'нет'}")
        print(f"  Лишние файлы в корне к удалению:                   {len(junk_files)}")
        for jf in junk_files[:15]:
            print(f"    - {jf}")
        if len(junk_files) > 15:
            print(f"    ... и ещё {len(junk_files) - 15}")

    print("\nПримеры новых путей:")
    for src_r, dst_r in convert_jobs[:10]:
        print(f"  {src_r}  ==>  {dst_r}")

    if args.dry_run:
        print("\n[DRY-RUN] Готово. Изменений на диске не вносилось.")
        print("Чтобы выполнить всё по-настоящему, запусти без --dry-run:")
        print("  python organize_repo_media.py")
        return

    # 6. Резервная копия всех JSON во временную папку ОС (репозиторий остаётся чистым!)
    backup_dir = os.path.join(tempfile.gettempdir(), f"weststyle_calc_json_backup_{time.strftime('%Y%m%d_%H%M%S')}")
    os.makedirs(backup_dir, exist_ok=True)
    for jname in ("data.json", "data_doorline.json", "data_weststyle_alu.json",
                  "photos_index.json", "photos_index_doorline.json", "alu_hd_index.json",
                  "glass_masks.json", "film_recipes.json", "img_path_map.json"):
        jp = os.path.join(repo_root, jname)
        if os.path.isfile(jp):
            shutil.copy2(jp, os.path.join(backup_dir, jname))
    print(f"\nРезервная копия JSON сохранена в: {backup_dir}")

    # 7. Конвертация всех уникальных изображений в WebP в 8 потоков
    #    Если src и dst совпадают (повторный запуск), сначала пишем во временный файл.
    print(f"\nКонвертирую {len(convert_jobs)} файлов в WebP (качество {args.quality}, 8 потоков)...")
    new_dims = {}  # dst_rel -> (w, h)
    total_new_bytes = 0
    errors = []

    def do_one(src_rel, dst_rel):
        src_abs = os.path.join(repo_root, src_rel)
        dst_abs = os.path.join(repo_root, dst_rel)
        same_file = os.path.normcase(os.path.abspath(src_abs)) == os.path.normcase(os.path.abspath(dst_abs))
        if same_file and src_rel.lower().endswith(".webp") and args.max_dim == 0:
            m = meta_by_rel[src_rel]
            return dst_rel, m["width"], m["height"], m["raw_bytes"]
        tmp_dst = dst_abs + ".tmp.webp" if same_file else dst_abs
        w, h, sz = convert_to_webp(src_abs, tmp_dst, quality=args.quality, max_dim=args.max_dim)
        if same_file:
            os.replace(tmp_dst, dst_abs)
        return dst_rel, w, h, sz

    done_n = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(do_one, s, d): (s, d) for s, d in convert_jobs}
        for fut in as_completed(futs):
            s, d = futs[fut]
            try:
                dst_r, w, h, sz = fut.result()
                new_dims[dst_r] = (w, h)
                total_new_bytes += sz
            except Exception as e:
                errors.append((s, d, str(e)))
            done_n += 1
            if done_n % 100 == 0 or done_n == len(convert_jobs):
                print(f"  Прогресс: {done_n}/{len(convert_jobs)} ({total_new_bytes / (1024*1024):.1f} МБ)")

    if errors:
        print(f"[!] Ошибки конвертации ({len(errors)} шт.):")
        for s, d, err in errors[:10]:
            print(f"  - {s} -> {d}: {err}")
        print("[!] Остановка перед удалением старых файлов, чтобы ничего не потерять.")
        sys.exit(1)

    # Быстрый поиск нового пути (с учётом регистра и DoorLine fallback)
    path_map_lower = {norm_rel(k).lower(): v for k, v in path_map.items()}

    def remap_path(raw_p):
        if not raw_p or not isinstance(raw_p, str):
            return raw_p
        r = norm_rel(raw_p)
        if r in path_map:
            return path_map[r]
        if r.lower() in path_map_lower:
            return path_map_lower[r.lower()]
        actual = resolve_existing_file(r, all_images, repo_root)
        if actual and actual in path_map:
            return path_map[actual]
        return raw_p

    # 8. Обновляем ВСЕ JSON-файлы сайта
    print("\nОбновляю JSON-файлы и индексы сайта...")

    # 8.1 data.json
    if isinstance(ws_data, dict):
        for col in ws_data.get("collections") or []:
            for m in col.get("models") or []:
                if m.get("image"):
                    m["image"] = remap_path(m["image"])
        save_json_safe(os.path.join(repo_root, "data.json"), ws_data)

    # 8.2 data_doorline.json
    if isinstance(dl_data, dict):
        for col in dl_data.get("collections") or []:
            for m in col.get("models") or []:
                if m.get("image"):
                    m["image"] = remap_path(m["image"])
        save_json_safe(os.path.join(repo_root, "data_doorline.json"), dl_data)

    # 8.3 data_weststyle_alu.json
    if isinstance(alu_data, dict):
        for parent_obj, k, old_v, _ in alu_refs:
            parent_obj[k] = remap_path(old_v)
        save_json_safe(os.path.join(repo_root, "data_weststyle_alu.json"), alu_data)

    # 8.4 photos_index.json (сохраняем srcGroup + дедуплицируем записи + добавляем Harmony / SE 1 FL)
    if isinstance(ws_idx, list):
        new_ws_idx = []
        seen_ws_entries = set()
        for entry in ws_idx:
            if not isinstance(entry, dict) or not entry.get("path"):
                continue
            old_p = norm_rel(entry["path"])
            new_p = remap_path(old_p)
            if not os.path.isfile(os.path.join(repo_root, new_p)):
                continue
            src_group = entry.get("srcGroup") or ("photos" if old_p.startswith("photos/") else "images")
            e_copy = dict(entry)
            e_copy["path"] = new_p
            e_copy["file"] = os.path.basename(new_p)
            e_copy["srcGroup"] = src_group
            dedup_k = (new_p.lower(), norm_token(e_copy.get("model", "")), norm_token(e_copy.get("color", "")))
            if dedup_k in seen_ws_entries:
                continue
            seen_ws_entries.add(dedup_k)
            new_ws_idx.append(e_copy)

        for rel, col_n, mod_n, bn in extra_discovered_ws:
            new_p = remap_path(rel)
            if not os.path.isfile(os.path.join(repo_root, new_p)):
                continue
            dedup_k = (new_p.lower(), norm_token(mod_n), "")
            if dedup_k in seen_ws_entries:
                continue
            seen_ws_entries.add(dedup_k)
            new_ws_idx.append({
                "path": new_p,
                "collection": col_n,
                "model": mod_n,
                "folder": os.path.basename(os.path.dirname(new_p)),
                "file": os.path.basename(new_p),
                "color": "",
                "srcGroup": "photos" if rel.startswith("photos/") else "images",
            })

        save_json_safe(os.path.join(repo_root, "photos_index.json"), new_ws_idx)

    # 8.5 photos_index_doorline.json
    if isinstance(dl_idx, list):
        new_dl_idx = []
        seen_dl = set()
        for entry in dl_idx:
            if not isinstance(entry, dict) or not entry.get("path"):
                continue
            new_p = remap_path(entry["path"])
            if not os.path.isfile(os.path.join(repo_root, new_p)):
                continue
            e_copy = dict(entry)
            e_copy["path"] = new_p
            e_copy["file"] = os.path.basename(new_p)
            dedup_k = (new_p.lower(), norm_token(e_copy.get("model", "")), norm_token(e_copy.get("color", "")))
            if dedup_k in seen_dl:
                continue
            seen_dl.add(dedup_k)
            new_dl_idx.append(e_copy)
        save_json_safe(os.path.join(repo_root, "photos_index_doorline.json"), new_dl_idx)

    # 8.6 alu_hd_index.json
    if isinstance(alu_hd_idx, dict) and isinstance(alu_hd_idx.get("systems"), dict):
        for sys_k, sys_map in alu_hd_idx["systems"].items():
            if not isinstance(sys_map, dict):
                continue
            for mod_k, mod_entry in sys_map.items():
                if not isinstance(mod_entry, dict):
                    continue
                new_imgs = []
                seen_a = set()
                for img_rec in mod_entry.get("images") or []:
                    if not isinstance(img_rec, dict) or not img_rec.get("path"):
                        continue
                    new_p = remap_path(img_rec["path"])
                    if not os.path.isfile(os.path.join(repo_root, new_p)):
                        continue
                    ic = dict(img_rec)
                    ic["path"] = new_p
                    if new_p in new_dims:
                        ic["width"], ic["height"] = new_dims[new_p]
                    sig = (new_p.lower(), ic.get("opening", ""), ic.get("profileColor", ""), ic.get("glass", ""), ic.get("film", ""))
                    if sig in seen_a:
                        continue
                    seen_a.add(sig)
                    new_imgs.append(ic)
                mod_entry["images"] = new_imgs
        save_json_safe(os.path.join(repo_root, "alu_hd_index.json"), alu_hd_idx)

    # 8.7 glass_masks.json (обновляем imagePath + фиксируем srcGroup + размеры при resize)
    if isinstance(glass_masks, dict):
        for mk, rec in glass_masks.items():
            if not isinstance(rec, dict):
                continue
            if rec.get("imagePath"):
                old_p = norm_rel(rec["imagePath"])
                if not rec.get("srcGroup"):
                    rec["srcGroup"] = "photos" if old_p.startswith("photos/") else "images"
                new_p = remap_path(old_p)
                rec["imagePath"] = new_p
                if new_p in new_dims and args.max_dim > 0:
                    rec["imageWidth"], rec["imageHeight"] = new_dims[new_p]
            # Если в glass_masks.json лежат рецепты плёнок (film:: / swatch::)
            for fld in ("targetPath", "donorPath"):
                if rec.get(fld):
                    rec[fld] = remap_path(rec[fld])
        save_json_safe(os.path.join(repo_root, "glass_masks.json"), glass_masks)

    # 8.8 film_recipes.json
    if isinstance(film_recipes, dict):
        for fk, rec in film_recipes.items():
            if not isinstance(rec, dict):
                continue
            for fld in ("targetPath", "donorPath"):
                if rec.get(fld):
                    rec[fld] = remap_path(rec[fld])
        save_json_safe(os.path.join(repo_root, "film_recipes.json"), film_recipes)

    # 8.9 Сохраняем img_path_map.json (для автоматического ремапа облачных масок и localStorage в app.js)
    compact_map = {}
    for k, v in path_map.items():
        nk = norm_rel(k)
        nv = norm_rel(v)
        # Разворачиваем цепочку переадресаций A -> B -> C => A -> C
        seen_chain = {nk}
        while nv in path_map and path_map[nv] != nv and path_map[nv] not in seen_chain:
            seen_chain.add(nv)
            nv = norm_rel(path_map[nv])
        if nk != nv and os.path.isfile(os.path.join(repo_root, nv)):
            compact_map[nk] = nv
    save_json_safe(os.path.join(repo_root, "img_path_map.json"), compact_map)

    # 8.9.5 Обновляем ссылки на картинки в index.html (если есть images/... или photos/...)
    idx_html_path = os.path.join(repo_root, "index.html")
    if os.path.isfile(idx_html_path):
        try:
            with open(idx_html_path, "r", encoding="utf-8") as f:
                htxt = f.read()
            new_htxt = htxt
            for old_k, new_v in compact_map.items():
                if old_k in new_htxt:
                    new_htxt = new_htxt.replace(old_k, new_v)
            if new_htxt != htxt:
                with open(idx_html_path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(new_htxt)
        except Exception:
            pass

    # 8.10 Обновляем OUT_IMG_DIR в parse_weststyle_alu_hd.py (если он лежит рядом)
    alu_parser_path = os.path.join(repo_root, "parse_weststyle_alu_hd.py")
    if os.path.isfile(alu_parser_path):
        try:
            with open(alu_parser_path, "r", encoding="utf-8") as f:
                ptxt = f.read()
            new_ptxt = ptxt.replace('os.path.join("images", "alu", "hd")', 'os.path.join("img", "WestStyleAlu", "HD")')
            new_ptxt = new_ptxt.replace('f"images/alu/hd/{safe_sys}/{fname}"', 'f"img/WestStyleAlu/HD/{safe_sys}/{fname}"')
            if new_ptxt != ptxt:
                with open(alu_parser_path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(new_ptxt)
        except Exception:
            pass

    # 9. Контрольная проверка всех ссылок перед удалением старых папок
    broken = []
    def verify_ref(src_name, p):
        if not p or not isinstance(p, str):
            return
        r = norm_rel(p)
        if not os.path.isfile(os.path.join(repo_root, r)):
            broken.append((src_name, r))

    if isinstance(ws_data, dict):
        for col in ws_data.get("collections") or []:
            for m in col.get("models") or []:
                verify_ref("data.json", m.get("image"))
    if isinstance(dl_data, dict):
        for col in dl_data.get("collections") or []:
            for m in col.get("models") or []:
                verify_ref("data_doorline.json", m.get("image"))
    if isinstance(alu_data, dict):
        chk_alu = []
        collect_alu_paths(alu_data, chk_alu)
        for _, _, v, _ in chk_alu:
            verify_ref("data_weststyle_alu.json", v)

    print(f"\nПроверка ссылок: битых ссылок в каталогах = {len(broken)}")
    if broken:
        for sn, bp in broken[:10]:
            print(f"  [!] Битая ссылка ({sn}): {bp}")
        print("[!] Старые папки НЕ удалены из-за найденных битых ссылок.")
        return

    # 10. Удаление старых папок images/, photos/, doorline_hd_images/ и лишнего мусора
    if not args.keep_old:
        removed_dirs_n = 0
        removed_files_n = 0
        for d in junk_dirs:
            full_d = os.path.join(repo_root, d)
            if os.path.isdir(full_d):
                shutil.rmtree(full_d, ignore_errors=True)
                removed_dirs_n += 1
        for fn in junk_files:
            full_f = os.path.join(repo_root, fn)
            if os.path.isfile(full_f):
                try:
                    os.remove(full_f)
                    removed_files_n += 1
                except Exception:
                    pass
        # Удаляем старые неиспользуемые файлы внутри самой папки img/ (если были от предыдущих версий)
        expected_img_abs = {os.path.normcase(os.path.abspath(os.path.join(repo_root, d))) for _, d in convert_jobs}
        img_root = os.path.join(repo_root, "img")
        if os.path.isdir(img_root):
            for dp, _, fns in os.walk(img_root, topdown=False):
                for fn in fns:
                    fp = os.path.join(dp, fn)
                    if os.path.normcase(os.path.abspath(fp)) not in expected_img_abs:
                        try:
                            os.remove(fp)
                            removed_files_n += 1
                        except Exception:
                            pass
                if not os.listdir(dp):
                    try:
                        os.rmdir(dp)
                    except Exception:
                        pass
        print(f"Очистка завершена: удалено старых папок: {removed_dirs_n}, лишних/старых файлов: {removed_files_n}")

    saved_mb = (total_orig_bytes - total_new_bytes) / (1024 * 1024)
    print("\n=== ИТОГ ===")
    print(f"  Итоговых .webp в img/:  {len(convert_jobs)}")
    print(f"  Удалено дубликатов:     {duplicates_removed}")
    print(f"  Размер ДО:              {total_orig_bytes / (1024*1024):.1f} МБ")
    print(f"  Размер ПОСЛЕ (WebP):    {total_new_bytes / (1024*1024):.1f} МБ (экономия: {saved_mb:.1f} МБ)")
    print("  Не забудь заменить app.js на обновлённый app_v68_unified_img_v337.js (v3.37) и обновить сайт через Ctrl + F5!")


if __name__ == "__main__":
    main()
