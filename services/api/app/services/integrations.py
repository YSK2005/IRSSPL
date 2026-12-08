from __future__ import annotations

import secrets
import smtplib
from email.message import EmailMessage
from typing import Any

import requests

from app.core.config import get_settings


def send_email_message(*, to_email: str, subject: str, body: str) -> dict[str, str]:
    """Dispatch outbound transactional email via SMTP when configured, or sandbox log."""
    settings = get_settings()
    if not settings.smtp_host:
        return {
            "transport": "smtp-sandbox",
            "recipient": to_email,
            "subject": subject,
            "status": "DELIVERED_SANDBOX",
        }

    msg = EmailMessage()
    msg["From"] = settings.smtp_from_email
    msg["To"] = to_email
    msg["Subject"] = subject
    msg.set_content(body)

    with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
        client.ehlo()
        if settings.smtp_port in {587, 25}:
            try:
                client.starttls()
            except Exception:
                pass
        if settings.smtp_username and settings.smtp_password:
            client.login(settings.smtp_username, settings.smtp_password)
        client.send_message(msg)

    return {
        "transport": "smtp-live",
        "recipient": to_email,
        "subject": subject,
        "status": "SENT",
    }


def create_gateway_order(
    *,
    receipt: str,
    amount_minor: int,
    currency: str,
    method: str,
) -> dict[str, Any]:
    """Create Razorpay order when live/test keys exist, else return deterministic UPI sandbox order."""
    settings = get_settings()
    if settings.razorpay_key_id and settings.razorpay_key_secret:
        resp = requests.post(
            "https://api.razorpay.com/v1/orders",
            auth=(settings.razorpay_key_id, settings.razorpay_key_secret),
            json={
                "amount": amount_minor,
                "currency": currency,
                "receipt": receipt,
                "payment_capture": 1,
            },
            timeout=10,
        )
        resp.raise_for_status()
        data = resp.json()
        return {
            "provider": "razorpay",
            "order_id": data.get("id"),
            "key_id": settings.razorpay_key_id,
            "amount_minor": amount_minor,
            "currency": currency,
            "method": method,
        }

    return {
        "provider": "upi-sandbox",
        "order_id": f"order_sandbox_{secrets.token_hex(6)}",
        "upi_uri": f"upi://pay?pa=irsspl@upi&pn=IRSSPL&tr={receipt}&am={amount_minor / 100:.2f}&cu={currency}",
        "amount_minor": amount_minor,
        "currency": currency,
        "method": method,
    }
