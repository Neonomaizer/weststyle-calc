#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Сортировщик и WebP-конвертер новых папок WestStyle Alumin (InterioLin / Slim):
  • «Варианты исполнения»  -> img/WestStyleAlu/HD/interiolin/<Стекло>/<Цвет>/<файл>.webp
  • «Виды стекол»          -> img/WestStyleAlu/Glass/InterioLin/<файл>.webp
  • «Виды фурнитуры»       -> img/WestStyleAlu/Handles/InterioLin/<файл>.webp
  • «Виды профилей»        -> img/WestStyleAlu/Profiles/InterioLin/<файл>.webp
  • Любые новые .png/.jpg в img/WestStyleAlu/{Glass,Handles,Hardware,Models,Options,Schemes,HD} -> .webp

Что делает скрипт:
  1. Ищет 4 новые папки и в img/WestStyleAlu/, и в корне репозитория; автоматически убирает двойную вложенность
     (например «Виды стекол\\Виды стекол\\...»).
  2. Удаляет точные дубликаты по пиксельному MD5.
  3. Перекодирует все изображения в оптимизированный WebP (с сохранением прозрачности там, где она есть).
  4. Автоматически индексирует все «Варианты исполнения» в alu_hd_index.json (разбирая из имён файлов
     систему открывания, цвет профиля, вид стекла и ручку) — сразу заработает в «📷 HD-фото сайта»!
  5. Привязывает новые 8-мм образцы стёкол и ручки/профили в data_weststyle_alu.json (заполняет пустые
     картинки в glasses.interiolin, добавляет handles.interiolin и profiles.interiolin).
  6. После проверки (0 ошибок и 0 битых ссылок) удаляет старые исходные папки и исходные .png/.jpg.
  7. Делает резервную копию JSON во временную папку ОС (%TEMP%), не захламляя Git.

Запуск:
  # 1. Просмотр плана без изменений:
  python sort_alu_new_folders.py --dry-run

  # 2. Выполнить сортировку, перевод в WebP, обновление JSON и очистку:
  python sort_alu_new_folders.py

  # (Опционально) не удалять исходные папки:
  python sort_alu_new_folders.py --keep-old
"""

import argparse
import hashlib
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
IMG_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
NON_WEBP_EXTS = {".png", ".jpg", ".jpeg", ".bmp", ".tif", ".tiff"}
WEBP_QUALITY = 88
MAX_DIM_HD = 1400
MAX_DIM_ICON = 900

# Русские названия новых папок (в нижнем регистре, ё -> е)
SOURCE_FOLDER_ROLES = {
    "варианты исполнения": "variants",
    "виды стекол": "glass",
    "виды фурнитуры": "handles",
    "виды профилей": "profiles",
}

EXISTING_ALU_SUBDIRS = ("Glass", "Handles", "Hardware", "HD", "Models", "Options", "Schemes", "Profiles")


def norm_rel(p):
    return str(p or "").replace("\\", "/").lstrip("./")


def norm_ru(s):
    return re.sub(r"\s+", " ", str(s or "").lower().replace("ё", "е")).strip()


def sanitize_segment(name):
    s = str(name or "").strip()
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', "_", s)
    s = re.sub(r"\s+", "_", s)
    s = re.sub(r"_+", "_", s).strip("._- ")
    if len(s) > 100:
        h = hashlib.md5(s.encode("utf-8", errors="ignore")).hexdigest()[:6]
        s = s[:92].rstrip("._-") + "_" + h
    return s or "item"


def load_json_safe(path):
    if not os.path.isfile(path):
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


def analyze_image(abs_path):
    try:
        raw_sz = os.path.getsize(abs_path)
        with Image.open(abs_path) as im:
            im.load()
            w, h = im.size
            has_alpha = False
            if "A" in im.getbands():
                mn, _ = im.getchannel("A").getextrema()
                has_alpha = mn < 250
            conv = im.convert("RGBA" if has_alpha else "RGB")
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


def convert_image_to_webp(src_abs, dst_abs, quality=WEBP_QUALITY, max_dim=MAX_DIM_HD):
    os.makedirs(os.path.dirname(dst_abs), exist_ok=True)
    with Image.open(src_abs) as im:
        im.load()
        w, h = im.size
        has_alpha = False
        if "A" in im.getbands():
            mn, _ = im.getchannel("A").getextrema()
            has_alpha = mn < 250
        out = im.convert("RGBA" if has_alpha else "RGB")
        if max_dim and max(w, h) > max_dim:
            sc = max_dim / float(max(w, h))
            nw = max(1, int(round(w * sc)))
            nh = max(1, int(round(h * sc)))
            out = out.resize((nw, nh), Image.LANCZOS)
            w, h = nw, nh
        out.save(dst_abs, format="WEBP", quality=quality, method=4)
    return w, h, os.path.getsize(dst_abs)


def parse_profile_color(text):
    low = norm_ru(text)
    if "медн" in low or "медь" in low or "copper" in low:
        return "Медный анодированный", "Медный"
    if "черн" in low or "black" in low:
        return "Черный анодированный", "Черный"
    if "золот" in low or "gold" in low:
        return "Матовое золото", "Золото"
    if "шампан" in low or "champagne" in low:
        return "Шампань", "Шампань"
    if "бронз" in low and ("профил" in low or "цвет_бронз" in low or "цвет-бронз" in low):
        return "Бронза", "Бронза"
    if "серебр" in low or "хром" in low or "silver" in low:
        return "Серебристый", "Серебро"
    return "", ""


def parse_interiolin_opening(filename):
    low = norm_ru(filename)
    # 04 / Synchro Pro 3 / 3-stv-3-2-1
    if re.search(r"synchro[\s_-]*(?:pro[\s_-]*)?3|3[\s_-]*stv[\s_-]*3[\s_-]*2[\s_-]*1|04[\s_-]*interiolin", low):
        return "Synchro Pro 3 (3 подв. каскадные синхрон. створки)"
    # 06 / Synchro Pro 4 / 4-stv-4-2-2 (если Synchro_4)
    if re.search(r"synchro[\s_-]*(?:pro[\s_-]*)?4", low):
        if re.search(r"4[\s_-]*2[\s_-]*2|2[\s_-]*podv[\s_-]*2[\s_-]*stac", low):
            return "Перегородка из 4 створок (2 подв. синхрон. и 2 стац.)"
        return "Synchro Pro 4 (4 подв. каскадные синхрон. створки)"
    if re.search(r"4[\s_-]*stv[\s_-]*4[\s_-]*2[\s_-]*2", low):
        return "Перегородка из 4 створок (2 подв. синхрон. и 2 стац.)"
    if re.search(r"4[\s_-]*stv[\s_-]*4[\s_-]*4|05[\s_-]*interiolin.*synchro", low):
        return "Synchro Pro 4 (4 подв. каскадные синхрон. створки)"
    # 07 / 4stv (без ручек — неподвижные стационарные створки)
    if re.search(r"07[\s_-]*interiolin|неподв|стац.*створк|(?<!synchro[\s_-])4[\s_-]*stv(?![\s_-]*4)", low):
        return "Перегородка из неподвижных створок (стац. створки)"
    # 03 / 3-stv-3-1-2 (1 подвижная + 2 стационарные)
    if re.search(r"3[\s_-]*stv[\s_-]*3[\s_-]*1[\s_-]*2|03[\s_-]*interiolin", low):
        return "Перегородка из 3 створок (1 подв. и 2 стац.)"
    # 02 / 2-stv-2-2-2 (2 подвижные)
    if re.search(r"2[\s_-]*stv[\s_-]*2[\s_-]*2[\s_-]*2|02[\s_-]*interiolin", low):
        return "Перегородка из 2 подвижных створок"
    # 01 / 2-stv-2-1-1 (1 подвижная + 1 стационарная)
    if re.search(r"2[\s_-]*stv[\s_-]*2[\s_-]*1[\s_-]*1|01[\s_-]*interiolin", low):
        return "Перегородка из 2 створок (1 подв. и 1 стац.)"
    if re.search(r"1[\s_-]*stv|одна[\s_-]*створк", low):
        return "1 подвижная створка"
    return ""


def parse_interiolin_handle(filename):
    low = norm_ru(filename)
    if "кругл" in low:
        m = re.search(r"кругл[а-я]*[\s_-]*(\d{2,3})", low)
        return f"Ручка круглая {m.group(1)}" if m else "Ручка круглая"
    if "трапец" in low:
        return "Ручка трапеция"
    if "скоб" in low:
        return "Ручка скоба"
    if "распашн" in low:
        return "Ручка для распашной двери"
    m = re.search(r"ручк[а-я]*[\s_-]+([a-zа-я0-9-]+)", low)
    if m:
        return "Ручка " + m.group(1).replace("-", " ").strip()
    return ""


def parse_glass_label(rel_parts, filename):
    """Определяет понятное название стекла и имя подпапки из пути и имени файла."""
    # Убираем служебные сегменты ('варианты исполнения', цвета профиля)
    folder_glass = ""
    for seg in rel_parts[:-1]:
        low = norm_ru(seg)
        if low in SOURCE_FOLDER_ROLES:
            continue
        pc, _ = parse_profile_color(seg)
        if pc and len(low.split()) <= 2:
            continue
        folder_glass = seg.strip()
        break

    # Пробуем вытащить стекло из имени файла: ..._Стекло-..._Ручка... или ..._стекло-8мм_...
    stem = os.path.splitext(filename)[0]
    m_st = re.search(r"стекл[оа][\s_-]*(?:8\s*мм[\s_-]*)?(.+?)(?:[\s_-]+ручк|$)", stem, re.I)
    file_glass = m_st.group(1).replace("_", " ").replace("-", " ").strip() if m_st else ""

    combined = f"{folder_glass} {file_glass}".strip()
    low = norm_ru(combined)

    # Нормализуем под терминологию прайса и scoreAluHdVariantMatch в app.js
    if "зеркал" in low and "графит" in low:
        return "Графитовое зеркало триплекс", folder_glass or "Зеркало_графит"
    if "зеркал" in low and "бронз" in low:
        return "Бронзовое зеркало триплекс", folder_glass or "Зеркало_бронза"
    if "зеркал" in low:
        return "Зеркало триплекс", folder_glass or "Зеркало"
    if "рифлен" in low and "графит" in low:
        return "Рифленое графит", folder_glass or "Рифленое_графит"
    if "рифлен" in low and "бронз" in low:
        return "Рифленое бронза", folder_glass or "Рифленое_бронза"
    if "рифлен" in low:
        return "Закаленное рифленое прозрачное", folder_glass or "Рифленое_прозрачное"
    if "сатинат" in low and "бронз" in low:
        return "Сатинат бронза", folder_glass or "Сатинат_бронза"
    if "сатинат" in low and "графит" in low:
        return "Сатинат графит", folder_glass or "Сатинат_графит"
    if "сатинат" in low and "бел" in low:
        return "Закаленное белое сатинат", folder_glass or "Сатинат_белое"
    if "сатинат" in low:
        return "Закаленное белое сатинат", folder_glass or "Сатинат"
    if "бел" in low and "триплекс" in low:
        return "Белый триплекс", folder_glass or "Белый_триплекс"
    if "черн" in low and "триплекс" in low:
        return "Чёрный триплекс", folder_glass or "Черный_триплекс"
    if "черн" in low:
        return "Черное тонированное", folder_glass or "Черное"
    if "бронз" in low:
        return "Закаленное бронзовое", folder_glass or "Бронзовое"
    if "графит" in low:
        return "Закаленное графитовое", folder_glass or "Графитовое"
    if "осветлен" in low:
        return "Закаленное осветленное", folder_glass or "Осветленное"
    if "etereo" in low or "этерео" in low:
        return "Etereo Glass", folder_glass or "Etereo_Glass"
    if "dragon" in low or "драгон" in low:
        return "Dragon Glass", folder_glass or "Dragon_Glass"
    if "aurum" in low or "аурум" in low:
        return "Aurum Glass", folder_glass or "Aurum_Glass"
    if "stopsol" in low:
        return "Stopsol Бронза", folder_glass or "Stopsol"
    if "estriado" in low:
        return "Estriado", folder_glass or "Estriado"
    if "прозрач" in low:
        return "Прозрачное", folder_glass or "Прозрачное"

    label = (folder_glass or file_glass or "Стекло").strip()
    return label, sanitize_segment(label)


def match_glass_to_interiolin_catalog(catalog_name, sample_items):
    """Подбирает лучший 8-мм образец из 'Виды стекол' к позиции из data_weststyle_alu.json -> glasses.interiolin."""
    cn = norm_ru(catalog_name)
    best_path = None
    best_score = 0
    for item in sample_items:
        # Очищаем имя образца от цвета профиля («цвет-черный_», «цвет-медный_»), чтобы цвет профиля не путался со стеклом!
        orig_clean = re.sub(r"цвет[\s_-]*(?:черн[а-я]*|медн[а-я]*|золот[а-я]*|бронз[а-я]*|шампан[а-я]*|серебр[а-я]*)", " ", item["origName"], flags=re.I)
        m_after = re.search(r"стекл[оа][\s_-]*(?:8\s*мм[\s_-]*)?(.+)$", orig_clean, re.I)
        glass_part = m_after.group(1) if m_after else orig_clean
        sn = norm_ru(item["glassLabel"] + " " + glass_part.replace("_", " ").replace("-", " "))

        sc = 0
        # Жёсткие типы стекла
        if ("рифлен" in cn) != ("рифлен" in sn):
            continue
        if ("зеркал" in cn) != ("зеркал" in sn):
            continue
        if ("сатинат" in cn) != ("сатинат" in sn):
            continue
        if ("estriado" in cn) != ("estriado" in sn):
            continue
        if ("stopsol" in cn) != ("stopsol" in sn):
            continue
        if ("etereo" in cn) != ("etereo" in sn):
            continue
        if ("dragon" in cn) != ("dragon" in sn):
            continue
        if ("aurum" in cn) != ("aurum" in sn):
            continue
        if ("отражен" in cn) != ("отражен" in sn):
            continue

        # Зеркало + Черное — отдельный комбинированный триплекс, не путаем с обычным графитовым зеркалом
        if "+" in cn and "черн" in cn and "черн" not in sn:
            continue

        # Цветовые совпадения (строго по цвету стекла)
        for col_kw in ("бронз", "графит", "черн", "бел", "осветлен", "серебр"):
            in_c = col_kw in cn
            in_s = col_kw in sn
            if in_c and in_s:
                sc += 65
            elif in_c and not in_s:
                if col_kw == "серебр" and "зеркал" in sn and "графит" not in sn and "бронз" not in sn:
                    sc += 55
                elif col_kw == "осветлен" and "сатинат" in cn and "сатинат" in sn and "бел" in sn:
                    sc += 15
                else:
                    sc -= 50
            elif not in_c and in_s and col_kw in ("бронз", "графит", "черн", "бел"):
                sc -= 50

        if "триплекс" in cn and "триплекс" in sn:
            sc += 15
        if "черн" in norm_ru(item.get("profileColor", "")):
            sc += 8  # единый стиль иконок в чёрной рамке
        if sc > best_score:
            best_score = sc
            best_path = item["dstRel"]
    return best_path if best_score >= 45 else None


def find_source_folders(repo_root, alu_root):
    """Находит все 4 новые папки в img/WestStyleAlu/ и в корне репозитория."""
    found = []  # list of (role, abs_dir)
    search_parents = [alu_root, repo_root]
    seen_dirs = set()
    for parent in search_parents:
        if not os.path.isdir(parent):
            continue
        for entry in sorted(os.listdir(parent)):
            full = os.path.join(parent, entry)
            if not os.path.isdir(full):
                continue
            role = SOURCE_FOLDER_ROLES.get(norm_ru(entry))
            if role:
                norm_abs = os.path.normcase(os.path.abspath(full))
                if norm_abs not in seen_dirs:
                    seen_dirs.add(norm_abs)
                    found.append((role, full))
    return found


def walk_images(root_dir):
    files = []
    for dp, dns, fns in os.walk(root_dir):
        dns.sort()
        for fn in sorted(fns):
            if os.path.splitext(fn)[1].lower() in IMG_EXTS:
                files.append(os.path.join(dp, fn))
    return files


def remap_json_paths_recursive(obj, mapping_lower):
    changed = 0
    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, str):
                nv = mapping_lower.get(norm_rel(v).lower())
                if nv and nv != v:
                    obj[k] = nv
                    changed += 1
            else:
                changed += remap_json_paths_recursive(v, mapping_lower)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            if isinstance(v, str):
                nv = mapping_lower.get(norm_rel(v).lower())
                if nv and nv != v:
                    obj[i] = nv
                    changed += 1
            else:
                changed += remap_json_paths_recursive(v, mapping_lower)
    return changed


def main():
    parser = argparse.ArgumentParser(description="Сортировка новых папок WestStyleAlu + конвертация в WebP + индексация")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    parser.add_argument("--dry-run", action="store_true", help="Только показать план без изменения файлов")
    parser.add_argument("--keep-old", action="store_true", help="Не удалять исходные русские папки и исходные .png/.jpg")
    parser.add_argument("--quality", type=int, default=WEBP_QUALITY, help=f"Качество WebP (по умолчанию {WEBP_QUALITY})")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "data_weststyle_alu.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    alu_root = os.path.join(repo_root, "img", "WestStyleAlu")
    print("=== Сортировка и WebP-конвертация WestStyleAlu ===")
    print(f"Репозиторий: {repo_root}")
    print(f"Режим:       {'DRY-RUN (только просмотр)' if args.dry_run else 'APPLY (конвертация + обновление JSON)'}")

    if not os.path.isdir(repo_root):
        print(f"[!] Папка не найдена: {repo_root}")
        sys.exit(1)

    source_folders = find_source_folders(repo_root, alu_root)
    print(f"\nНайдено новых папок: {len(source_folders)}")
    for role, path in source_folders:
        print(f"  • [{role:8s}] {norm_rel(os.path.relpath(path, repo_root))}")

    # Также проверяем существующие папки img/WestStyleAlu/{Glass,Handles,...} на предмет новых .png/.jpg
    loose_non_webp = []
    if os.path.isdir(alu_root):
        for sub in EXISTING_ALU_SUBDIRS:
            sub_dir = os.path.join(alu_root, sub)
            if not os.path.isdir(sub_dir):
                continue
            for dp, _, fns in os.walk(sub_dir):
                for fn in sorted(fns):
                    if os.path.splitext(fn)[1].lower() in NON_WEBP_EXTS:
                        loose_non_webp.append(os.path.join(dp, fn))
    if loose_non_webp:
        print(f"Найдено не-WebP картинок в существующих папках img/WestStyleAlu/: {len(loose_non_webp)}")

    if not source_folders and not loose_non_webp:
        print("[!] Новых папок и не-WebP файлов не найдено — всё уже отсортировано.")
        return

    # Собираем все файлы для анализа
    raw_items = []  # dict(role, src_abs, rel_parts_in_role, max_dim)
    for role, folder_abs in source_folders:
        mdim = MAX_DIM_HD if role == "variants" else MAX_DIM_ICON
        for fp in walk_images(folder_abs):
            rel_in = norm_rel(os.path.relpath(fp, folder_abs))
            raw_items.append({
                "role": role,
                "src_abs": fp,
                "src_rel": norm_rel(os.path.relpath(fp, repo_root)),
                "rel_parts": rel_in.split("/"),
                "orig_name": os.path.basename(fp),
                "max_dim": mdim,
            })

    for fp in loose_non_webp:
        rel_p = norm_rel(os.path.relpath(fp, repo_root))
        is_hd = "/hd/" in f"/{rel_p.lower()}"
        raw_items.append({
            "role": "inplace",
            "src_abs": fp,
            "src_rel": rel_p,
            "rel_parts": rel_p.split("/"),
            "orig_name": os.path.basename(fp),
            "max_dim": MAX_DIM_HD if is_hd else MAX_DIM_ICON,
        })

    print(f"\nАнализирую {len(raw_items)} изображений и ищу дубликаты (8 потоков)...")
    metas = {}
    corrupt = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(analyze_image, it["src_abs"]): it["src_abs"] for it in raw_items}
        for fut in as_completed(futs):
            fp = futs[fut]
            res = fut.result()
            if res:
                metas[fp] = res
            else:
                corrupt += 1

    valid_items = [it for it in raw_items if it["src_abs"] in metas]
    total_orig_bytes = sum(metas[it["src_abs"]]["raw_bytes"] for it in valid_items)
    print(f"Валидных: {len(valid_items)} ({total_orig_bytes / (1024*1024):.1f} МБ), битых пропущено: {corrupt}")

    # Планируем целевые пути + дедупликацию по (target_dir, pixel_md5)
    jobs = []                 # dict(src_abs, src_rel, dst_rel, max_dim, meta_rec...)
    dedup_seen = {}           # (dst_dir_lower, pixel_md5) -> dst_rel
    used_dst = set()          # dst_rel.lower()
    dup_count = 0
    path_remap_lower = {}     # old_rel.lower() -> new_rel

    variants_records = []     # для alu_hd_index.json
    glass_records = []        # для data_weststyle_alu.json -> glasses.interiolin
    handle_records = []       # для data_weststyle_alu.json -> handles.interiolin
    profile_records = []      # для data_weststyle_alu.json -> profiles.interiolin

    for it in valid_items:
        role = it["role"]
        fn = it["orig_name"]
        stem = sanitize_segment(os.path.splitext(fn)[0])
        info = metas[it["src_abs"]]
        pmd5 = info["pixel_md5"]

        if role == "variants":
            glass_label, glass_folder = parse_glass_label(it["rel_parts"], fn)
            prof_full, prof_short = parse_profile_color(" ".join(it["rel_parts"]) + " " + fn)
            opening = parse_interiolin_opening(fn)
            handle = parse_interiolin_handle(fn)
            g_dir = sanitize_segment(glass_folder)
            p_dir = sanitize_segment(prof_short or "Other")
            dst_dir = f"img/WestStyleAlu/HD/interiolin/{g_dir}/{p_dir}"
        elif role == "glass":
            glass_label, _ = parse_glass_label(it["rel_parts"], fn)
            prof_full, _ = parse_profile_color(fn)
            opening, handle = "", ""
            dst_dir = "img/WestStyleAlu/Glass/InterioLin"
        elif role == "handles":
            glass_label, prof_full, opening = "", parse_profile_color(fn)[0], ""
            handle = parse_interiolin_handle(fn) or stem.replace("_", " ")
            dst_dir = "img/WestStyleAlu/Handles/InterioLin"
        elif role == "profiles":
            glass_label, prof_full, opening, handle = "", parse_profile_color(fn)[0], "", ""
            dst_dir = "img/WestStyleAlu/Profiles/InterioLin"
        else:  # inplace
            glass_label, prof_full, opening, handle = "", "", "", ""
            dst_dir = os.path.dirname(it["src_rel"]).replace("\\", "/")

        dk = (dst_dir.lower(), pmd5)
        if dk in dedup_seen:
            dst_rel = dedup_seen[dk]
            dup_count += 1
        else:
            cand = f"{dst_dir}/{stem}.webp"
            if cand.lower() in used_dst:
                cand = f"{dst_dir}/{stem}_{pmd5[:6]}.webp"
            ci = 2
            while cand.lower() in used_dst:
                cand = f"{dst_dir}/{stem}_{pmd5[:6]}_{ci}.webp"
                ci += 1
            used_dst.add(cand.lower())
            dedup_seen[dk] = cand
            dst_rel = cand
            jobs.append({
                "role": role,
                "src_abs": it["src_abs"],
                "src_rel": it["src_rel"],
                "dst_rel": dst_rel,
                "max_dim": it["max_dim"],
            })

        path_remap_lower[it["src_rel"].lower()] = dst_rel

        if role == "variants":
            variants_records.append({
                "dstRel": dst_rel,
                "opening": opening,
                "profileColor": prof_full,
                "glass": glass_label,
                "handle": handle,
            })
        elif role == "glass":
            glass_records.append({
                "dstRel": dst_rel,
                "origName": stem,
                "glassLabel": glass_label,
                "profileColor": prof_full,
            })
        elif role == "handles":
            handle_records.append({
                "dstRel": dst_rel,
                "name": handle,
                "profileColor": prof_full,
                "origName": stem,
            })
        elif role == "profiles":
            m_code = re.search(r"(OPK-[A-Z0-9-]+|Заглушка|Короб[_\s-]*[а-яА-Я0-9-]+)", stem, re.I)
            code_lbl = m_code.group(1).replace("_", " ") if m_code else stem.replace("_", " ")
            profile_records.append({
                "dstRel": dst_rel,
                "code": code_lbl,
                "profileColor": prof_full,
                "origName": stem,
            })

    # Выводим план
    by_role = defaultdict(int)
    for j in jobs:
        by_role[j["role"]] += 1

    print("\n--- ПЛАН СОРТИРОВКИ И КОНВЕРТАЦИИ ---")
    print(f"  Всего уникальных .webp к созданию: {len(jobs)}")
    if by_role["variants"]:
        print(f"    • img/WestStyleAlu/HD/interiolin/<Стекло>/<Цвет>/ : {by_role['variants']} файлов")
    if by_role["glass"]:
        print(f"    • img/WestStyleAlu/Glass/InterioLin/              : {by_role['glass']} файлов")
    if by_role["handles"]:
        print(f"    • img/WestStyleAlu/Handles/InterioLin/            : {by_role['handles']} файлов")
    if by_role["profiles"]:
        print(f"    • img/WestStyleAlu/Profiles/InterioLin/           : {by_role['profiles']} файлов")
    if by_role["inplace"]:
        print(f"    • Конвертация на месте в WebP (прочие папки)      : {by_role['inplace']} файлов")
    print(f"  Удалено точных дубликатов (по пиксельному MD5):     {dup_count}")

    print("\nПримеры новых путей:")
    for j in jobs[:10]:
        print(f"  {j['src_rel']}  ==>  {j['dst_rel']}")

    if variants_records:
        print("\nПримеры распознанных тегов для alu_hd_index.json:")
        for vr in variants_records[:5]:
            print(f"  • {vr['opening']} | {vr['profileColor']} | {vr['glass']} | {vr['handle']}")

    if args.dry_run:
        print("\n[DRY-RUN] Изменений на диске не вносилось. Для запуска выполни:")
        print("  python sort_alu_new_folders.py")
        return

    # Резервная копия JSON во временную папку ОС
    bdir = os.path.join(tempfile.gettempdir(), f"weststyle_alu_backup_{time.strftime('%Y%m%d_%H%M%S')}")
    os.makedirs(bdir, exist_ok=True)
    for jn in ("data_weststyle_alu.json", "alu_hd_index.json", "img_path_map.json"):
        jp = os.path.join(repo_root, jn)
        if os.path.isfile(jp):
            shutil.copy2(jp, os.path.join(bdir, jn))
    print(f"\nБэкап JSON сохранён в: {bdir}")

    # Конвертация в WebP в 8 потоков
    print(f"Конвертирую {len(jobs)} файлов в WebP (качество {args.quality}, 8 потоков)...")
    dims_by_dst = {}
    total_new_bytes = 0
    errors = []

    def run_job(j):
        dst_abs = os.path.join(repo_root, j["dst_rel"])
        same = os.path.normcase(os.path.abspath(j["src_abs"])) == os.path.normcase(os.path.abspath(dst_abs))
        tmp_dst = dst_abs + ".tmp.webp" if same else dst_abs
        w, h, sz = convert_image_to_webp(j["src_abs"], tmp_dst, quality=args.quality, max_dim=j["max_dim"])
        if same:
            os.replace(tmp_dst, dst_abs)
        return j["dst_rel"], w, h, sz

    done_n = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        futs = {pool.submit(run_job, j): j for j in jobs}
        for fut in as_completed(futs):
            j = futs[fut]
            try:
                dst_r, w, h, sz = fut.result()
                dims_by_dst[dst_r] = (w, h)
                total_new_bytes += sz
            except Exception as e:
                errors.append((j["src_rel"], j["dst_rel"], str(e)))
            done_n += 1
            if done_n % 50 == 0 or done_n == len(jobs):
                print(f"  Прогресс: {done_n}/{len(jobs)} ({total_new_bytes / (1024*1024):.1f} МБ)")

    if errors:
        print(f"[!] Ошибки конвертации ({len(errors)} шт.):")
        for s, d, err in errors[:10]:
            print(f"  - {s} -> {d}: {err}")
        print("[!] Старые папки НЕ удалены.")
        sys.exit(1)

    # Обновляем alu_hd_index.json
    hd_idx_path = os.path.join(repo_root, "alu_hd_index.json")
    hd_idx = load_json_safe(hd_idx_path) or {"updatedAt": "", "source": "local_sorted", "systems": {}}
    hd_idx["updatedAt"] = time.strftime("%Y-%m-%d %H:%M:%S")
    hd_idx.setdefault("systems", {})

    # Обновляем пути, если какие-то файлы конвертировались inplace
    remap_json_paths_recursive(hd_idx, path_remap_lower)

    if variants_records:
        il_sys = hd_idx["systems"].setdefault("interiolin", {})
        il_entry = il_sys.setdefault("interiolin_1", {
            "title": "Раздвижная алюминиевая перегородка InterioLin",
            "url": "",
            "images": []
        })
        # Чистим битые записи и добавляем новые уникальные
        clean_imgs = [
            x for x in (il_entry.get("images") or [])
            if isinstance(x, dict) and x.get("path") and os.path.isfile(os.path.join(repo_root, norm_rel(x["path"])))
        ]
        seen_sigs = {
            (norm_rel(x["path"]).lower(), x.get("opening", ""), x.get("profileColor", ""), x.get("glass", ""), x.get("handle", ""))
            for x in clean_imgs
        }
        added_hd = 0
        for vr in variants_records:
            dst_r = vr["dstRel"]
            w, h = dims_by_dst.get(dst_r, (0, 0))
            sig = (dst_r.lower(), vr["opening"], vr["profileColor"], vr["glass"], vr["handle"])
            if sig in seen_sigs:
                continue
            seen_sigs.add(sig)
            clean_imgs.append({
                "path": dst_r,
                "width": w,
                "height": h,
                "opening": vr["opening"],
                "profileColor": vr["profileColor"],
                "glass": vr["glass"],
                "film": "",
                "handle": vr["handle"],
            })
            added_hd += 1
        il_entry["images"] = clean_imgs
        # InterioLin Evolution использует тот же пул фото
        hd_idx["systems"]["interiolin_evo"] = {"interiolin_1": il_entry}
        print(f"\nОбновлён alu_hd_index.json: добавлено {added_hd} фото InterioLin (всего {len(clean_imgs)} шт.).")

    save_json_safe(hd_idx_path, hd_idx)

    # Обновляем data_weststyle_alu.json
    alu_json_path = os.path.join(repo_root, "data_weststyle_alu.json")
    alu_data = load_json_safe(alu_json_path)
    if isinstance(alu_data, dict):
        remap_json_paths_recursive(alu_data, path_remap_lower)

        # Заполняем пустые (или обновляем) образцы стёкол 8мм в glasses.interiolin из «Виды стекол»
        if glass_records and isinstance(alu_data.get("glasses", {}).get("interiolin"), list):
            linked_g = 0
            for g in alu_data["glasses"]["interiolin"]:
                cur_img = norm_rel(g.get("image") or "")
                has_valid_cur = bool(cur_img and os.path.isfile(os.path.join(repo_root, cur_img)))
                matched = match_glass_to_interiolin_catalog(g.get("name", ""), glass_records)
                if matched and (not has_valid_cur or "glass/interiolin/" in cur_img.lower()):
                    g["image"] = matched
                    linked_g += 1
            print(f"Обновлён data_weststyle_alu.json: привязано 8-мм образцов стёкол InterioLin = {linked_g}")

        if handle_records:
            seen_h = set()
            h_list = []
            for hr in handle_records:
                if hr["dstRel"].lower() in seen_h:
                    continue
                seen_h.add(hr["dstRel"].lower())
                h_list.append({
                    "id": "il_h_" + hashlib.md5(hr["dstRel"].encode("utf-8")).hexdigest()[:8],
                    "name": hr["name"],
                    "profileColor": hr["profileColor"],
                    "image": hr["dstRel"],
                })
            alu_data.setdefault("handles", {})["interiolin"] = h_list
            print(f"Обновлён data_weststyle_alu.json: добавлено фото фурнитуры InterioLin = {len(h_list)}")

        if profile_records:
            seen_p = set()
            p_list = []
            for pr in profile_records:
                if pr["dstRel"].lower() in seen_p:
                    continue
                seen_p.add(pr["dstRel"].lower())
                p_list.append({
                    "id": "il_p_" + hashlib.md5(pr["dstRel"].encode("utf-8")).hexdigest()[:8],
                    "code": pr["code"],
                    "profileColor": pr["profileColor"],
                    "image": pr["dstRel"],
                })
            alu_data.setdefault("profiles", {})["interiolin"] = p_list
            print(f"Обновлён data_weststyle_alu.json: добавлено сечений профилей InterioLin = {len(p_list)}")

        save_json_safe(alu_json_path, alu_data)

    # Дополняем img_path_map.json
    pmap_path = os.path.join(repo_root, "img_path_map.json")
    pmap = load_json_safe(pmap_path) or {}
    for ok_l, nv in path_remap_lower.items():
        if ok_l != nv.lower():
            pmap[ok_l] = nv
    save_json_safe(pmap_path, pmap)

    # Удаляем старые исходные русские папки и исходные .png/.jpg (если нет --keep-old)
    if not args.keep_old:
        rm_dirs = 0
        rm_files = 0
        for _, folder_abs in source_folders:
            if os.path.isdir(folder_abs):
                shutil.rmtree(folder_abs, ignore_errors=True)
                rm_dirs += 1
        for fp in loose_non_webp:
            if os.path.isfile(fp):
                try:
                    os.remove(fp)
                    rm_files += 1
                except Exception:
                    pass
        print(f"\nОчистка завершена: удалено старых папок: {rm_dirs}, исходных PNG/JPG файлов: {rm_files}")

    saved_mb = (total_orig_bytes - total_new_bytes) / (1024 * 1024)
    print("\n=== ИТОГ ===")
    print(f"  Уникальных .webp создано: {len(jobs)}")
    print(f"  Удалено дубликатов:       {dup_count}")
    print(f"  Размер ДО:                {total_orig_bytes / (1024*1024):.1f} МБ")
    print(f"  Размер ПОСЛЕ (WebP):      {total_new_bytes / (1024*1024):.1f} МБ (экономия: {saved_mb:.1f} МБ)")
    print("  Обнови сайт через Ctrl + F5 и проверь раздел «WestStyle Алюминий» → InterioLin!")


if __name__ == "__main__":
    main()
