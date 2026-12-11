#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Шаг 1: Аудит недостающих реальных фото (Модель × Плёнка) по data.json + photos_index.json + film_recipes.json.
Показывает точную картину:
  • Какие плёнки на каких дверях сейчас НАКЛАДЫВАЮТСЯ (через film_recipes.json или авто-образцы)
  • Каких плёнок вообще нет в реальных фото
  • Формирует estet_missing_matrix.json — готовое задание для поиска реальных фото на estetdveri.ru
    и estet_missing_report.csv — наглядную сводку для Excel.

Запуск:
  python estet_audit_gaps.py
"""

import argparse
import csv
import json
import os
import re
import sys
from collections import defaultdict

DEFAULT_REPO_ROOT = r"C:\Users\NNMZ\Documents\GitHub\weststyle-calc"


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
    return s.strip()


def norm_token(s):
    s = str(s or "").lower().replace("ё", "е")
    s = re.sub(r"\.(jpe?g|png|webp)$", "", s, flags=re.I)
    s = re.sub(r"межкомнатная[\s_-]*дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"дверь[\s_-]*", "", s, flags=re.I)
    s = re.sub(r"[-_]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def norm_key(s):
    return re.sub(r"[^a-zа-я0-9]", "", str(s or "").lower().replace("ё", "е"))


def clean_film_key(name):
    s = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+", "", fix_common_typos(name))
    return norm_key(s)


HOMOGLYPHS = str.maketrans("авекмнорстух", "abekmhopctyx")


def compact_model_code(s):
    return re.sub(r"[^a-zа-я0-9]", "", norm_token(s).translate(HOMOGLYPHS))


def has_fl_marker(text):
    return bool(re.search(r"(?:\d\s*(?:fl|фл)|(?:^|[^a-zа-я0-9])(?:fl|фл))(?:$|[^a-zа-я0-9])", str(text or ""), re.I))


def is_subsequence(short_str, full_str):
    if not short_str or not full_str:
        return False
    it = iter(full_str)
    return all(ch in it for ch in short_str)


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
    s = re.sub(r"\b(?:emlayer|coverflex|soft\s*touch|touch|софт|вудекс|пвх|эмаль|экошпон|fl|фл|мат|мч)\b", " ", s, flags=re.I)
    s = re.sub(r"(?:^|\s)(?:ст\.?|стекл[оа]?)\s*(?:№\s*)?\d+(?=\s|$)", " ", s, flags=re.I)
    return re.sub(r"\s+", " ", s).strip()


def is_generic_single_color(color_raw):
    ct = strip_series_and_tech(color_raw)
    return bool(ct and " " not in ct)


def expand_model_ranges(text):
    s = str(text or "").lower().replace("ё", "е")

    def repl(m):
        p = re.sub(r"\s+", "", m.group(1))
        a, b = int(m.group(2)), int(m.group(3))
        if b < a or b - a > 100:
            return m.group(0)
        return ", ".join(f"{p}{i}" for i in range(a, b + 1))

    return re.sub(r"([a-zа-я]+\s*)(\d+)\s*[-–]\s*(\d+)", repl, s, flags=re.I)


def is_coating_allowed_for_model(coating, col, model):
    rule = (coating.get("rules") or {}).get(col.get("name"))
    if not rule:
        return True
    if not rule.get("available"):
        return False
    note = str(rule.get("note") or "").strip()
    if not note:
        return True

    code_norm = re.sub(r"\s+", "", str(model.get("code") or "").lower())
    code_space = str(model.get("code") or "").lower()

    m_only = re.search(r"только\s+([^)]+)", note, re.I)
    if m_only:
        exp = expand_model_ranges(m_only.group(1))
        tokens = [re.sub(r"\s+", "", t).strip() for t in re.split(r"[,;/]+", exp) if t.strip()]
        if code_norm not in tokens and code_space not in exp:
            return False

    m_exc = re.search(r"кроме\s+([^)]+)", note, re.I)
    if m_exc:
        exp = expand_model_ranges(m_exc.group(1))
        tokens = [re.sub(r"\s+", "", t).strip() for t in re.split(r"[,;/]+", exp) if t.strip()]
        if code_norm in tokens or (len(code_space) > 2 and code_space in exp):
            return False

    return True


def match_photo_to_coating(rec, color_raw, series_raw=""):
    color_target = re.sub(r"[¹²³⁴⁵⁶⁷⁸⁹⁰]+$", "", norm_token(fix_common_typos(color_raw))).strip()
    if not color_target:
        return False
    want_series = detect_series_tag(series_raw)
    rc_raw = norm_token(fix_common_typos(rec["colorNorm"]))
    rm_raw = norm_token(fix_common_typos(rec["rawMeta"]))
    rec_series = detect_series_tag(rc_raw + " " + rm_raw)

    if want_series and rec_series and want_series != rec_series:
        return False

    want_cv = bool(re.search(r"(?:^|\s)cv(?:\s|$)", color_target, re.I))
    rec_cv = bool(re.search(r"(?:^|\s)cv(?:\s|$)", rc_raw, re.I) or re.search(r"(?:^|\s)cv(?:\s|$)", rm_raw, re.I))
    if want_cv != rec_cv:
        return False

    ct_clean = strip_series_and_tech(color_target) or color_target
    rc_clean = strip_series_and_tech(rc_raw)
    is_single = " " not in ct_clean

    if rc_clean and rc_clean == ct_clean:
        return True
    if rc_clean:
        if is_single:
            return False
        if len(rc_clean) >= 4 and (rc_clean in ct_clean or ct_clean in rc_clean):
            if " " not in rc_clean and len(rc_clean) < 7:
                return False
            return True
        return False

    esc = re.escape(ct_clean)
    if not re.search(rf"(?:^|[^a-zа-я0-9]){esc}(?:$|[^a-zа-я0-9])", rm_raw, re.I):
        return False
    if is_single:
        conflict = rf"(?:дуб|ясень|бетон|орех|клен|вяз|сосна|лиственница|шпон|камень|мрамор|дерево|вуаль|гавань|бархан|шифон|дым|миндаль|замок|утес|роща|ночь|рай|сияние|созвездие|завеса|золото|триплекс|сатинат|зеркал[оа]?|lacobel|matelac)\s+{esc}|{esc}\s+(?:дуб|ясень|бетон|орех|клен|вяз|триплекс|сатинат|зеркал[оа]?|гавань|дым|шифон)"
        if re.search(conflict, rm_raw, re.I):
            return False
    return True


def build_photo_index(raw_list):
    index = []
    by_mod = defaultdict(list)
    for e in raw_list or []:
        if not isinstance(e, dict) or not e.get("path"):
            continue
        col_norm = norm_token(e.get("collection") or "")
        mod_raw = e.get("model") or ""
        path_base = str(e.get("path")).replace("\\", "/").split("/")[-1]
        fl_src = f"{mod_raw} {e.get('folder') or ''} {e.get('file') or ''} {path_base} {e.get('color') or ''}"
        is_fl = has_fl_marker(fl_src)
        mod_comp = re.sub(r"фл$", "fl", compact_model_code(mod_raw), flags=re.I)
        if is_fl and mod_comp and not mod_comp.endswith("fl"):
            mod_comp += "fl"
        col_c = norm_token(e.get("color") or "")
        if is_fl and col_c:
            col_c = re.sub(r"\s+", " ", re.sub(r"(?:^|\s)(?:fl|фл)(?=\s|$)", " ", col_c, flags=re.I)).strip()
        full_meta = f"{e.get('folder') or ''} {e.get('file') or ''} {path_base} {e.get('variant') or ''} {e.get('edge') or ''} {e.get('color') or ''}"
        rec = {
            "path": str(e["path"]).replace("\\", "/"),
            "colCompact": compact_model_code(col_norm),
            "modelCompact": mod_comp,
            "isFl": is_fl,
            "colorNorm": col_c,
            "rawMeta": norm_token(full_meta),
        }
        index.append(rec)
        if mod_comp:
            by_mod[mod_comp].append(rec)
    return index, by_mod


def get_photo_pool_for_model(col, model, photo_index, by_mod):
    want_fl = has_fl_marker(model.get("code") or "")
    m_comp = compact_model_code(fix_common_typos(model.get("code") or ""))
    col_comp = compact_model_code(fix_common_typos(col.get("name") or ""))
    if not m_comp:
        return []
    if want_fl and not m_comp.endswith("fl"):
        m_comp += "fl"
    elif not want_fl and m_comp.endswith("fl"):
        m_comp = m_comp[:-2]

    exact_keys = {m_comp}
    stripped_g = re.sub(
        r"\s+(?:etereo\s*glass|dragon\s*glass|фацет(?:\s+сатинат|\s+зеркальный)?|рифл[её]н[а-я]*|рефл[её]н[а-я]*|стекло\b.*|зеркало\b.*)$",
        "", str(model.get("code") or ""), flags=re.I
    ).strip()
    if stripped_g and stripped_g != str(model.get("code") or "").strip():
        bc = compact_model_code(fix_common_typos(stripped_g))
        if bc:
            exact_keys.add(bc)
            if col_comp and not bc.startswith(col_comp):
                exact_keys.add(col_comp + bc)

    if col_comp:
        if not m_comp.startswith(col_comp):
            exact_keys.add(col_comp + m_comp)
        else:
            st = m_comp[len(col_comp):]
            if st:
                exact_keys.add(st)

    if col_comp == "industrial" and re.match(r"^in(?!s\d)[a-zа-я]", m_comp, re.I):
        no_in = m_comp[2:]
        if no_in:
            exact_keys.add(no_in)
            exact_keys.add(col_comp + no_in)
        fm = re.match(r"^inflain(\d+[a-zа-я0-9]*)$", m_comp, re.I)
        if fm:
            n = fm.group(1)
            exact_keys.update({f"flain{n}", f"industrialflain{n}", f"ifl{n}", f"industrialifl{n}"})

    pm = re.match(r"^([a-zа-я]+)(\d+[a-zа-я0-9]*)$", m_comp, re.I)
    if col_comp and pm:
        mp, mn = pm.group(1), pm.group(2)
        if len(mp) <= 3 and is_subsequence(mp, col_comp) and mp not in ("inm", "ins"):
            exact_keys.add(col_comp + mn)

    merged = []
    seen = set()

    def add_if(r, enforce_col):
        if r["path"] in seen or r["isFl"] != want_fl:
            return
        if enforce_col:
            rc = r["colCompact"]
            if col_comp and rc and not (rc == col_comp or col_comp in rc or rc in col_comp):
                return
        seen.add(r["path"])
        merged.append(r)

    for k in exact_keys:
        for r in by_mod.get(k, []):
            add_if(r, True)

    for r in photo_index:
        if r["path"] in seen or r["isFl"] != want_fl:
            continue
        rc = r["colCompact"]
        if col_comp and rc and not (rc == col_comp or col_comp in rc or rc in col_comp):
            continue
        if r["modelCompact"] in exact_keys:
            seen.add(r["path"])
            merged.append(r)
        elif col_comp and r["modelCompact"].startswith(col_comp) and r["modelCompact"][len(col_comp):] in exact_keys:
            seen.add(r["path"])
            merged.append(r)

    if merged:
        return merged

    for k in exact_keys:
        for r in by_mod.get(k, []):
            add_if(r, False)
    return merged


def main():
    parser = argparse.ArgumentParser(description="Аудит наложений и недостающих реальных фото WestStyle для поиска на ESTET")
    parser.add_argument("--root", default="", help=f"Корень репозитория (по умолчанию текущая папка или {DEFAULT_REPO_ROOT})")
    args = parser.parse_args()

    if args.root:
        repo_root = os.path.abspath(args.root)
    elif os.path.isfile(os.path.join(os.getcwd(), "data.json")):
        repo_root = os.getcwd()
    elif os.path.isdir(DEFAULT_REPO_ROOT):
        repo_root = DEFAULT_REPO_ROOT
    else:
        repo_root = os.getcwd()

    data_path = os.path.join(repo_root, "data.json")
    pidx_path = os.path.join(repo_root, "photos_index.json")
    frec_path = os.path.join(repo_root, "film_recipes.json")

    if not os.path.isfile(data_path):
        print(f"[!] Не найден data.json в {repo_root}")
        sys.exit(1)

    with open(data_path, "r", encoding="utf-8") as f:
        db = json.load(f)
    raw_photos = json.load(open(pidx_path, encoding="utf-8")) if os.path.isfile(pidx_path) else []
    film_recipes = json.load(open(frec_path, encoding="utf-8")) if os.path.isfile(frec_path) else {}

    photo_index, by_mod = build_photo_index(raw_photos)
    coatings = [c for c in (db.get("coatings") or []) if c.get("color") and c.get("price_key") != "grunt"]

    def has_recipe(model_id, color_raw, series_raw):
        ck = clean_film_key(color_raw)
        sk = (clean_film_key(series_raw) + "__") if (series_raw and is_generic_single_color(color_raw)) else ""
        # model recipe
        for k in (f"film::weststyle::{model_id}::{sk}{ck}", f"film::weststyle::{model_id}::{ck}"):
            rec = film_recipes.get(k)
            if isinstance(rec, dict) and not rec.get("deleted") and rec.get("donorPath"):
                return "overlay_model"
        # global swatch
        for k in (f"swatch::weststyle::{sk}{ck}", f"swatch::weststyle::{ck}"):
            rec = film_recipes.get(k)
            if isinstance(rec, dict) and not rec.get("deleted") and rec.get("donorPath"):
                return "overlay_swatch"
        return "no_photo"

    totals = defaultdict(int)
    models_report = []
    film_demand = defaultdict(int)

    for col in db.get("collections") or []:
        c_name = col.get("name") or ""
        for m in col.get("models") or []:
            pool = get_photo_pool_for_model(col, m, photo_index, by_mod)
            pool_clean = [r for r in pool if not re.search(r"фрамуг|framuga", r["path"] + " " + r["rawMeta"], re.I)]
            use_pool = pool_clean or pool
            base_photo = use_pool[0]["path"] if use_pool else (m.get("image") or "")

            seen_c = set()
            real_list = []
            overlay_model_list = []
            overlay_swatch_list = []
            missing_list = []

            for c in coatings:
                if not is_coating_allowed_for_model(c, col, m):
                    continue
                color_name = c.get("color") or ""
                series_name = c.get("series") or c.get("type") or ""
                dedup_k = f"{clean_film_key(series_name)}::{clean_film_key(color_name)}" if is_generic_single_color(color_name) else clean_film_key(color_name)
                if dedup_k in seen_c:
                    continue
                seen_c.add(dedup_k)

                has_real = any(match_photo_to_coating(r, color_name, series_name) for r in use_pool)
                if has_real:
                    real_list.append(color_name)
                    totals["real_photo"] += 1
                else:
                    st = has_recipe(m.get("id") or "", color_name, series_name)
                    item = {"color": color_name, "series": series_name, "status": st}
                    totals[st] += 1
                    film_demand[f"[{series_name}] {color_name}"] += 1
                    if st == "overlay_model":
                        overlay_model_list.append(item)
                    elif st == "overlay_swatch":
                        overlay_swatch_list.append(item)
                    else:
                        missing_list.append(item)

            need_from_estet = overlay_model_list + overlay_swatch_list + missing_list
            models_report.append({
                "collection": c_name,
                "modelId": m.get("id") or "",
                "modelCode": m.get("code") or "",
                "basePhoto": base_photo,
                "allowedTotal": len(real_list) + len(need_from_estet),
                "realCount": len(real_list),
                "overlayModelCount": len(overlay_model_list),
                "overlaySwatchCount": len(overlay_swatch_list),
                "noPhotoCount": len(missing_list),
                "needFromEstet": need_from_estet,
            })

    # Сохраняем JSON-задание для следующего шага (поиска на ESTET)
    out_json = os.path.join(repo_root, "estet_missing_matrix.json")
    with open(out_json, "w", encoding="utf-8", newline="\n") as f:
        json.dump({
            "summary": dict(totals),
            "modelsCount": len(models_report),
            "modelsNeedingPhotos": sum(1 for x in models_report if x["needFromEstet"]),
            "models": models_report,
        }, f, ensure_ascii=False, indent=2)

    # Сохраняем CSV для удобного просмотра в Excel
    out_csv = os.path.join(repo_root, "estet_missing_report.csv")
    with open(out_csv, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f, delimiter=";")
        w.writerow([
            "Коллекция", "Модель", "Разрешено плёнок", "Есть реальное фото",
            "Наложение (рецепт двери)", "Наложение (авто-образец)", "Вообще нет фото",
            "Всего искать на ESTET", "Какие плёнки сейчас накладываются", "Базовое фото"
        ])
        for row in models_report:
            over_names = [x["color"] for x in row["needFromEstet"] if x["status"] != "no_photo"]
            w.writerow([
                row["collection"], row["modelCode"], row["allowedTotal"], row["realCount"],
                row["overlayModelCount"], row["overlaySwatchCount"], row["noPhotoCount"],
                len(row["needFromEstet"]), ", ".join(over_names[:20]), row["basePhoto"]
            ])

    total_all = sum(totals.values())
    print("=== АУДИТ ПЛЁНОК WESTSTYLE (ДЛЯ ПОИСКА НА ESTET) ===")
    print(f"Всего моделей в data.json:                 {len(models_report)}")
    print(f"Всего разрешённых пар (Модель × Плёнка):   {total_all}")
    print(f"  🟢 Уже есть реальное фото:               {totals['real_photo']}")
    print(f"  🟡 Сейчас наложение (рецепт на дверь):   {totals['overlay_model']}")
    print(f"  🔵 Сейчас наложение (авто-образец):      {totals['overlay_swatch']}")
    print(f"  ⚪ Вообще нет фото и наложения:          {totals['no_photo']}")
    print(f"  🎯 Итого искать реальные фото на ESTET:  {totals['overlay_model'] + totals['overlay_swatch'] + totals['no_photo']}")

    print("\nТОП-15 плёнок с наибольшей нехваткой реальных фото:")
    for fname, cnt in sorted(film_demand.items(), key=lambda x: -x[1])[:15]:
        print(f"  • {fname}: нет реального фото на {cnt} моделях")

    print(f"\nСохранено:\n  1) {out_json}\n  2) {out_csv}")


if __name__ == "__main__":
    main()
