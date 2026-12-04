"""Supabase `events` tablosundaki mevcut mükerrer kayıtları tespit edip birleştiren temizlik scripti.

Varsayılan mod: `--dry-run` (veritabanında değişiklik yapmaz, yalnızca önizleme gösterir).
Gerçek temizlik için: `python worker/cleanup_duplicates.py --apply`
"""

from __future__ import annotations

import argparse
import sys
from collections import defaultdict
from datetime import datetime
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

# Hem `python worker/cleanup_duplicates.py` hem de `python -m worker.cleanup_duplicates` destekle.
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from worker.db import (
    build_merge_updates,
    calculate_title_similarity,
    delete_events,
    events_match_as_duplicate,
    get_all_clubs,
    get_all_events,
    has_specific_time,
    parse_event_datetime_tr,
    update_event,
)


def _configure_console_encoding() -> None:
    """Windows terminalinde Türkçe karakterlerin düzgün görünmesini sağlar."""
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            try:
                stream.reconfigure(encoding="utf-8", errors="replace")
            except Exception:
                pass


def _posted_at_sort_key(event: dict[str, Any]) -> tuple[int, float, str]:
    """En eski paylaşımı öne alan sıralama anahtarı üretir."""
    dt = parse_event_datetime_tr(event.get("posted_at"))
    if dt is not None:
        return (0, dt.timestamp(), str(event.get("id") or ""))
    return (1, float("inf"), str(event.get("id") or ""))


def _canonical_richness_score(event: dict[str, Any]) -> tuple[int, int, int, int, int, int, float]:
    """
    Bir mükerrer grubunda korunacak ana (canonical) kaydı seçmek için zenginlik skoru hesaplar.
    Daha eksiksiz (net saat, tarih, kayıt linki, konum, görsel, uzun açıklama) ve daha erken
    paylaşılan kayıt tercih edilir.
    """
    has_date = 1 if parse_event_datetime_tr(event.get("event_date")) is not None else 0
    has_clock = 1 if has_specific_time(event.get("event_date")) else 0
    has_reg = 1 if (event.get("registration_url") or "").strip() else 0
    has_loc = 1 if (event.get("location") or "").strip() else 0
    has_img = 1 if (event.get("image_url") or "").strip() else 0
    desc_len = len((event.get("description") or "").strip())

    dt_posted = parse_event_datetime_tr(event.get("posted_at"))
    # Eşitlik halinde ilk duyurulan (daha eski timestamp) kaydı öne al.
    earliest_bonus = -dt_posted.timestamp() if isinstance(dt_posted, datetime) else float("-inf")

    return (has_clock, has_date, has_reg, has_loc, has_img, desc_len, earliest_bonus)


def _cluster_club_events(club_events: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    """Aynı kulübe ait etkinlikleri mükerrer gruplarına ayırır."""
    ordered = sorted(club_events, key=_posted_at_sort_key)
    clusters: list[list[dict[str, Any]]] = []

    for event in ordered:
        event_dt = parse_event_datetime_tr(event.get("event_date"))
        placed = False

        for cluster in clusters:
            # Tarihsel sürüklenmeyi önlemek için kümenin tarihli ilk kaydıyla ±1 gün sınırını koru.
            anchor_dt = next(
                (
                    dt
                    for item in cluster
                    if (dt := parse_event_datetime_tr(item.get("event_date"))) is not None
                ),
                None,
            )
            if (
                event_dt is not None
                and anchor_dt is not None
                and abs((event_dt.date() - anchor_dt.date()).days) > 1
            ):
                continue

            if any(events_match_as_duplicate(member, event)[0] for member in cluster):
                cluster.append(event)
                placed = True
                break

        if not placed:
            clusters.append([event])

    return [cluster for cluster in clusters if len(cluster) > 1]


def _compute_cluster_merge_plan(
    cluster: list[dict[str, Any]],
) -> tuple[dict[str, Any], list[dict[str, Any]], dict[str, Any]]:
    """
    Küme için korunacak ana kaydı, silinecek mükerrer kayıtları ve ana kayda uygulanacak
    kümülatif güncelleme alanlarını hesaplar.
    """
    sorted_by_richness = sorted(
        cluster,
        key=_canonical_richness_score,
        reverse=True,
    )
    primary = sorted_by_richness[0]
    duplicates = sorted_by_richness[1:]

    merged_state = dict(primary)
    cumulative_updates: dict[str, Any] = {}

    for dup in duplicates:
        step_updates = build_merge_updates(merged_state, dup)
        if step_updates:
            merged_state.update(step_updates)
            cumulative_updates.update(step_updates)

    # Orijinal ana kayıtla aynı değere dönen alan varsa diff'ten temizle
    final_updates = {
        field: value
        for field, value in cumulative_updates.items()
        if primary.get(field) != value
    }

    return primary, duplicates, final_updates


def _truncate(value: Any, max_len: int = 80) -> str:
    if value is None:
        return "None"
    text = str(value).replace("\n", " ").strip()
    if len(text) <= max_len:
        return text
    return text[: max_len - 3] + "..."


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description=(
            "Supabase `events` tablosundaki mükerrer etkinlik kayıtlarını tespit eder, "
            "tek kayıtta birleştirir ve fazlalıkları temizler."
        )
    )
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument(
        "--dry-run",
        action="store_true",
        help="Yalnızca nelerin birleştirilip silineceğini gösterir (varsayılan).",
    )
    mode_group.add_argument(
        "--apply",
        action="store_true",
        help="Supabase veritabanında gerçek güncelleme ve silme işlemlerini uygular.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    _configure_console_encoding()
    args = parse_args(argv)
    apply_changes = bool(args.apply)

    env_path = PROJECT_ROOT / ".env"
    load_dotenv(dotenv_path=env_path)

    mode_label = (
        "APPLY (GERÇEK TEMİZLİK — Supabase güncellenecek)"
        if apply_changes
        else "DRY-RUN (ÖNİZLEME — Supabase'de değişiklik yapılmayacak)"
    )

    print("=" * 72)
    print("comu-radar Mükerrer Etkinlik Temizlik Scripti")
    print(f"Ortam dosyası : {env_path}")
    print(f"Çalışma modu  : {mode_label}")
    print("=" * 72)

    print("\n[1/3] Supabase'den kulüpler ve mevcut etkinlikler çekiliyor...")
    clubs = get_all_clubs()
    club_names_by_id = {
        str(club["id"]): f"{club.get('name') or 'Bilinmeyen Kulüp'} (@{club.get('instagram_handle') or '-'})"
        for club in clubs
        if club.get("id")
    }

    all_events = get_all_events()
    print(f"Toplam {len(all_events)} etkinlik kaydı yüklendi.")

    if not all_events:
        print("Veritabanında etkinlik kaydı bulunamadı. İşlem sonlandırıldı.")
        return

    print("\n[2/3] Kulüp bazında mükerrer etkinlik grupları taranıyor...")
    events_by_club: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for event in all_events:
        club_id = str(event.get("club_id") or "")
        if club_id:
            events_by_club[club_id].append(event)

    duplicate_plans: list[
        tuple[str, dict[str, Any], list[dict[str, Any]], dict[str, Any]]
    ] = []

    for club_id, club_events in events_by_club.items():
        if len(club_events) < 2:
            continue
        clusters = _cluster_club_events(club_events)
        for cluster in clusters:
            primary, duplicates, final_updates = _compute_cluster_merge_plan(cluster)
            duplicate_plans.append((club_id, primary, duplicates, final_updates))

    if not duplicate_plans:
        print("\nHarika! Veritabanında mükerrer etkinlik kaydı tespit edilmedi.")
        return

    print(
        f"\n[3/3] Toplam {len(duplicate_plans)} mükerrer grup bulundu "
        f"({sum(len(dups) for _, _, dups, _ in duplicate_plans)} silinecek fazlalık kayıt):"
    )

    updated_primary_count = 0
    deleted_total_count = 0
    error_count = 0

    for idx, (club_id, primary, duplicates, final_updates) in enumerate(duplicate_plans, start=1):
        club_label = club_names_by_id.get(club_id, f"club_id={club_id}")
        print("\n" + "-" * 72)
        print(f"Grup #{idx} | Kulüp: {club_label}")
        print(
            f"  [KORUNACAK] id={primary.get('id')} | post_id={primary.get('post_id')} | "
            f"tarih={primary.get('event_date') or 'None'}"
        )
        print(f"              başlık: {primary.get('title')}")

        for dup in duplicates:
            seq_ratio, token_overlap = calculate_title_similarity(
                primary.get("title"), dup.get("title")
            )
            print(
                f"  [SİLİNECEK] id={dup.get('id')} | post_id={dup.get('post_id')} | "
                f"tarih={dup.get('event_date') or 'None'} "
                f"(benzerlik: seq={seq_ratio:.2f}, token={token_overlap:.2f})"
            )
            print(f"              başlık: {dup.get('title')}")

        if final_updates:
            print("  [BİRLEŞTİRME] Ana kayda aktarılacak alanlar:")
            for field, new_val in final_updates.items():
                old_val = primary.get(field)
                print(
                    f"    - {field}: '{_truncate(old_val)}' -> '{_truncate(new_val)}'"
                )
        else:
            print(
                "  [BİRLEŞTİRME] Ana kayıt zaten en eksiksiz alanlara sahip; "
                "ek alan güncellemesi gerekmiyor."
            )

        if apply_changes:
            try:
                if final_updates:
                    update_event(str(primary["id"]), final_updates)
                    updated_primary_count += 1
                dup_ids = [str(dup["id"]) for dup in duplicates if dup.get("id")]
                deleted_now = delete_events(dup_ids)
                deleted_total_count += deleted_now
                print(
                    f"  [UYGULANDI] Ana kayıt güncellendi ({len(final_updates)} alan) "
                    f"ve {deleted_now} mükerrer kayıt silindi."
                )
            except Exception as exc:
                error_count += 1
                print(f"  [HATA] Grup #{idx} uygulanırken hata oluştu: {exc}")
        else:
            if final_updates:
                updated_primary_count += 1
            deleted_total_count += len(duplicates)

    print("\n" + "=" * 72)
    print("TEMİZLİK ÖZETİ")
    print("=" * 72)
    print(f"Taranan toplam etkinlik       : {len(all_events)}")
    print(f"Bulunan mükerrer grup         : {len(duplicate_plans)}")
    if apply_changes:
        print(f"Güncellenen ana kayıt         : {updated_primary_count}")
        print(f"Silinen mükerrer kayıt        : {deleted_total_count}")
        print(f"Hata sayısı                   : {error_count}")
    else:
        print(f"Güncellenecek ana kayıt       : {updated_primary_count}")
        print(f"Silinecek mükerrer kayıt      : {deleted_total_count}")
        print("\nBu bir önizlemedir (--dry-run). Supabase'de değişiklik yapılmadı.")
        print("Gerçek temizliği uygulamak için:")
        print("  python worker/cleanup_duplicates.py --apply")
    print("=" * 72)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nİşlem kullanıcı tarafından durduruldu.")
        sys.exit(130)
    except Exception as exc:
        print(f"\n[KRİTİK HATA] Temizlik scripti çalışırken hata oluştu: {exc}")
        sys.exit(1)
