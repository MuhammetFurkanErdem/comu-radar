"""Supabase veritabanı erişim katmanı."""

from __future__ import annotations

import os
from typing import Any

from supabase import Client, create_client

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
