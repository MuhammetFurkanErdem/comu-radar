"""Apify üzerinden Instagram kulüp gönderilerini çeken scraper modülü."""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlparse

from apify_client import ApifyClient

ACTOR_ID = "apify/instagram-post-scraper"
DEFAULT_MAX_POSTS_PER_CLUB = 2
DEFAULT_POSTS_NEWER_THAN = "2 days"


def normalize_handle(handle: str | None) -> str:
    """Instagram kullanıcı adını (URL veya @ önekli olsa dahi) temizler."""
    if not handle:
        return ""

    cleaned = handle.strip()
    if cleaned.startswith(("http://", "https://")):
        parsed = urlparse(cleaned)
        path_parts = [part for part in parsed.path.split("/") if part]
        cleaned = path_parts[0] if path_parts else ""

    return cleaned.lstrip("@").strip().lower()


def _normalize_timestamp(value: Any) -> str | None:
    """Apify timestamp değerini ISO 8601 string formatına dönüştürür."""
    if value is None:
        return None

    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, tz=timezone.utc).isoformat()

    if isinstance(value, str):
        cleaned = value.strip()
        return cleaned or None

    return None


def _resolve_owner_username(
    item: dict[str, Any], target_handle_set: set[str]
) -> str:
    """Postun hangi hedef kulübe ait olduğunu belirler (collab post desteği dahil)."""
    owner = normalize_handle(item.get("ownerUsername"))
    if owner in target_handle_set:
        return owner

    # Collab gönderilerde gönderi sahibi başka bir hesap olabilir;
    # bu durumda taranan profil URL'sinden (inputUrl) veya coauthor bilgisinden eşleştir.
    input_handle = normalize_handle(item.get("inputUrl"))
    if input_handle in target_handle_set:
        return input_handle

    coauthors = item.get("coauthorProducers") or []
    if isinstance(coauthors, list):
        for coauthor in coauthors:
            if isinstance(coauthor, dict):
                co_handle = normalize_handle(coauthor.get("username"))
                if co_handle in target_handle_set:
                    return co_handle

    return owner or input_handle


def _extract_image_url(item: dict[str, Any]) -> str | None:
    """Gönderinin ana görsel URL'sini çıkarır."""
    display_url = item.get("displayUrl")
    if isinstance(display_url, str) and display_url.strip():
        return display_url.strip()

    images = item.get("images")
    if isinstance(images, list):
        for img in images:
            if isinstance(img, str) and img.strip():
                return img.strip()

    return None


def scrape_club_posts(
    instagram_handles: list[str],
    max_posts_per_club: int | None = None,
    posts_newer_than: str | None = None,
) -> list[dict[str, Any]]:
    """
    Verilen Instagram kullanıcı adları için `apify/instagram-post-scraper` aktörünü
    çalıştırır ve normalize edilmiş gönderi listesini döndürür.
    """
    apify_token = os.getenv("APIFY_API_TOKEN", "").strip()
    if not apify_token:
        raise ValueError("APIFY_API_TOKEN ortam değişkeni tanımlı olmalıdır.")

    if max_posts_per_club is None:
        env_limit = os.getenv("MAX_POSTS_PER_CLUB", str(DEFAULT_MAX_POSTS_PER_CLUB))
        try:
            max_posts_per_club = max(1, int(env_limit))
        except ValueError:
            max_posts_per_club = DEFAULT_MAX_POSTS_PER_CLUB

    if posts_newer_than is None:
        posts_newer_than = os.getenv("POSTS_NEWER_THAN", DEFAULT_POSTS_NEWER_THAN)
    posts_newer_than = posts_newer_than.strip().strip('"').strip("'") or DEFAULT_POSTS_NEWER_THAN

    # Kullanıcı adlarını normalize et ve sırayı koruyarak tekilleştir.
    cleaned_handles: list[str] = []
    seen_handles: set[str] = set()
    for raw_handle in instagram_handles:
        handle = normalize_handle(raw_handle)
        if handle and handle not in seen_handles:
            cleaned_handles.append(handle)
            seen_handles.add(handle)

    if not cleaned_handles:
        return []

    client = ApifyClient(apify_token)
    run_input: dict[str, Any] = {
        "username": cleaned_handles,
        "resultsLimit": max_posts_per_club,
        "onlyPostsNewerThan": posts_newer_than,
    }

    run = client.actor(ACTOR_ID).call(run_input=run_input)
    dataset_id = (
        run.get("defaultDatasetId")
        if isinstance(run, dict)
        else getattr(run, "default_dataset_id", None)
    )
    if not dataset_id:
        raise RuntimeError(
            "Apify aktörü tamamlandı ancak geçerli bir dataset ID döndürmedi."
        )
    normalized_posts: list[dict[str, Any]] = []

    for item in client.dataset(dataset_id).iterate_items():
        if not isinstance(item, dict):
            continue

        short_code = item.get("shortCode")
        raw_id = item.get("id")
        post_id = str(short_code or raw_id or "").strip()

        if not post_id:
            error_msg = item.get("errorDescription") or item.get("error")
            if error_msg:
                source = item.get("username") or item.get("inputUrl") or "bilinmeyen hesap"
                print(f"[UYARI] Apify tarama uyarısı ({source}): {error_msg}")
            continue

        post_url = item.get("url")
        if not post_url and short_code:
            post_url = f"https://www.instagram.com/p/{short_code}/"

        caption = (item.get("caption") or "").strip()
        image_url = _extract_image_url(item)
        posted_at = _normalize_timestamp(item.get("timestamp"))
        owner_username = _resolve_owner_username(item, seen_handles)

        normalized_posts.append(
            {
                "post_id": post_id,
                "post_url": post_url,
                "caption": caption,
                "image_url": image_url,
                "posted_at": posted_at,
                "owner_username": owner_username,
            }
        )

    return normalized_posts
