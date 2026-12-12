#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Единый скрипт обслуживания репозитория weststyle-calc:
  1. Делает резервную копию всех JSON и удаляемых скриптов в %TEMP% (не засоряя Git).
  2. Удаляет из папки репозитория все лишние/временные .py, app_v*.js, .html, .json, .csv и кэши
     (оставляет только файлы, нужные для работы сайта: index.html, style.css, app.js, data*.json,
      *_index.json, glass_masks.json, film_recipes.json, img_path_map.json и папку img/).
  3. Пересобирает photos_index.json, photos_index_doorline.json и alu_hd_index.json
     СТРОГО по реально существующим файлам в папке img/:
       • Удаляет все битые записи (из-за которых в браузере появлялись ошибки 404 Not Found).
       • Автоматически добавляет все новые .webp файлы из img/WestStyle/, img/DoorLine/ и img/WestStyleAlu/HD/.
       • Автоматически распознаёт модель, цвет плёнки и стекло из имени файла.
  4. Создаёт пустой film_recipes.json (если отсутствует), чтобы убрать 404 в консоли браузера.

Запуск:
  # 1. Безопасный просмотр плана (ничего не удаляет и не меняет):
  python rebuild_and_clean.py --dry-run

  # 2. Выполнить полную очистку лишних файлов + пересбор индексов по папке img/:
  python rebuild_and_clean.py

  # 3. То же самое + удалить сам rebuild_and_clean.py после завершения:
  python rebuild_and_clean.py --self-delete
"""

import argparse
import json
import os
import re
import shutil
import sys
import tempfile
import time

try:
    from PIL import Image
except ImportError:
    Image = None

DEFAULT_REPO_ROOT = r"C:\Users\NNMZ\Documents\GitHub\weststyle-calc"
IMG_EXTS = {".webp", ".png", ".jpg", ".jpeg"}

# Файлы и папки, строго необходимые для работы сайта (НИКОГДА не удаляются)
KEEP_ROOT_FILES = {
    "index.html",
    "style.css",
    "app.js",
    "data.json",
    "data_doorline.json",
    "data_weststyle_alu.json",
    "photos_index.json",
    "photos_index_doorline.json",
    "alu_hd_index.json",
    "glass_masks.json",
    "film_recipes.json",
    "img_path_map.json",
    "cname",
    "readme.md",
    ".gitignore",
    ".nojekyll",
}

KEEP_ROOT_DIRS = {
    "img",
    ".git",
    ".github",
}

HOMOGLYPHS = str.maketrans("авекмнорстух", "abekmhopctyx")


def norm_rel(p):
    return str(p or "").replace("\\", "/").lstrip("./")


def norm_token(s):
    s = str(s or "").lower().replace("ё", "е")
    s = re.sub(r"\.(jpe?g|png|webp)$", "", s, flags=re.I)
    s = re.sub(r"межкомнатная[\s_-]*дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"[-_]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def compact_code(s):
    return re.sub(r"[^a-zа-я0-9]", "", norm_token(s).translate(HOMOGLYPHS))


def load_json_safe(path, default=None):
    if not os.path.isfile(path):
        return default
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception as e:
        print(f"  [!] Ошибка чтения {os.path.basename(path)}: {e}")
        return default


def save_json_safe(path, data):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def get_image_dims(abs_path):
    if Image is None:
        return 0, 0
    try:
        with Image.open(abs_path) as im:
            return int(im.size[0]), int(im.size[1])
    except Exception:
        return 0, 0


def build_ws_catalog_lookup(ws_data):
    """Карта для точного определения официального названия коллекции и кода модели WestStyle."""
    col_by_comp = {}
    mod_by_col_and_comp = {}
    mod_global = {}

    for col in (ws_data or {}).get("collections") or []:
        c_name = str(col.get("name") or "").strip()
        if not c_name:
            continue
        ck = compact_code(c_name)
        col_by_comp[ck] = c_name
        for m in col.get("models") or []:
            m_code = str(m.get("code") or "").strip()
            if not m_code:
                continue
            # Базовый код без суффикса стекла
            base_code = re.sub(
                r"\s+(?:etereo\s*glass|dragon\s*glass|фацет(?:\s+сатинат|\s+зеркальный)?|рифл[её]н[а-я]*|рефл[её]н[а-я]*|стекло\b.*|зеркало\b.*)$",
                "",
                m_code,
                flags=re.I,
            ).strip() or m_code
            mk = compact_code(base_code)
            if (ck, mk) not in mod_by_col_and_comp:
                mod_by_col_and_comp[(ck, mk)] = base_code
            mod_global.setdefault(mk, (c_name, base_code))

    return col_by_comp, mod_by_col_and_comp, mod_global


def parse_ws_filename_meta(filename, col_name, model_code):
    """
    Разбирает имя файла в img/WestStyle/<Col>/<Mod>/<filename>:
      1. Новый формат (ESTET / v3):
         SE2__Белый__Триплекс_Dragon_Glass__Без_рисунка.webp
         SE2__Сенди__Сатинат_Бронза__Стекло_1.webp
      2. Формат organize_repo_media.py:
         SE_2_Бежевый_v0_base.webp
         IN40_Дуб_эссе_v0_base.webp
    """
    stem = os.path.splitext(filename)[0]
    is_estet = False
    color = ""
    variant = ""
    edge = ""

    if "__" in stem:
        parts = [p.strip() for p in stem.split("__") if p.strip()]
        # Убираем служебные хвосты (_v0, _base, _estet_xxxxxx)
        clean_parts = []
        for p in parts:
            if re.match(r"^(?:v\d+|base|gold|estet_[0-9a-f]+)$", p, re.I):
                if p.lower().startswith("estet_"):
                    is_estet = True
                continue
            p_no_estet = re.sub(r"_estet_[0-9a-f]+$", "", p, flags=re.I).strip()
            if p_no_estet != p:
                is_estet = True
            if p_no_estet:
                clean_parts.append(p_no_estet)

        if len(clean_parts) >= 2:
            # parts[0] — код модели (SE2), parts[1] — цвет плёнки, parts[2..] — стекло и рисунок
            color = clean_parts[1].replace("_", " ").strip()
            if len(clean_parts) >= 3:
                variant = " ".join(x.replace("_", " ").strip() for x in clean_parts[2:])
            # Если 3+ смысловых частей (Модель__Цвет__Стекло) или есть маркер estet -> источник estet
            if len(clean_parts) >= 3 or "__estet_" in stem.lower():
                is_estet = True
        elif len(clean_parts) == 1:
            color = clean_parts[0].replace("_", " ").strip()
    else:
        # Старый формат с одинарным подчёркиванием: SE_2_Бежевый_v0_base
        s = re.sub(r"_(?:v\d+|base|gold)$", "", stem, flags=re.I).strip()
        # Откусываем префикс модели в начале имени файла
        m_comp = compact_code(model_code)
        tokens = s.split("_")
        cut = 0
        acc = ""
        for idx, tok in enumerate(tokens):
            acc += compact_code(tok)
            if acc == m_comp:
                cut = idx + 1
                break
            if len(acc) > len(m_comp):
                break
        rest = " ".join(tokens[cut:]).strip() if cut > 0 else " ".join(tokens).strip()
        color = rest

    # Убираем дублирующий суффикс _2 / _3 в конце цвета или варианта, если он от уникализации имени
    color = re.sub(r"\s+\d+$", "", color).strip() if color and not re.search(r"(?:ral|ncs|ст\.?|стекло)\s*\d+$", color, re.I) else color
    return color, variant, edge, is_estet


def rebuild_weststyle_index(repo_root, ws_data, old_ws_idx, dry_run=False):
    ws_root = os.path.join(repo_root, "img", "WestStyle")
    col_by_comp, mod_by_col_and_comp, mod_global = build_ws_catalog_lookup(ws_data)

    # Индексируем валидные записи из старого photos_index.json (только если файл реально есть на диске!)
    valid_old_by_path = {}
    removed_missing = 0
    for entry in (old_ws_idx or []):
        if not isinstance(entry, dict) or not entry.get("path"):
            continue
        rel = norm_rel(entry["path"])
        abs_p = os.path.join(repo_root, rel)
        if not os.path.isfile(abs_p):
            removed_missing += 1
            continue
        valid_old_by_path[rel.lower()] = dict(entry)

    new_entries = []
    seen_paths = set()
    added_from_disk = 0

    # 1. Сначала сохраняем все существующие валидные записи
    for rel_low, entry in valid_old_by_path.items():
        rel = norm_rel(entry["path"])
        entry["path"] = rel
        entry["file"] = os.path.basename(rel)
        if not entry.get("srcGroup"):
            entry["srcGroup"] = "estet" if (entry.get("source") == "estet" or "__estet_" in rel_low) else "images"
        new_entries.append(entry)
        seen_paths.add(rel_low)

    # 2. Сканируем всю папку img/WestStyle/ и добавляем все файлы, которых ещё нет в индексе
    if os.path.isdir(ws_root):
        for dp, _, fns in sorted(os.walk(ws_root)):
            for fn in sorted(fns):
                ext = os.path.splitext(fn)[1].lower()
                if ext not in IMG_EXTS:
                    continue
                abs_p = os.path.join(dp, fn)
                rel = norm_rel(os.path.relpath(abs_p, repo_root))
                rel_low = rel.lower()
                if rel_low in seen_paths:
                    continue

                parts = rel.split("/")
                # Ожидаем img/WestStyle/<ColFolder>/<ModFolder>/<file>
                if len(parts) < 5:
                    continue
                col_folder = parts[2]
                mod_folder = parts[3]
                if col_folder.startswith("_") or mod_folder.startswith("_"):
                    continue

                ck = compact_code(col_folder)
                mk = compact_code(mod_folder)
                col_name = col_by_comp.get(ck, col_folder.replace("_", " "))
                mod_code = mod_by_col_and_comp.get((ck, mk))
                if not mod_code and mk in mod_global:
                    col_name, mod_code = mod_global[mk]
                if not mod_code:
                    mod_code = mod_folder

                color, variant, edge, is_estet = parse_ws_filename_meta(fn, col_name, mod_code)
                rec = {
                    "path": rel,
                    "srcGroup": "estet" if is_estet else "images",
                    "collection": col_name,
                    "model": mod_code,
                    "folder": mod_folder,
                    "file": fn,
                    "color": color,
                    "variant": variant,
                    "edge": edge,
                }
                if is_estet:
                    rec["source"] = "estet"
                new_entries.append(rec)
                seen_paths.add(rel_low)
                added_from_disk += 1

    new_entries.sort(key=lambda x: x["path"].lower())
    if not dry_run:
        save_json_safe(os.path.join(repo_root, "photos_index.json"), new_entries)

    return len(new_entries), removed_missing, added_from_disk


def rebuild_doorline_index(repo_root, dl_data, old_dl_idx, dry_run=False):
    dl_root = os.path.join(repo_root, "img", "DoorLine")
    valid_old = {}
    removed_missing = 0

    for entry in (old_dl_idx or []):
        if not isinstance(entry, dict) or not entry.get("path"):
            continue
        rel = norm_rel(entry["path"])
        if not os.path.isfile(os.path.join(repo_root, rel)):
            removed_missing += 1
            continue
        valid_old[rel.lower()] = dict(entry)

    new_entries = []
    seen_paths = set()
    added_from_disk = 0

    for rel_low, entry in valid_old.items():
        rel = norm_rel(entry["path"])
        entry["path"] = rel
        entry["file"] = os.path.basename(rel)
        new_entries.append(entry)
        seen_paths.add(rel_low)

    if os.path.isdir(dl_root):
        for dp, _, fns in sorted(os.walk(dl_root)):
            for fn in sorted(fns):
                if os.path.splitext(fn)[1].lower() not in IMG_EXTS:
                    continue
                abs_p = os.path.join(dp, fn)
                rel = norm_rel(os.path.relpath(abs_p, repo_root))
                rel_low = rel.lower()
                if rel_low in seen_paths:
                    continue
                parts = rel.split("/")
                if len(parts) < 5:
                    continue
                ser_folder = parts[2]
                mod_folder = parts[3]
                stem = os.path.splitext(fn)[0]
                color = stem.replace("_", " ").strip()
                new_entries.append({
                    "path": rel,
                    "collection": ser_folder,
                    "model": mod_folder,
                    "folder": mod_folder,
                    "file": fn,
                    "color": color,
                })
                seen_paths.add(rel_low)
                added_from_disk += 1

    new_entries.sort(key=lambda x: x["path"].lower())
    if not dry_run and (old_dl_idx is not None or new_entries):
        save_json_safe(os.path.join(repo_root, "photos_index_doorline.json"), new_entries)

    return len(new_entries), removed_missing, added_from_disk


def rebuild_alu_hd_index(repo_root, old_alu_idx, dry_run=False):
    alu_hd_root = os.path.join(repo_root, "img", "WestStyleAlu", "HD")
    idx_obj = dict(old_alu_idx) if isinstance(old_alu_idx, dict) else {"updatedAt": "", "source": "local_scan", "systems": {}}
    systems = idx_obj.setdefault("systems", {})

    removed_missing = 0
    kept_existing = 0
    seen_paths = set()

    # 1. Чистим существующие записи в alu_hd_index.json от битых 404-путей
    for sys_k, sys_map in list(systems.items()):
        if not isinstance(sys_map, dict):
            continue
        for mod_k, mod_entry in list(sys_map.items()):
            if not isinstance(mod_entry, dict):
                continue
            clean_imgs = []
            for img_rec in (mod_entry.get("images") or []):
                if not isinstance(img_rec, dict) or not img_rec.get("path"):
                    continue
                rel = norm_rel(img_rec["path"])
                abs_p = os.path.join(repo_root, rel)
                if not os.path.isfile(abs_p):
                    removed_missing += 1
                    continue
                ic = dict(img_rec)
                ic["path"] = rel
                if not ic.get("width") or not ic.get("height"):
                    w, h = get_image_dims(abs_p)
                    if w and h:
                        ic["width"], ic["height"] = w, h
                clean_imgs.append(ic)
                seen_paths.add(rel.lower())
                kept_existing += 1
            mod_entry["images"] = clean_imgs

    # 2. Сканируем img/WestStyleAlu/HD/<sysKey>/<modelKey>/*.webp и добавляем все реальные файлы, которых нет в индексе
    added_from_disk = 0
    if os.path.isdir(alu_hd_root):
        for dp, _, fns in sorted(os.walk(alu_hd_root)):
            for fn in sorted(fns):
                if os.path.splitext(fn)[1].lower() not in IMG_EXTS:
                    continue
                abs_p = os.path.join(dp, fn)
                rel = norm_rel(os.path.relpath(abs_p, repo_root))
                rel_low = rel.lower()
                if rel_low in seen_paths:
                    continue
                parts = rel.split("/")
                # img/WestStyleAlu/HD/<sysKey>/<modelKey>/<file>
                if len(parts) < 6:
                    continue
                sys_k = parts[3]
                mod_k = parts[4]
                stem = os.path.splitext(fn)[0]
                segs = [s.replace("_", " ").strip() for s in stem.split("__") if s.strip()]
                prof = segs[2] if len(segs) >= 3 else ""
                glass = segs[3] if len(segs) >= 4 else ""
                opening = segs[4] if len(segs) >= 5 else ""
                w, h = get_image_dims(abs_p)

                sys_map = systems.setdefault(sys_k, {})
                mod_entry = sys_map.setdefault(mod_k, {
                    "title": f"{sys_k} {mod_k}",
                    "url": "",
                    "images": [],
                })
                mod_entry.setdefault("images", []).append({
                    "path": rel,
                    "width": w,
                    "height": h,
                    "opening": opening,
                    "profileColor": prof,
                    "glass": glass,
                    "film": "",
                    "handle": "",
                })
                seen_paths.add(rel_low)
                added_from_disk += 1

    # Синхронизируем interiolin -> interiolin_evo если есть
    if "interiolin" in systems and "interiolin_1" in systems["interiolin"]:
        systems.setdefault("interiolin_evo", {})["interiolin_1"] = systems["interiolin"]["interiolin_1"]

    idx_obj["updatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    total_alu = kept_existing + added_from_disk

    if not dry_run and (old_alu_idx is not None or total_alu > 0):
        save_json_safe(os.path.join(repo_root, "alu_hd_index.json"), idx_obj)

    return total_alu, removed_missing, added_from_disk


def detect_unneeded_items(repo_root, self_delete=False):
    """Находит все лишние .py, app_v*.js, .html, .json, .csv и кэш-папки в корне репозитория."""
    del_files = []
    del_dirs = []
    self_name = os.path.basename(__file__).lower()

    for name in sorted(os.listdir(repo_root)):
        low = name.lower()
        full = os.path.join(repo_root, name)

        if low in KEEP_ROOT_FILES:
            continue
        if not self_delete and low == self_name:
            continue

        if os.path.isdir(full):
            if low in KEEP_ROOT_DIRS:
                continue
            if low in {".estet_cache", "__pycache__", "images", "photos", "doorline_hd_images"} or low.endswith("_files"):
                del_dirs.append(name)
            continue

        ext = os.path.splitext(name)[1].lower()
        # Excel-прайсы не трогаем на случай если лежат локально, всё остальное временное удаляем
        if ext in {".xlsx", ".xlsm", ".xls"}:
            continue

        is_temp_py = (ext == ".py")
        is_old_js = bool(re.match(r"^app_v\d+.*\.js$", low))
        is_extra_html = (ext in {".html", ".htm"} and low != "index.html")
        is_estet_dump = low.startswith("estet_") and ext in {".json", ".csv", ".txt", ".log"}
        is_loose_img = (ext in IMG_EXTS)

        if is_temp_py or is_old_js or is_extra_html or is_estet_dump or is_loose_img:
            del_files.append(name)

    return del_files, del_dirs


def backup_before_changes(repo_root, del_files):
    bdir = os.path.join(tempfile.gettempdir(), f"weststyle_repo_cleanup_{time.strftime('%Y%m%d_%H%M%S')}")
    os.makedirs(bdir, exist_ok=True)
    for fn in list(KEEP_ROOT_FILES) + list(del_files):
        src = os.path.join(repo_root, fn)
        if os.path.isfile(src):
            try:
                shutil.copy2(src, os.path.join(bdir, fn))
            except Exception:
                pass
    return bdir


def verify_all_json_paths(repo_root):
    broken = []
    for jname in ("photos_index.json", "photos_index_doorline.json"):
        data = load_json_safe(os.path.join(repo_root, jname), [])
        for rec in data or []:
            p = norm_rel(rec.get("path", "")) if isinstance(rec, dict) else ""
            if p and not os.path.isfile(os.path.join(repo_root, p)):
                broken.append((jname, p))

    alu = load_json_safe(os.path.join(repo_root, "alu_hd_index.json"), {})
    for sk, smap in (alu.get("systems") or {}).items():
        for mk, ment in (smap or {}).items():
            for im in (ment.get("images") or []):
                p = norm_rel(im.get("path", "")) if isinstance(im, dict) else ""
                if p and not os.path.isfile(os.path.join(repo_root, p)):
                    broken.append(("alu_hd_index.json", p))
    return broken


def main():
    parser = argparse.ArgumentParser(description="Очистка лишних скриптов и пересбор индексов фото по папке img/")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--dry-run", action="store_true", help="Только показать план без удаления и записи")
    parser.add_argument("--self-delete", action="store_true", help="Удалить также сам rebuild_and_clean.py после завершения")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "data.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    print("=== ОБСЛУЖИВАНИЕ И ОЧИСТКА РЕПОЗИТОРИЯ WESTSTYLE-CALC ===")
    print(f"Папка: {repo_root}")
    print(f"Режим: {'DRY-RUN (только просмотр)' if args.dry_run else 'APPLY (очистка + пересбор индексов)'}\n")

    del_files, del_dirs = detect_unneeded_items(repo_root, self_delete=args.self_delete)
    print(f"1. Лишние файлы к удалению ({len(del_files)} шт.):")
    for fn in del_files:
        print(f"   - {fn}")
    if del_dirs:
        print(f"   Лишние папки к удалению ({len(del_dirs)} шт.): {', '.join(del_dirs)}")

    if not args.dry_run:
        bdir = backup_before_changes(repo_root, del_files)
        print(f"\n   [Бэкап] Все исходные JSON и скрипты сохранены в: {bdir}")

        for fn in del_files:
            fp = os.path.join(repo_root, fn)
            try:
                if os.path.isfile(fp):
                    os.remove(fp)
            except Exception as e:
                print(f"   [!] Не удалось удалить {fn}: {e}")

        for dn in del_dirs:
            dp = os.path.join(repo_root, dn)
            try:
                if os.path.isdir(dp):
                    shutil.rmtree(dp, ignore_errors=True)
            except Exception as e:
                print(f"   [!] Не удалось удалить папку {dn}: {e}")

    ws_data = load_json_safe(os.path.join(repo_root, "data.json"), {})
    dl_data = load_json_safe(os.path.join(repo_root, "data_doorline.json"), {})
    old_ws_idx = load_json_safe(os.path.join(repo_root, "photos_index.json"), [])
    old_dl_idx = load_json_safe(os.path.join(repo_root, "photos_index_doorline.json"), None)
    old_alu_idx = load_json_safe(os.path.join(repo_root, "alu_hd_index.json"), None)

    ws_tot, ws_rm, ws_add = rebuild_weststyle_index(repo_root, ws_data, old_ws_idx, dry_run=args.dry_run)
    dl_tot, dl_rm, dl_add = rebuild_doorline_index(repo_root, dl_data, old_dl_idx, dry_run=args.dry_run)
    alu_tot, alu_rm, alu_add = rebuild_alu_hd_index(repo_root, old_alu_idx, dry_run=args.dry_run)

    # Создаём пустой film_recipes.json если отсутствует, чтобы не было 404 в консоли
    fr_path = os.path.join(repo_root, "film_recipes.json")
    if not args.dry_run and not os.path.isfile(fr_path):
        save_json_safe(fr_path, {})

    print("\n2. Сводка по индексам фотографий (папка img/):")
    print(f"   • photos_index.json (WestStyle):          итого {ws_tot} (удалено битых: {ws_rm}, добавлено новых с диска: {ws_add})")
    print(f"   • photos_index_doorline.json (DoorLine):  итого {dl_tot} (удалено битых: {dl_rm}, добавлено новых с диска: {dl_add})")
    print(f"   • alu_hd_index.json (Алюминий):           итого {alu_tot} (удалено битых: {alu_rm}, добавлено новых с диска: {alu_add})")

    if not args.dry_run:
        broken = verify_all_json_paths(repo_root)
        print(f"\n3. Проверка целостности ссылок: битых путей = {len(broken)}")
        if broken:
            for jn, bp in broken[:10]:
                print(f"   [!] {jn}: {bp}")

        print("\n=== ГОТОВО ===")
        print("Теперь отправь ВСЕ изменения (включая папку img/ и обновлённые JSON) на GitHub:")
        print("  git add -A")
        print('  git commit -m "Clean repo and sync photo indexes with img/"')
        print("  git push")
    else:
        print("\n[DRY-RUN] Изменений не вносилось. Для запуска выполни: python rebuild_and_clean.py")


if __name__ == "__main__":
    main()
