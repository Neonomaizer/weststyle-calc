#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Быстрая диагностика структуры карточки товара на estetdveri.ru.
Скачивает 1 страницу (LVT1 или указанную --url), сохраняет estet_sample_card.html
и выводит в консоль, как именно сайт хранит варианты плёнок и стёкол (или есть ли антибот).

Запуск:
  python estet_inspect_card.py
"""

import argparse
import re
import sys

try:
    import requests
except ImportError:
    print("Установите requests: pip install requests")
    sys.exit(1)

DEFAULT_URL = "https://estetdveri.ru/catalog/mezhkomnatnye-dveri/levitation-doors/lvt1/"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--url", default=DEFAULT_URL)
    args = p.parse_args()

    print(f"Запрашиваю: {args.url}")
    r = requests.get(args.url, headers=HEADERS, timeout=25, allow_redirects=True)
    if not r.encoding or r.encoding.lower() == "iso-8859-1":
        r.encoding = r.apparent_encoding or "utf-8"
    html = r.text

    with open("estet_sample_card.html", "w", encoding="utf-8") as f:
        f.write(html)

    tm = re.search(r"<title[^>]*>(.*?)</title>", html, re.I | re.S)
    title = re.sub(r"\s+", " ", tm.group(1)).strip() if tm else "(нет title)"
    print(f"HTTP: {r.status_code} | Final URL: {r.url}")
    print(f"Размер HTML: {len(html)} байт | Title: {title}")

    # 1. Сколько /upload/ картинок на странице
    uploads = sorted(set(re.findall(r'["\']((?:https?://[^"\']+)?/upload/[^"\']+\.(?:webp|png|jpe?g))["\']', html, re.I)))
    print(f"\nНайдено уникальных /upload/ картинок в HTML: {len(uploads)}")
    for u in uploads[:10]:
        print("  ", u)

    # 2. Все inline <script> с интересными словами
    scripts = re.findall(r"<script[^>]*>([\s\S]*?)</script>", html, re.I)
    print(f"\nВсего <script> блоков: {len(scripts)}")
    hits = 0
    for idx, sc in enumerate(scripts):
        if len(sc.strip()) < 30:
            continue
        if re.search(r"offer|sku|glass|color|coat|iblock|ajax|product|door|стекл|цвет|покрыт|пленк", sc, re.I):
            hits += 1
            snippet = re.sub(r"\s+", " ", sc.strip())[:240]
            print(f"  [script #{idx} ({len(sc)} симв.)]: {snippet}")
            if hits >= 10:
                break

    # 3. Упоминания ajax / api / fetch / .php
    endpoints = sorted(set(re.findall(r'["\'](/[a-zA-Z0-9_/-]*(?:ajax|api|offer|sku|catalog|bitrix)[^"\'?]{0,80}(?:\.php)?)["\']', html, re.I)))
    print(f"\nНайденные URL-эндпоинты ({len(endpoints)}):")
    for ep in endpoints[:15]:
        print("  ", ep)

    # 4. Фрагменты HTML вокруг слов «Покрытие» / «Цвет» / «Остекление» / «Стекло»
    print("\nHTML вокруг переключателей плёнок/стёкол:")
    for kw in ("Покрыт", "Цвет", "Стекл", "Остекл"):
        m = re.search(rf".{{0,120}}{kw}.{{0,320}}", html, re.I | re.S)
        if m:
            frag = re.sub(r"\s+", " ", m.group(0)).strip()
            print(f"  [{kw}]: {frag[:320]}")

    print("\nПолный HTML сохранён в: estet_sample_card.html")


if __name__ == "__main__":
    main()
