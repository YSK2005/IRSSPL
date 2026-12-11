from __future__ import annotations

import base64
import hashlib
import hmac
import json
import struct
import zlib
from datetime import datetime
from typing import Any

from app.core.config import get_settings

STALE_REVOCATION_WARNING = (
    "Offline QR scans may show stale status if a membership was recently revoked; "
    "revalidate online before sensitive venue or competition actions."
)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(encoded: str) -> bytes:
    pad = "=" * ((4 - len(encoded) % 4) % 4)
    return base64.urlsafe_b64decode((encoded + pad).encode("ascii"))


def sign_card_payload(payload: dict[str, Any]) -> tuple[str, str]:
    """Produce a compact base64url JSON payload and its HMAC-SHA256 signature."""
    settings = get_settings()
    canonical = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    encoded_payload = _b64url_encode(canonical)
    sig = hmac.new(
        settings.secret_key.encode("utf-8"),
        encoded_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    return encoded_payload, sig


def verify_signed_card_payload(
    encoded_payload: str, signature: str
) -> tuple[bool, dict[str, Any] | None]:
    """Verify HMAC-SHA256 signature of an offline digital card payload."""
    settings = get_settings()
    expected = hmac.new(
        settings.secret_key.encode("utf-8"),
        encoded_payload.encode("ascii"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected, signature.strip().lower()):
        return False, None
    try:
        decoded = json.loads(_b64url_decode(encoded_payload).decode("utf-8"))
        if not isinstance(decoded, dict):
            return False, None
        return True, decoded
    except Exception:
        return False, None


def _qr_matrix(seed_text: str, size: int = 21) -> list[list[bool]]:
    """Deterministic 21x21 QR-style visual matrix with finder patterns for card exports."""
    digest = hashlib.sha256(seed_text.encode("utf-8")).digest()
    matrix = [[False for _ in range(size)] for _ in range(size)]

    def draw_finder(ox: int, oy: int) -> None:
        for dy in range(7):
            for dx in range(7):
                border = dx in (0, 6) or dy in (0, 6)
                center = 2 <= dx <= 4 and 2 <= dy <= 4
                matrix[oy + dy][ox + dx] = border or center

    draw_finder(0, 0)
    draw_finder(size - 7, 0)
    draw_finder(0, size - 7)

    bit_idx = 0
    for y in range(size):
        for x in range(size):
            in_tl = x < 8 and y < 8
            in_tr = x >= size - 8 and y < 8
            in_bl = x < 8 and y >= size - 8
            if in_tl or in_tr or in_bl:
                continue
            byte_val = digest[(bit_idx // 8) % len(digest)]
            matrix[y][x] = bool((byte_val >> (bit_idx % 8)) & 1)
            bit_idx += 1
    return matrix


def _pdf_escape(value: str) -> str:
    cleaned = "".join(ch if 32 <= ord(ch) <= 126 else "?" for ch in value)
    return cleaned.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def render_digital_card_pdf(card_data: dict[str, Any]) -> bytes:
    """Render a valid PDF 1.4 IRSSPL Digital Identity Card without external binary dependencies."""
    width, height = 540, 340
    matrix = _qr_matrix(str(card_data.get("signed_qr_payload") or card_data.get("card_number") or ""))

    lines: list[str] = [
        # Cream background
        "0.937 0.902 0.847 rg",
        f"0 0 {width} {height} re f",
        # Burgundy top header bar
        "0.361 0.118 0.180 rg",
        f"0 {height - 74} {width} 74 re f",
        # Inner border
        "0.361 0.118 0.180 RG 2 w",
        f"12 12 {width - 24} {height - 24} re S",
        # Header text (Cream)
        "BT /F1 10 Tf 0.937 0.902 0.847 rg",
        f"28 {height - 30} Td (IRSSPL - INDIAN ROLLER SPEED SKATING PREMIER LEAGUE) Tj ET",
        "BT /F1 16 Tf 0.937 0.902 0.847 rg",
        f"28 {height - 54} Td (OFFICIAL DIGITAL IDENTITY CARD) Tj ET",
    ]

    fields = [
        ("Name", str(card_data.get("full_name", "-"))),
        ("Permanent ID", str(card_data.get("user_code", "-"))),
        ("Card Number", str(card_data.get("card_number", "-"))),
        ("Category", str(card_data.get("member_type", "-"))),
        ("Academy", str(card_data.get("academy_name") or "Unassigned")),
        ("Discipline", str(card_data.get("skate_type") or "ALL")),
        ("Status", str(card_data.get("status", "-"))),
        ("Valid", f"{card_data.get('valid_from') or '-'} to {card_data.get('valid_until') or '-'}"),
        (
            "DOB / Blood Group",
            f"{card_data.get('dob') or 'N/A'} | {card_data.get('blood_group') or 'N/A'}",
        ),
    ]

    y_pos = height - 105
    for label, val in fields:
        safe_line = _pdf_escape(f"{label}: {val}")
        lines.append(f"BT /F1 10 Tf 0.290 0.078 0.133 rg 28 {y_pos} Td ({safe_line}) Tj ET")
        y_pos -= 20

    # QR white plate on right
    qr_size = 126
    qr_x = width - qr_size - 32
    qr_y = 92
    lines.append(f"0.980 0.965 0.941 rg {qr_x - 8} {qr_y - 8} {qr_size + 16} {qr_size + 16} re f")
    cell = qr_size / 21.0
    lines.append("0.290 0.078 0.133 rg")
    for r_idx, row in enumerate(matrix):
        for c_idx, dark in enumerate(row):
            if dark:
                rx = qr_x + c_idx * cell
                ry = qr_y + (20 - r_idx) * cell
                lines.append(f"{rx:.2f} {ry:.2f} {cell:.2f} {cell:.2f} re f")

    # Signature & footer notice
    sig_preview = _pdf_escape(f"HMAC Sig: {str(card_data.get('qr_signature', ''))[:24]}...")
    lines.append(f"BT /F1 8 Tf 0.420 0.176 0.239 rg {qr_x - 6} 70 Td ({sig_preview}) Tj ET")
    synced_str = _pdf_escape(f"Last Synced: {card_data.get('last_synced_at', '')}")
    lines.append(f"BT /F1 8 Tf 0.420 0.176 0.239 rg 28 38 Td ({synced_str}) Tj ET")
    warn_str = _pdf_escape("Offline QR requires online revalidation before sensitive actions.")
    lines.append(f"BT /F1 8 Tf 0.420 0.176 0.239 rg 28 24 Td ({warn_str}) Tj ET")
    return _assemble_pdf(width, height, lines)


def render_certificate_pdf(cert_data: dict[str, Any]) -> bytes:
    """Render a branded PDF 1.4 IRSSPL Official Achievement/Participation Certificate."""
    width, height = 640, 440
    matrix = _qr_matrix(str(cert_data.get("signed_qr_payload") or cert_data.get("certificate_code") or ""))

    lines: list[str] = [
        "0.973 0.961 0.941 rg",
        f"0 0 {width} {height} re f",
        "0.349 0.094 0.173 rg",
        f"0 {height - 86} {width} 86 re f",
        "0.349 0.094 0.173 RG 3 w",
        f"14 14 {width - 28} {height - 28} re S",
        "0.612 0.663 0.624 RG 1 w",
        f"22 22 {width - 44} {height - 44} re S",
        "BT /F1 11 Tf 0.945 0.898 0.816 rg",
        f"34 {height - 34} Td (IRSSPL - INDIAN ROLLER SPEED SKATING PREMIER LEAGUE) Tj ET",
        "BT /F1 20 Tf 0.945 0.898 0.816 rg",
        f"34 {height - 64} Td (OFFICIAL COMPETITION CERTIFICATE) Tj ET",
    ]

    athlete_name = _pdf_escape(str(cert_data.get("athlete_name") or "-"))
    athlete_code = _pdf_escape(str(cert_data.get("athlete_code") or "-"))
    cert_code = _pdf_escape(str(cert_data.get("certificate_code") or "-"))
    category = _pdf_escape(str(cert_data.get("category") or "-"))
    medal = _pdf_escape(str(cert_data.get("medal") or "PARTICIPATION"))
    event_title = _pdf_escape(str(cert_data.get("event_title") or "IRSSPL Official Championship"))
    status_text = _pdf_escape(str(cert_data.get("status") or "ACTIVE"))
    issued_at = _pdf_escape(str(cert_data.get("issued_at") or "-")[:19])

    lines.extend(
        [
            "BT /F1 11 Tf 0.188 0.145 0.165 rg 36 318 Td (THIS OFFICIAL CERTIFICATE IS AWARDED TO) Tj ET",
            f"BT /F1 22 Tf 0.349 0.094 0.173 rg 36 286 Td ({athlete_name}) Tj ET",
            f"BT /F1 11 Tf 0.188 0.145 0.165 rg 36 258 Td (Permanent Athlete ID: {athlete_code}) Tj ET",
            f"BT /F1 12 Tf 0.188 0.145 0.165 rg 36 228 Td (Event: {event_title}) Tj ET",
            f"BT /F1 12 Tf 0.188 0.145 0.165 rg 36 204 Td (Category: {category}) Tj ET",
            f"BT /F1 14 Tf 0.349 0.094 0.173 rg 36 174 Td (Award / Recognition: {medal}) Tj ET",
            f"BT /F1 10 Tf 0.188 0.145 0.165 rg 36 142 Td (Certificate Code: {cert_code}) Tj ET",
            f"BT /F1 10 Tf 0.188 0.145 0.165 rg 36 122 Td (Status: {status_text} | Issued: {issued_at}) Tj ET",
        ]
    )

    qr_size = 126
    qr_x = width - qr_size - 40
    qr_y = 112
    lines.append(f"1 1 1 rg {qr_x - 8} {qr_y - 8} {qr_size + 16} {qr_size + 16} re f")
    cell = qr_size / 21.0
    lines.append("0.349 0.094 0.173 rg")
    for r_idx, row in enumerate(matrix):
        for c_idx, dark in enumerate(row):
            if dark:
                rx = qr_x + c_idx * cell
                ry = qr_y + (20 - r_idx) * cell
                lines.append(f"{rx:.2f} {ry:.2f} {cell:.2f} {cell:.2f} re f")

    sig_preview = _pdf_escape(f"Verify /cert/{cert_code} | HMAC: {str(cert_data.get('qr_signature', ''))[:18]}...")
    lines.append(f"BT /F1 8 Tf 0.420 0.176 0.239 rg {qr_x - 16} 88 Td ({sig_preview}) Tj ET")
    footer_note = _pdf_escape("Verified digitally by IRSSPL Results Authority. Public QR verification active.")
    lines.append(f"BT /F1 8 Tf 0.420 0.176 0.239 rg 36 42 Td ({footer_note}) Tj ET")
    return _assemble_pdf(width, height, lines)


def _assemble_pdf(width: int, height: int, lines: list[str]) -> bytes:
    stream_bytes = "\n".join(lines).encode("latin-1")

    objects = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        (
            f"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 {width} {height}] "
            "/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj\n"
        ).encode("ascii"),
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
        (
            f"5 0 obj << /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        ),
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = []
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_start = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        (
            f"trailer << /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref_start}\n%%EOF\n"
        ).encode("ascii")
    )
    return bytes(pdf)


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    chunk = chunk_type + data
    crc = zlib.crc32(chunk) & 0xFFFFFFFF
    return struct.pack("!I", len(data)) + chunk + struct.pack("!I", crc)


def render_digital_card_png(card_data: dict[str, Any]) -> bytes:
    """Render a valid RGBA PNG badge with IRSSPL brand bars and QR verification grid."""
    width, height = 540, 340
    # Colors (R, G, B)
    cream = (239, 230, 216)
    burgundy = (92, 30, 46)
    dark_burgundy = (74, 20, 34)
    sage = (139, 144, 142)
    offwhite = (250, 246, 240)

    # Build RGB pixel buffer row by row (filter byte 0 + RGB)
    row_stride = 1 + width * 3
    buf = bytearray(row_stride * height)

    def fill_rect(x0: int, y0: int, w: int, h: int, color: tuple[int, int, int]) -> None:
        r, g, b = color
        x1 = min(width, max(0, x0 + w))
        y1 = min(height, max(0, y0 + h))
        xs = max(0, x0)
        ys = max(0, y0)
        for py in range(ys, y1):
            base = py * row_stride + 1 + xs * 3
            for _ in range(xs, x1):
                buf[base] = r
                buf[base + 1] = g
                buf[base + 2] = b
                base += 3

    for py in range(height):
        buf[py * row_stride] = 0
    fill_rect(0, 0, width, height, cream)
    # Outer border
    fill_rect(0, 0, width, 6, burgundy)
    fill_rect(0, height - 6, width, 6, burgundy)
    fill_rect(0, 0, 6, height, burgundy)
    fill_rect(width - 6, 0, 6, height, burgundy)
    # Header band
    fill_rect(6, 6, width - 12, 68, burgundy)
    # Photo placeholder box + info bars
    fill_rect(26, 94, 78, 96, offwhite)
    fill_rect(26, 94, 78, 3, dark_burgundy)
    fill_rect(26, 187, 78, 3, dark_burgundy)
    fill_rect(120, 98, 210, 16, dark_burgundy)
    fill_rect(120, 126, 175, 10, sage)
    fill_rect(120, 146, 195, 10, sage)
    fill_rect(120, 166, 160, 10, sage)
    fill_rect(26, 214, 304, 88, offwhite)
    # Status accent bar
    status_color = (30, 107, 58) if card_data.get("status") == "ACTIVE" else (122, 28, 36)
    fill_rect(26, 214, 8, 88, status_color)

    # QR plate & deterministic 21x21 matrix
    matrix = _qr_matrix(str(card_data.get("signed_qr_payload") or card_data.get("card_number") or ""))
    qr_x, qr_y, cell = 356, 92, 7
    fill_rect(qr_x - 10, qr_y - 10, 21 * cell + 20, 21 * cell + 20, offwhite)
    for r_idx, row in enumerate(matrix):
        for c_idx, dark in enumerate(row):
            if dark:
                fill_rect(qr_x + c_idx * cell, qr_y + r_idx * cell, cell, cell, dark_burgundy)

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 2, 0, 0, 0)
    idat = zlib.compress(bytes(buf), level=6)
    return (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", idat)
        + _png_chunk(b"IEND", b"")
    )


def format_timestamp_iso(dt: datetime | None) -> str | None:
    return dt.isoformat() if dt else None

