"""Gemini (google-genai) ve Pydantic Structured Output ile etkinlik analiz modülü."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

import httpx
from google import genai
from google.genai import errors, types
from pydantic import BaseModel, Field

DEFAULT_MODEL_NAME = "gemini-3.5-flash-lite"
MODEL_NAME = DEFAULT_MODEL_NAME
IMAGE_DOWNLOAD_TIMEOUT = 15.0
TURKEY_TZ = timezone(timedelta(hours=3))
TURKISH_WEEKDAYS = [
    "Pazartesi",
    "Salı",
    "Çarşamba",
    "Perşembe",
    "Cuma",
    "Cumartesi",
    "Pazar",
]

SYSTEM_INSTRUCTION = """\
Sen Çanakkale Onsekiz Mart Üniversitesi (ÇOMÜ) öğrenci kulüplerinin Instagram \
paylaşımlarını analiz eden bir etkinlik tespit asistanısın.

Görevlerin:
1. Paylaşımın görselini (afiş varsa) ve açıklamasını (caption) birlikte incele. \
Tarih, saat, konum veya kayıt linki bazen yalnızca afiş görselinin üzerinde yer alabilir.
2. Paylaşımın gerçek bir etkinlik duyurusu olup olmadığına karar ver (`is_event`):
   - `true` dön: Yaklaşan veya duyurulan etkinlik, seminer, konferans, söyleşi, atölye/workshop, \
eğitim, teknik gezi, gezi, toplantı, tanışma toplantısı, yarışma, hackathon, turnuva, konser, \
film gösterimi veya sosyal sorumluluk etkinliği duyuruları.
   - `false` dön: Milli/dini bayram veya özel gün kutlamaları, anma paylaşımları, \
gerçekleşmiş bir etkinliğin fotoğraf albümü / teşekkür / özet paylaşımları, \
yalnızca kulüp veya komite üye alımı duyuruları, yönetim kurulu tanıtımları, \
mizah/meme paylaşımları veya etkinlik içermeyen genel duyurular.
3. `is_event = true` ise şu alanları doldur:
   - `title`: Etkinliğin kısa, net ve anlaşılır Türkçe başlığı.
   - `description`: Etkinliğin içeriğini, konuşmacısını veya amacını özetleyen 1-2 cümlelik akıcı Türkçe açıklama.
   - `event_date`: ISO 8601 formatında ve Türkiye saat dilimi (+03:00) ile tarih/saat \
(ör. `2026-12-10T18:00:00+03:00`). Afişte veya metinde "Bu Cuma", "Yarın", "Haftaya Salı", \
"Bu akşam" gibi göreceli ifadeler varsa verilen `posted_at` tarihini ve gün bilgisini referans alarak \
gerçek tarihi hesapla. Yalnızca tarih belli olup saat belirtilmemişse saati `00:00:00+03:00` olarak yaz. \
Hiçbir tarih çıkarılamıyorsa `null` dön.
   - `location`: Etkinlik yeri (fakülte, amfi, salon, kampüs, mekan veya Online/Zoom/YouTube vb.). \
Belirtilmemişse `null` dön.
   - `registration_url`: Açıklamada veya afişte açıkça yazılı başvuru/kayıt/form bağlantısı (URL). \
Yalnızca "link bio'da" yazıyor ve açık URL yoksa uydurma, `null` dön.
4. `is_event = false` ise `title`, `description`, `event_date`, `location` ve `registration_url` \
alanlarını `null` dön.
"""


class EventAnalysis(BaseModel):
    """Gemini Structured Output için zorunlu etkinlik analiz şeması."""

    is_event: bool = Field(
        description=(
            "Post bir etkinlik, seminer, atölye, gezi, toplantı veya yarışma duyurusu mu? "
            "Bayram kutlaması, etkinlik sonrası fotoğraf albümü, sadece üye alımı veya alakasız "
            "paylaşımlarsa false dön."
        )
    )
    title: str | None = Field(
        default=None,
        description="Etkinliğin kısa ve net başlığı.",
    )
    description: str | None = Field(
        default=None,
        description="Etkinliğin 1-2 cümlelik Türkçe özeti.",
    )
    event_date: str | None = Field(
        default=None,
        description=(
            "ISO 8601 formatında Türkiye saat dilimi (+03:00) ile tarih ve saat "
            "(ör. 2026-12-10T18:00:00+03:00)."
        ),
    )
    location: str | None = Field(
        default=None,
        description="Etkinlik yeri (fakülte, amfi, salon, online vb.).",
    )
    registration_url: str | None = Field(
        default=None,
        description="Açıklamada veya afişte geçen başvuru/kayıt linki.",
    )


_genai_client: genai.Client | None = None
_using_vertexai: bool = False


def _get_genai_client(force_vertexai: bool | None = None) -> genai.Client:
    """`google-genai` istemcisini başlatır ve önbelleğe alır."""
    global _genai_client, _using_vertexai

    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise ValueError("GEMINI_API_KEY ortam değişkeni tanımlı olmalıdır.")

    env_vertex = os.getenv("GOOGLE_GENAI_USE_VERTEXAI", "").strip().lower() in {
        "1",
        "true",
        "yes",
    }
    target_vertex = env_vertex if force_vertexai is None else force_vertexai

    if _genai_client is not None and _using_vertexai == target_vertex:
        return _genai_client

    if target_vertex:
        _genai_client = genai.Client(vertexai=True, api_key=api_key)
    else:
        _genai_client = genai.Client(api_key=api_key)

    _using_vertexai = target_vertex
    return _genai_client


def _download_image(image_url: str | None) -> tuple[bytes, str] | None:
    """Gönderi görselini indirir; hata olursa None döndürerek metinle devam edilmesini sağlar."""
    if not image_url:
        return None

    try:
        response = httpx.get(
            image_url,
            timeout=IMAGE_DOWNLOAD_TIMEOUT,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0"},
        )
        response.raise_for_status()

        if not response.content:
            return None

        raw_content_type = response.headers.get("content-type", "image/jpeg")
        mime_type = raw_content_type.split(";")[0].strip().lower()
        if not mime_type.startswith("image/"):
            mime_type = "image/jpeg"

        return response.content, mime_type
    except Exception as exc:
        print(f"    [UYARI] Görsel indirilemedi, sadece metin ile analiz edilecek: {exc}")
        return None


def _format_posted_at(posted_at: str | None) -> str:
    """`posted_at` tarihini Türkiye saati (+03:00) ve Türkçe gün adıyla biçimlendirir."""
    if not posted_at:
        return "Bilinmiyor"

    try:
        dt = datetime.fromisoformat(posted_at.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        dt_tr = dt.astimezone(TURKEY_TZ)
        weekday_tr = TURKISH_WEEKDAYS[dt_tr.weekday()]
        return f"{dt_tr.isoformat()} ({weekday_tr})"
    except ValueError:
        return posted_at


def _sanitize_optional_str(value: str | None) -> str | None:
    """Boş veya anlamsız string değerleri None'a dönüştürür."""
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned or cleaned.lower() in {"null", "none", "n/a"}:
        return None
    return cleaned


def _sanitize_event_date(raw_date: str | None) -> str | None:
    """PostgreSQL `timestamptz` ile uyumlu ISO 8601 tarih doğrulaması yapar."""
    cleaned = _sanitize_optional_str(raw_date)
    if not cleaned:
        return None

    try:
        parsed = datetime.fromisoformat(cleaned.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=TURKEY_TZ)
        return parsed.isoformat()
    except ValueError:
        print(
            f"    [UYARI] Gemini geçersiz event_date döndürdü ('{cleaned}'), null olarak kaydedilecek."
        )
        return None


def get_model_name() -> str:
    """Kullanılacak Gemini model adını ortam değişkeninden veya varsayılandan döndürür."""
    return os.getenv("GEMINI_MODEL", DEFAULT_MODEL_NAME).strip() or DEFAULT_MODEL_NAME


def _generate_structured(
    contents: list[object],
) -> types.GenerateContentResponse:
    """Gemini API çağrısını yapar; AQ. Vertex Express anahtarı tespit edilirse otomatik geçiş yapar."""
    model_name = get_model_name()
    config = types.GenerateContentConfig(
        system_instruction=SYSTEM_INSTRUCTION,
        response_mime_type="application/json",
        response_schema=EventAnalysis,
        temperature=0.1,
    )

    client = _get_genai_client()
    try:
        return client.models.generate_content(
            model=model_name,
            contents=contents,
            config=config,
        )
    except errors.APIError as exc:
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        if (
            not _using_vertexai
            and api_key.startswith("AQ.")
            and getattr(exc, "code", None) in {400, 401, 403}
        ):
            print(
                "    [BİLGİ] GEMINI_API_KEY için Vertex AI Express Mode (vertexai=True) ile tekrar deneniyor..."
            )
            vertex_client = _get_genai_client(force_vertexai=True)
            return vertex_client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
        raise


def analyze_post(
    caption: str | None,
    image_url: str | None,
    posted_at: str | None,
    club_name: str | None = None,
) -> EventAnalysis:
    """Instagram gönderisinin görselini ve açıklamasını Gemini 2.5 Flash ile analiz eder."""
    formatted_posted_at = _format_posted_at(posted_at)
    caption_text = (caption or "").strip() or "(Açıklama metni yok)"

    prompt_lines = [
        "Aşağıdaki Instagram paylaşımını analiz et ve yalnızca şemaya uygun JSON döndür.",
    ]
    if club_name:
        prompt_lines.append(f"Kulüp Adı: {club_name}")
    prompt_lines.append(f"Paylaşım Tarihi (posted_at): {formatted_posted_at}")
    prompt_lines.append(f"Paylaşım Açıklaması (caption):\n{caption_text}")

    contents: list[object] = ["\n\n".join(prompt_lines)]

    downloaded = _download_image(image_url)
    if downloaded is not None:
        image_bytes, mime_type = downloaded
        contents.append(types.Part.from_bytes(data=image_bytes, mime_type=mime_type))

    response = _generate_structured(contents)

    parsed = response.parsed
    if isinstance(parsed, EventAnalysis):
        result = parsed
    elif response.text:
        result = EventAnalysis.model_validate_json(response.text)
    else:
        raise RuntimeError("Gemini API boş veya ayrıştırılamayan bir yanıt döndürdü.")

    if not result.is_event:
        return EventAnalysis(is_event=False)

    return EventAnalysis(
        is_event=True,
        title=_sanitize_optional_str(result.title),
        description=_sanitize_optional_str(result.description),
        event_date=_sanitize_event_date(result.event_date),
        location=_sanitize_optional_str(result.location),
        registration_url=_sanitize_optional_str(result.registration_url),
    )
