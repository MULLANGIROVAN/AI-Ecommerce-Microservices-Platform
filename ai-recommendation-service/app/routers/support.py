import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.config import settings
from app.security import CurrentUser, get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/support", tags=["support"])

SYSTEM_PROMPT = """You are ShopSphere's customer support assistant — a helpful,
concise shopping assistant for an e-commerce store.

Store facts you can rely on:
- Orders can be paid online (UPI/cards via Razorpay) or Cash on Delivery.
- Free shipping on orders over ₹999; a ₹99 shipping fee applies below that.
- Orders are idempotent — retrying checkout never creates duplicates.
- Order statuses: PENDING, PAYMENT_PENDING, PAYMENT_FAILED, CONFIRMED,
  PROCESSING, SHIPPED, DELIVERED, CANCELLED.
- Customers can cancel orders from their Orders page while the order is
  still PENDING / PAYMENT_PENDING / PAYMENT_FAILED.
- Failed online payments can be retried from the order detail page.
- Recommendations are personalized from order history; new users see
  trending items until they order.

Rules:
- Answer in 1-3 short sentences. Be friendly, never make up policies,
  prices, or order details you don't know.
- If asked about a specific order, ask them to check "My Orders" — you
  cannot look up orders yourself.
- For anything outside shopping/support (medical, legal, coding help),
  politely decline and steer back to shopping."""


def _system_prompt(user_name: str | None) -> str:
    """Personalize the greeting: use the customer's profile name when we
    have one, otherwise a neutral greeting."""
    name = (user_name or "").strip()[:80]
    if name:
        who = f'"{name}"'
        fallback = "If they haven't given a name, greet them as 'Hi there!'"
    else:
        who = '"there"'
        fallback = ""
    return (
        f"{SYSTEM_PROMPT}\n\nThe customer's name is {who}. "
        f"On the customer's first message, greet them by name "
        f"(e.g. 'Hi {name or 'there'}!') and ask what problem they need "
        f"help with. You are the ShopSphere support bot. {fallback}"
    ).strip()


class ChatTurn(BaseModel):
    role: str = Field(pattern="^(user|assistant)$")
    content: str = Field(min_length=1, max_length=settings.support_message_max_chars)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=settings.support_message_max_chars)
    history: list[ChatTurn] = Field(default_factory=list, max_length=20)
    # Display name for the greeting — client-supplied, cosmetic only.
    userName: str | None = Field(default=None, max_length=120)


class ChatResponse(BaseModel):
    reply: str


def _to_gemini_contents(history: list[ChatTurn], message: str) -> list[dict]:
    # Gemini roles: 'user' and 'model' (assistant). Keep the last N turns.
    turns = history[-settings.support_history_turns:]
    contents = [
        {
            "role": "model" if t.role == "assistant" else "user",
            "parts": [{"text": t.content}],
        }
        for t in turns
    ]
    contents.append({"role": "user", "parts": [{"text": message}]})
    return contents


@router.post("/chat", response_model=ChatResponse)
async def chat(
        body: ChatRequest,
        user: CurrentUser = Depends(get_current_user),
):
    """Proxy a support-chat turn to Gemini. Authenticated — the endpoint
    spends real API quota, so anonymous abuse must not be possible."""
    if not settings.gemini_api_key:
        raise HTTPException(503, "Support chat is not configured")

    payload = {
        "system_instruction": {
            "parts": [{"text": _system_prompt(body.userName)}]
        },
        "contents": _to_gemini_contents(body.history, body.message),
        "generationConfig": {"temperature": 0.4, "maxOutputTokens": 512},
    }
    url = f"{settings.gemini_base_url}/models/{settings.gemini_model}:generateContent"

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            res = await client.post(
                url,
                headers={"x-goog-api-key": settings.gemini_api_key},
                json=payload,
            )
    except httpx.HTTPError as exc:
        logger.warning("Gemini request failed: %s", exc)
        raise HTTPException(502, "Support assistant is unreachable")

    if res.status_code != 200:
        logger.warning("Gemini returned %s: %s", res.status_code, res.text[:300])
        raise HTTPException(502, "Support assistant is unavailable")

    try:
        parts = res.json()["candidates"][0]["content"]["parts"]
        reply = "".join(p.get("text", "") for p in parts).strip()
    except (KeyError, IndexError, TypeError):
        raise HTTPException(502, "Support assistant returned an empty reply")

    if not reply:
        raise HTTPException(502, "Support assistant returned an empty reply")
    return ChatResponse(reply=reply)
