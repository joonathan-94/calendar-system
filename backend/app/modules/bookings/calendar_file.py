"""Archivo `.ics` de una reserva (RF-27, RFC 5545). Nunca incluye campos extra (docs/04 §6)."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime

MAX_LINE_BYTES = 75
ESCAPES = str.maketrans({"\\": "\\\\", ";": "\\;", ",": "\\,", "\n": "\\n", "\r": None})


@dataclass(frozen=True)
class CalendarEntry:
    id: uuid.UUID
    version: int
    company: str
    subject: str
    place: str
    start_at: datetime
    end_at: datetime
    cancelled: bool


def _instant(value: datetime) -> str:
    return value.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")


def _fold(line: str) -> str:
    """Parte las líneas largas, que se miden en bytes, sin cortar un carácter."""
    parts, size = [""], 0
    for character in line:
        length = len(character.encode())
        if size + length > MAX_LINE_BYTES:
            parts.append("")
            # La continuación comienza con un espacio, que también cuenta.
            size = 1
        parts[-1] += character
        size += length
    return "\r\n ".join(parts)


def build_ics(entry: CalendarEntry, now: datetime) -> str:
    def text(value: str) -> str:
        return value.translate(ESCAPES)

    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Calendar System//Reservas//ES",
        "CALSCALE:GREGORIAN",
        "BEGIN:VEVENT",
        f"UID:{entry.id}",
        f"SEQUENCE:{entry.version}",
        f"DTSTAMP:{_instant(now)}",
        f"DTSTART:{_instant(entry.start_at)}",
        f"DTEND:{_instant(entry.end_at)}",
        f"SUMMARY:{text(entry.subject)} · {text(entry.company)}",
        f"LOCATION:{text(entry.place)}",
        f"STATUS:{'CANCELLED' if entry.cancelled else 'CONFIRMED'}",
        "END:VEVENT",
        "END:VCALENDAR",
    ]
    return "".join(f"{_fold(line)}\r\n" for line in lines)
