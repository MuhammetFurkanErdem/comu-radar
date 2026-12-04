"""Supabase veritabanı erişim ve mükerrer etkinlik birleştirme katmanı."""

from __future__ import annotations

import os
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from typing import Any

from supabase import Client, create_client

TURKEY_TZ = timezone(timedelta(hours=3))
TITLE_SIMILARITY_THRESHOLD = 0.65
TOKEN_OVERLAP_THRESHOLD = 0.60
STRICT_TITLE_SIMILARITY_THRESHOLD = 0.75
STRICT_TOKEN_OVERLAP_THRESHOLD = 0.75

_TURKISH_CHAR_MAP = str.maketrans(
    {
        "İ": "i",
        "I": "i",
        "ı": "i",
        "Ğ": "g",
        "ğ": "g",
        "Ü": "u",
        "ü": "u",
        "Ş": "s",
        "ş": "s",
        "Ö": "o",
        "ö": "o",
        "Ç": "c",
        "ç": "c",
    }
)

_TURKISH_STOPWORDS = {
    "ve",
    "ile",
    "icin",
    "bir",
    "bu",
    "su",
    "de",
    "da",
    "mi",
    "mu",
    "ne",
    "en",
    "ya",
    "veya",
    "ki",
    "the",
    "of",
    "and",
    "for",
    "in",
    "to",
}

_supabase_client: Client | None = None


def get_supabase_client() -> Client:
    """SUPABASE_URL ve SUPABASE_SERVICE_KEY ile Supabase istemcisini başlatır."""
    global _supabase_client
    if _supabase_client is not None:
        return _supabase_client

    supabase_url = os.getenv("SUPABASE_URL", "").strip()
    supabase_service_key = os.getenv("SUPABASE_SERVICE_KEY", "").strip()

    if not supabase_url or not supabase_service_key:
        raise ValueError(
            "SUPABASE_URL ve SUPABASE_SERVICE_KEY ortam değişkenleri tanımlı olmalıdır."
        )

    _supabase_client = create_client(supabase_url, supabase_service_key)
    return _supabase_client


def get_all_clubs() -> list[dict[str, Any]]:
    """`clubs` tablosundaki tüm kulüpleri getirir."""
    client = get_supabase_client()
    response = (
        client.table("clubs")
        .select("id, name, instagram_handle, is_active")
        .execute()
    )
    return list(response.data or [])


def get_active_clubs() -> list[dict[str, Any]]:
    """`clubs` tablosundan `is_active = true` olan aktif kulüpleri getirir."""
    client = get_supabase_client()
    response = (
        client.table("clubs")
        .select("id, name, instagram_handle, is_active")
        .eq("is_active", True)
        .execute()
    )
    return list(response.data or [])


def get_existing_post_ids() -> set[str]:
    """`events` tablosundaki mevcut tüm `post_id` değerlerini set olarak döndürür."""
    client = get_supabase_client()
    post_ids: set[str] = set()
    page_size = 1000
    offset = 0

    while True:
        response = (
            client.table("events")
            .select("post_id")
            .range(offset, offset + page_size - 1)
            .execute()
        )
        rows = response.data or []
        for row in rows:
            post_id = row.get("post_id")
            if post_id:
                post_ids.add(str(post_id))

        if len(rows) < page_size:
            break
        offset += page_size

    return post_ids


def get_all_events() -> list[dict[str, Any]]:
    """`events` tablosundaki tüm etkinlik kayıtlarını sayfalamalı olarak getirir."""
    client = get_supabase_client()
    all_rows: list[dict[str, Any]] = []
    page_size = 1000
    offset = 0

    while True:
        response = (
            client.table("events")
            .select("*")
            .range(offset, offset + page_size - 1)
            .execute()
        )
        rows = list(response.data or [])
        all_rows.extend(rows)

        if len(rows) < page_size:
            break
        offset += page_size

    return all_rows


def get_events_by_club(club_id: str) -> list[dict[str, Any]]:
    """Belirli bir `club_id` için `events` tablosundaki tüm kayıtları getirir."""
    if not club_id:
        return []

    client = get_supabase_client()
    all_rows: list[dict[str, Any]] = []
    page_size = 1000
    offset = 0

    while True:
        response = (
            client.table("events")
            .select("*")
            .eq("club_id", club_id)
            .range(offset, offset + page_size - 1)
            .execute()
        )
        rows = list(response.data or [])
        all_rows.extend(rows)

        if len(rows) < page_size:
            break
        offset += page_size

    return all_rows


# ---------------------------------------------------------------------------
# Metin & Tarih Normalizasyonu ve Benzerlik Hesaplama
# ---------------------------------------------------------------------------


def normalize_title(title: str | None) -> str:
    """Başlığı küçük harf, ASCII Türkçe dönüşümü ve noktalama temizliğiyle normalize eder."""
    if not title:
        return ""

    mapped = title.translate(_TURKISH_CHAR_MAP).lower()
    decomposed = unicodedata.normalize("NFKD", mapped)
    ascii_text = "".join(ch for ch in decomposed if not unicodedata.combining(ch))
    cleaned = re.sub(r"[^a-z0-9]+", " ", ascii_text)
    return re.sub(r"\s+", " ", cleaned).strip()


def extract_meaningful_tokens(title: str | None) -> set[str]:
    """Normalize edilmiş başlıktaki anlamlı kelimeleri küme olarak döndürür."""
    norm = normalize_title(title)
    if not norm:
        return set()

    tokens: set[str] = set()
    for token in norm.split():
        if token in _TURKISH_STOPWORDS:
            continue
        if len(token) < 2 and not token.isdigit():
            continue
        tokens.add(token)
    return tokens


def calculate_title_similarity(
    title_a: str | None, title_b: str | None
) -> tuple[float, float]:
    """
    İki başlık arasındaki (SequenceMatcher oranı, anlamlı kelime kesişim oranı) çiftini döndürür.
    """
    norm_a = normalize_title(title_a)
    norm_b = normalize_title(title_b)
    if not norm_a or not norm_b:
        return 0.0, 0.0

    seq_ratio = SequenceMatcher(None, norm_a, norm_b).ratio()

    tokens_a = extract_meaningful_tokens(title_a)
    tokens_b = extract_meaningful_tokens(title_b)
    if not tokens_a or not tokens_b:
        return seq_ratio, 0.0

    common = tokens_a & tokens_b
    min_len = min(len(tokens_a), len(tokens_b))
    # Tek kelimelik genel ifadelerin (örn. sadece "çomü") yanlış eşleşmesini önle.
    if len(common) >= 2 or (len(tokens_a) == 1 and len(tokens_b) == 1 and len(common) == 1):
        token_overlap = len(common) / min_len
    else:
        token_overlap = 0.0

    return seq_ratio, token_overlap


def is_similar_title(
    title_a: str | None,
    title_b: str | None,
    *,
    seq_threshold: float = TITLE_SIMILARITY_THRESHOLD,
    token_threshold: float = TOKEN_OVERLAP_THRESHOLD,
) -> bool:
    """İki başlığın aynı etkinliğe işaret edip etmediğini belirler."""
    seq_ratio, token_overlap = calculate_title_similarity(title_a, title_b)
    return seq_ratio >= seq_threshold or token_overlap >= token_threshold


def parse_event_datetime_tr(value: str | None) -> datetime | None:
    """ISO 8601 tarih değerini Türkiye saat dilimine (+03:00) çevirir."""
    if not value or not isinstance(value, str):
        return None
    cleaned = value.strip()
    if not cleaned:
        return None

    try:
        parsed = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=TURKEY_TZ)
        return parsed.astimezone(TURKEY_TZ)
    except ValueError:
        return None


def has_specific_time(event_date: str | None) -> bool:
    """`event_date` tarihinin 00:00 (belirsiz) dışında net bir saati olup olmadığını döndürür."""
    dt_tr = parse_event_datetime_tr(event_date)
    if dt_tr is None:
        return False
    return not (dt_tr.hour == 0 and dt_tr.minute == 0 and dt_tr.second == 0)


def is_within_date_window(
    date_a: str | None, date_b: str | None, max_day_diff: int = 1
) -> bool:
    """İki etkinliğin Türkiye takvim gününe göre ±max_day_diff gün aralığında olup olmadığını kontrol eder."""
    dt_a = parse_event_datetime_tr(date_a)
    dt_b = parse_event_datetime_tr(date_b)
    if dt_a is None or dt_b is None:
        return False
    return abs((dt_a.date() - dt_b.date()).days) <= max_day_diff


def events_match_as_duplicate(
    existing: dict[str, Any], incoming: dict[str, Any], max_day_diff: int = 1
) -> tuple[bool, float, float]:
    """
    Aynı kulübe ait iki etkinliğin mükerrer olup olmadığını değerlendirir.
    Dönüş: (eslesti_mi, seq_ratio, token_overlap)
    """
    if existing.get("club_id") != incoming.get("club_id"):
        return False, 0.0, 0.0

    existing_date = existing.get("event_date")
    incoming_date = incoming.get("event_date")

    dt_existing = parse_event_datetime_tr(existing_date)
    dt_incoming = parse_event_datetime_tr(incoming_date)

    seq_ratio, token_overlap = calculate_title_similarity(
        existing.get("title"), incoming.get("title")
    )

    if dt_existing is not None and dt_incoming is not None:
        if abs((dt_existing.date() - dt_incoming.date()).days) > max_day_diff:
            return False, seq_ratio, token_overlap
        matched = (
            seq_ratio >= TITLE_SIMILARITY_THRESHOLD
            or token_overlap >= TOKEN_OVERLAP_THRESHOLD
        )
        return matched, seq_ratio, token_overlap

    # Biri tarihli diğeri tarihsizse (ör. "Yakında" teaser postu) daha sıkı başlık eşiği uygula.
    if dt_existing is None and dt_incoming is not None:
        matched = (
            seq_ratio >= STRICT_TITLE_SIMILARITY_THRESHOLD
            or token_overlap >= STRICT_TOKEN_OVERLAP_THRESHOLD
        )
        return matched, seq_ratio, token_overlap

    if dt_incoming is None:
        matched = (
            seq_ratio >= TITLE_SIMILARITY_THRESHOLD
            or token_overlap >= TOKEN_OVERLAP_THRESHOLD
        )
        return matched, seq_ratio, token_overlap

    return False, seq_ratio, token_overlap


def find_similar_event(
    club_id: str,
    title: str | None,
    event_date: str | None,
    *,
    exclude_post_id: str | None = None,
    exclude_event_id: str | None = None,
    existing_club_events: list[dict[str, Any]] | None = None,
) -> dict[str, Any] | None:
    """
    Aynı `club_id` altında benzer başlığa ve (±1 gün) tarihe sahip mevcut bir etkinliği arar.
    Eşleşme bulunursa en yüksek benzerlik skoruna sahip mevcut kaydı döndürür.
    """
    if not club_id or not normalize_title(title):
        return None

    candidates = (
        existing_club_events
        if existing_club_events is not None
        else get_events_by_club(club_id)
    )
    if not candidates:
        return None

    incoming_probe = {
        "club_id": club_id,
        "title": title,
        "event_date": event_date,
    }

    best_match: dict[str, Any] | None = None
    best_score = -1.0

    for candidate in candidates:
        if exclude_post_id and str(candidate.get("post_id") or "") == str(exclude_post_id):
            continue
        if exclude_event_id and str(candidate.get("id") or "") == str(exclude_event_id):
            continue

        matched, seq_ratio, token_overlap = events_match_as_duplicate(
            candidate, incoming_probe
        )
        if not matched:
            continue

        score = max(seq_ratio, token_overlap)
        # Aynı gün eşleşmesini ±1 gün eşleşmesine göre hafifçe öne al.
        dt_cand = parse_event_datetime_tr(candidate.get("event_date"))
        dt_inc = parse_event_datetime_tr(event_date)
        if dt_cand is not None and dt_inc is not None and dt_cand.date() == dt_inc.date():
            score += 0.05

        if score > best_score:
            best_score = score
            best_match = candidate

    return best_match


def _is_non_empty(value: Any) -> bool:
    if value is None:
        return False
    if isinstance(value, str):
        return bool(value.strip())
    return True


def build_merge_updates(
    existing: dict[str, Any], incoming: dict[str, Any]
) -> dict[str, Any]:
    """
    Mükerrer eşleşen yeni gönderiden mevcut kayda aktarılacak güncelleme alanlarını hesaplar:
    - `location`, `registration_url`, `image_url` mevcut kayıtta boş ve yeni postta doluysa yaz.
    - Mevcut kaydın `event_date` değeri yoksa veya saati 00:00 (belirsiz) ise ve yeni postta
      net bir saat varsa `event_date`'i güncelle.
    - Yeni postun `description` metni mevcut kayıttan daha detaylı/uzunsa güncelle.
    """
    updates: dict[str, Any] = {}

    for field in ("location", "registration_url", "image_url"):
        if not _is_non_empty(existing.get(field)) and _is_non_empty(incoming.get(field)):
            val = incoming[field]
            updates[field] = val.strip() if isinstance(val, str) else val

    existing_date = existing.get("event_date")
    incoming_date = incoming.get("event_date")
    if _is_non_empty(incoming_date):
        existing_dt = parse_event_datetime_tr(existing_date)
        if existing_dt is None:
            updates["event_date"] = incoming_date
        elif not has_specific_time(existing_date) and has_specific_time(incoming_date):
            updates["event_date"] = incoming_date

    existing_desc = (existing.get("description") or "").strip()
    incoming_desc = (incoming.get("description") or "").strip()
    if incoming_desc and len(incoming_desc) > len(existing_desc):
        updates["description"] = incoming_desc

    return updates


def update_event(event_id: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    """Belirli bir `events.id` kaydını verilen alanlarla günceller."""
    if not event_id:
        raise ValueError("Güncellenecek etkinlik için 'event_id' zorunludur.")
    if not updates:
        return None

    client = get_supabase_client()
    response = (
        client.table("events")
        .update(updates)
        .eq("id", event_id)
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else None


def merge_event(
    existing_event: dict[str, Any], incoming_event_data: dict[str, Any]
) -> tuple[dict[str, Any], dict[str, Any]]:
    """
    Mevcut etkinliği yeni gelen mükerrer gönderiyle birleştirir.
    Dönüş: (güncel_kayıt, güncellenen_alanlar_sözlüğü)
    """
    updates = build_merge_updates(existing_event, incoming_event_data)
    if not updates:
        return existing_event, {}

    event_id = str(existing_event["id"])
    updated = update_event(event_id, updates)
    merged_record = updated if updated is not None else {**existing_event, **updates}
    return merged_record, updates


def delete_events(event_ids: list[str]) -> int:
    """Verilen `id` listesindeki etkinlik kayıtlarını `events` tablosundan siler."""
    cleaned_ids = [str(eid).strip() for eid in event_ids if eid]
    if not cleaned_ids:
        return 0

    client = get_supabase_client()
    deleted_count = 0
    chunk_size = 100

    for i in range(0, len(cleaned_ids), chunk_size):
        chunk = cleaned_ids[i : i + chunk_size]
        response = client.table("events").delete().in_("id", chunk).execute()
        deleted_count += len(response.data or [])

    return deleted_count


def save_event(event_data: dict[str, Any]) -> dict[str, Any] | None:
    """Etkinlik kaydını `events` tablosuna `post_id` üzerinden upsert eder."""
    if not event_data.get("post_id"):
        raise ValueError("Kaydedilecek etkinlik verisinde 'post_id' alanı zorunludur.")

    client = get_supabase_client()
    response = (
        client.table("events")
        .upsert(event_data, on_conflict="post_id")
        .execute()
    )
    rows = response.data or []
    return rows[0] if rows else None
