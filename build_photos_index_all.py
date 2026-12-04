#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_photos_index_all.py — Собирает единый photos_index.json из ОБЕИХ папок с удалением дубликатов:
  1) images/   (HD-фото с сайта WestStyle, включая RAL/NCS выкрасы — высший приоритет)
  2) photos/   (сгенерированные/собранные фото плёнок — добавляются только если нет такого же фото в images/)

Запуск (из корня репозитория):
  python build_photos_index_all.py
"""

import json
import os
import re

EXTS = (".jpg", ".jpeg", ".png", ".webp")
SKIP_IMAGES_SUBDIRS = {"doorline", "doorline_hd_images", "harmony"}


def norm_key(s: str) -> str:
    s = str(s or "").lower().replace("ё", "е")
    s = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", s)
    return re.sub(r"[^a-zа-я0-9]", "", s)


def parse_photos_dir():
    """Сканирует photos/<Collection>/<Model>/<Model>__<Color>__..."""
    entries = []
    root_dir = "photos"
    if not os.path.isdir(root_dir):
        return entries

    for cur_root, _, files in os.walk(root_dir):
        for fn in sorted(files):
            if not fn.lower().endswith(EXTS):
                continue
            rel = os.path.join(cur_root, fn).replace("\\", "/")
            parts = rel.split("/")
            collection = parts[1] if len(parts) >= 3 else ""
            folder = parts[-2] if len(parts) >= 2 else ""
            base = os.path.splitext(fn)[0]

            model = folder
            color = base
            if "__" in base:
                bparts = base.split("__")
                model = bparts[0].replace("_", " ").strip() or folder
                color = bparts[1].replace("_", " ").strip() if len(bparts) > 1 else ""
            else:
                model = folder.replace("_", " ").strip()

            entries.append({
                "path": rel,
                "collection": collection,
                "model": model,
                "folder": folder,
                "file": fn,
                "color": color,
                "source": "photos"
            })
    return entries


def parse_images_dir():
    """Сканирует images/<COLLECTION>/... (включая вложенные папки моделей и плоские файлы RAL/NCS)."""
    entries = []
    root_dir = "images"
    if not os.path.isdir(root_dir):
        return entries

    for cur_root, dirs, files in os.walk(root_dir):
        if os.path.normpath(cur_root) == os.path.normpath(root_dir):
            dirs[:] = [d for d in dirs if d.lower() not in SKIP_IMAGES_SUBDIRS]

        for fn in sorted(files):
            if not fn.lower().endswith(EXTS):
                continue
            rel = os.path.join(cur_root, fn).replace("\\", "/")
            parts = rel.split("/")
            if len(parts) == 2:
                continue

            collection = parts[1]
            folder = parts[-2]
            base = os.path.splitext(fn)[0]

            if len(parts) == 3:
                clean = re.sub(r"\s*\(\d+\)\s*$", "", base).strip()
                m = re.match(r"^(.+?\b\d+[A-Za-zА-Яа-я]?)\s+(.+)$", clean)
                if m:
                    model = m.group(1).strip()
                    color = m.group(2).strip()
                else:
                    model = clean
                    color = clean
            else:
                model = folder
                color = base

            entries.append({
                "path": rel,
                "collection": collection,
                "model": model,
                "folder": folder,
                "file": fn,
                "color": color,
                "source": "images"
            })
    return entries


def deduplicate(img_entries, pho_entries):
    """Оставляет приоритетные HD-фото из images/, отбрасывая дубликаты (модель + цвет) из photos/ и копии (2)/(3)."""
    seen = set()
    result = []
    dup_images = 0
    dup_photos = 0

    for item in img_entries:
        key = (norm_key(item["collection"]), norm_key(item["model"]), norm_key(item["color"]))
        if key in seen:
            dup_images += 1
            continue
        seen.add(key)
        result.append(item)

    for item in pho_entries:
        key = (norm_key(item["collection"]), norm_key(item["model"]), norm_key(item["color"]))
        if key in seen:
            dup_photos += 1
            continue
        seen.add(key)
        result.append(item)

    return result, dup_images, dup_photos


def main():
    img_entries = parse_images_dir()
    pho_entries = parse_photos_dir()
    combined, dup_img, dup_pho = deduplicate(img_entries, pho_entries)

    with open("photos_index.json", "w", encoding="utf-8") as f:
        json.dump(combined, f, ensure_ascii=False, separators=(",", ":"))

    print("[OK] photos_index.json обновлён (с проверкой дубликатов)!")
    print(f"  Найдено в images/: {len(img_entries)} (убрано дублей внутри images/: {dup_img})")
    print(f"  Найдено в photos/: {len(pho_entries)} (убрано дублей с images/: {dup_pho})")
    print(f"  Итого уникальных записей: {len(combined)}")


if __name__ == "__main__":
    main()
