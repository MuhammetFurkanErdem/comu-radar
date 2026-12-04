"""comu-radar Instagram etkinlik toplama ve analiz worker ana akışı."""

from __future__ import annotations

import os
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

# Hem `python worker/main.py` hem de `python -m worker.main` çalıştırmasını destekle.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from worker.analyzer import analyze_post, get_model_name
from worker.db import (
    find_similar_event,
    get_active_clubs,
    get_existing_post_ids,
    merge_event,
    save_event,
)
from worker.scraper import (
    DEFAULT_MAX_POSTS_PER_CLUB,
    DEFAULT_POSTS_NEWER_THAN,
    normalize_handle,
    scrape_club_posts,
)


def _configure_console_encoding() -> None:
    """Windows terminalinde Türkçe karakterlerin düzgün görünmesini sağlar."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _get_max_posts_per_club() -> int:
    raw_value = os.getenv("MAX_POSTS_PER_CLUB", str(DEFAULT_MAX_POSTS_PER_CLUB))
    try:
        return max(1, int(raw_value))
    except ValueError:
        print(
            f"[UYARI] Geçersiz MAX_POSTS_PER_CLUB değeri ('{raw_value}'), "
            f"varsayılan {DEFAULT_MAX_POSTS_PER_CLUB} kullanılacak."
        )
        return DEFAULT_MAX_POSTS_PER_CLUB


def _get_posts_newer_than() -> str:
    raw_value = os.getenv("POSTS_NEWER_THAN", DEFAULT_POSTS_NEWER_THAN)
    cleaned = raw_value.strip().strip('"').strip("'")
    return cleaned or DEFAULT_POSTS_NEWER_THAN


def run() -> None:
    """Veri toplama, yapay zeka analizi ve Supabase kayıt akışını yürütür."""
    _configure_console_encoding()

    env_path = PROJECT_ROOT / ".env"
    load_dotenv(dotenv_path=env_path)

    max_posts = _get_max_posts_per_club()
    posts_newer_than = _get_posts_newer_than()
    model_name = get_model_name()

    print("=" * 64)
    print("comu-radar Worker Başlatıldı")
    print(f"Ortam dosyası   : {env_path}")
    print(f"Kulüp başı limit: {max_posts} post")
    print(f"Tarih filtresi  : {posts_newer_than}")
    print(f"Gemini modeli   : {model_name}")
    print("=" * 64)

    # 1. Aktif kulüpleri Supabase'den çek
    print("\n[1/4] Supabase'den aktif kulüpler çekiliyor...")
    active_clubs = get_active_clubs()
    if not active_clubs:
        print("Aktif kulüp bulunamadı (`clubs.is_active = true`). İşlem sonlandırıldı.")
        return

    clubs_by_handle: dict[str, dict[str, Any]] = {}
    target_handles: list[str] = []

    for club in active_clubs:
        handle = normalize_handle(club.get("instagram_handle"))
        if not handle:
            print(f"  [UYARI] '{club.get('name')}' için geçerli instagram_handle bulunamadı, atlanıyor.")
            continue
        if handle in clubs_by_handle:
            continue
        clubs_by_handle[handle] = club
        target_handles.append(handle)

    print(f"Toplam {len(target_handles)} aktif kulüp bulundu:")
    for handle in target_handles:
        club = clubs_by_handle[handle]
        print(f"  - {club.get('name')} (@{handle})")

    if not target_handles:
        print("Taranacak geçerli Instagram kullanıcı adı yok. İşlem sonlandırıldı.")
        return

    # 2. Mevcut post_id kayıtlarını çek
    print("\n[2/4] Veritabanındaki mevcut post_id kayıtları kontrol ediliyor...")
    existing_post_ids = get_existing_post_ids()
    print(f"Supabase `events` tablosunda {len(existing_post_ids)} mevcut kayıt bulundu.")

    # 3. Apify ile son postları çek
    print(
        f"\n[3/4] Apify üzerinden {len(target_handles)} kulübün son {max_posts} postu "
        f"(tarih filtresi: {posts_newer_than}) taranıyor..."
    )
    posts = scrape_club_posts(
        target_handles,
        max_posts_per_club=max_posts,
        posts_newer_than=posts_newer_than,
    )
    print(f"Apify taraması tamamlandı. Toplam {len(posts)} post bulundu.")

    # Postları kulüp handle'ına göre grupla
    posts_by_handle: dict[str, list[dict[str, Any]]] = defaultdict(list)
    unmatched_posts = 0
    for post in posts:
        owner = normalize_handle(post.get("owner_username"))
        if owner in clubs_by_handle:
            posts_by_handle[owner].append(post)
        else:
            unmatched_posts += 1

    if unmatched_posts > 0:
        print(
            f"[UYARI] Aktif kulüplerle eşleşmeyen {unmatched_posts} post tespit edildi ve atlandı."
        )

    # 4. Yeni postları Gemini ile analiz et ve etkinlik olanları kaydet
    print("\n[4/4] Gönderiler analiz ediliyor ve etkinlikler Supabase'e kaydediliyor...")

    total_found = 0
    total_skipped_existing = 0
    total_analyzed = 0
    total_events = 0
    total_saved = 0
    total_merged = 0
    total_errors = 0

    processed_in_run: set[str] = set()

    for handle in target_handles:
        club = clubs_by_handle[handle]
        club_name = club.get("name") or handle
        club_id = club.get("id")
        club_posts = posts_by_handle.get(handle, [])

        club_found = len(club_posts)
        club_skipped = 0
        club_analyzed = 0
        club_events = 0
        club_saved = 0
        club_merged = 0
        club_errors = 0

        total_found += club_found

        print(f"\n--- Kulüp: {club_name} (@{handle}) | Bulunan post: {club_found} ---")
        if not club_posts:
            print("  Bu kulüp için yeni gönderi dönmedi.")
            continue

        for post in club_posts:
            post_id = post["post_id"]

            if post_id in existing_post_ids or post_id in processed_in_run:
                club_skipped += 1
                total_skipped_existing += 1
                print(f"  [MEVCUT] {post_id} daha önce işlenmiş, atlandı.")
                continue

            processed_in_run.add(post_id)

            try:
                print(f"  [ANALİZ] {post_id} ({model_name}) ile inceleniyor...")
                analysis = analyze_post(
                    caption=post.get("caption"),
                    image_url=post.get("image_url"),
                    posted_at=post.get("posted_at"),
                    club_name=club_name,
                )
                club_analyzed += 1
                total_analyzed += 1
            except Exception as exc:
                club_errors += 1
                total_errors += 1
                print(f"  [HATA] {post_id} analiz edilirken hata oluştu: {exc}")
                continue

            if not analysis.is_event:
                print(f"  [ETKİNLİK DEĞİL] {post_id} etkinlik duyurusu değil, kaydedilmedi.")
                continue

            club_events += 1
            total_events += 1

            event_title = analysis.title or f"{club_name} Etkinliği"
            event_payload = {
                "club_id": club_id,
                "post_id": post_id,
                "post_url": post.get("post_url"),
                "title": event_title,
                "description": analysis.description,
                "event_date": analysis.event_date,
                "location": analysis.location,
                "registration_url": analysis.registration_url,
                "image_url": post.get("image_url"),
                "raw_caption": post.get("caption"),
                "posted_at": post.get("posted_at"),
            }

            try:
                similar_event = find_similar_event(
                    club_id=str(club_id),
                    title=event_title,
                    event_date=analysis.event_date,
                    exclude_post_id=post_id,
                )

                if similar_event is not None:
                    _, updated_fields = merge_event(similar_event, event_payload)
                    club_merged += 1
                    total_merged += 1
                    existing_title = similar_event.get("title") or "Bilinmeyen Etkinlik"
                    if updated_fields:
                        fields_text = ", ".join(updated_fields.keys())
                        print(
                            f"  [BİRLEŞTİRİLDİ] '{event_title}' -> mevcut '{existing_title}' "
                            f"kaydıyla birleştirildi (güncellenen: {fields_text})"
                        )
                    else:
                        print(
                            f"  [BİRLEŞTİRİLDİ] '{event_title}' -> mevcut '{existing_title}' "
                            f"kaydıyla eşleşti (yeni alan eklenmedi, mevcut kayıt korundu)"
                        )
                else:
                    save_event(event_payload)
                    existing_post_ids.add(post_id)
                    club_saved += 1
                    total_saved += 1
                    date_info = analysis.event_date or "Tarih belirtilmemiş"
                    location_info = analysis.location or "Konum belirtilmemiş"
                    print(
                        f"  [KAYDEDİLDİ] {event_title} | Tarih: {date_info} | Yer: {location_info}"
                    )
            except Exception as exc:
                club_errors += 1
                total_errors += 1
                print(f"  [HATA] {post_id} Supabase'e kaydedilemedi: {exc}")

        print(
            f"  Özet (@{handle}): {club_found} bulundu, {club_skipped} mevcut/atlandı, "
            f"{club_analyzed} analiz edildi, {club_events} etkinlik çıktı, "
            f"{club_saved} kaydedildi, {club_merged} birleştirildi"
            + (f", {club_errors} hata" if club_errors else "")
        )

    print("\n" + "=" * 64)
    print("GENEL ÖZET")
    print("=" * 64)
    print(f"Taranan aktif kulüp         : {len(target_handles)}")
    print(f"Bulunan toplam post         : {total_found}")
    print(f"Mevcut olduğu için atlanan  : {total_skipped_existing}")
    print(f"Gemini ile analiz edilen    : {total_analyzed}")
    print(f"Etkinlik olarak tespit      : {total_events}")
    print(f"Supabase'e kaydedilen       : {total_saved}")
    print(f"Mükerrer birleştirilen      : {total_merged}")
    print(f"Hata sayısı                 : {total_errors}")
    print("=" * 64)


if __name__ == "__main__":
    try:
        run()
    except KeyboardInterrupt:
        print("\nİşlem kullanıcı tarafından durduruldu.")
        sys.exit(130)
    except Exception as exc:
        print(f"\n[KRİTİK HATA] Worker çalışırken beklenmeyen bir hata oluştu: {exc}")
        sys.exit(1)
