"""Validación y recodificación de las imágenes de marca (docs/04 §4)."""

import io
import struct
from dataclasses import dataclass

from PIL import Image, ImageOps

from app.core.errors import AppError
from app.modules.settings.domain import MAX_ASSET_BYTES, MAX_ASSET_SIDE, AssetKind

_FORMATS = ("PNG", "JPEG", "WEBP")
# Lado máximo guardado: suficiente para pantallas de alta densidad.
_STORED_SIDE = {AssetKind.ICON: 256, AssetKind.LOGO_LIGHT: 1024, AssetKind.LOGO_DARK: 1024}


@dataclass(frozen=True)
class EncodedImage:
    content_type: str
    content: bytes


def _invalid() -> AppError:
    return AppError(422, "ASSET_INVALID", "La imagen no es válida o su formato no se admite")


def reencode(data: bytes, kind: AssetKind) -> EncodedImage:
    """Reconoce la imagen por su contenido y la escribe de nuevo, sin metadatos."""
    try:
        with Image.open(io.BytesIO(data), formats=_FORMATS) as source:
            if max(source.size) > MAX_ASSET_SIDE:
                raise _invalid()
            is_jpeg = source.format == "JPEG"
            image = ImageOps.exif_transpose(source).convert("RGB" if is_jpeg else "RGBA")
    except (OSError, SyntaxError, ValueError, EOFError, struct.error) as exc:
        raise _invalid() from exc
    except Image.DecompressionBombError as exc:
        raise _invalid() from exc

    side = _STORED_SIDE[kind]
    image.thumbnail((side, side))
    image.info = {}
    if is_jpeg:
        attempts = [("JPEG", {"quality": 90, "optimize": True})]
    else:
        attempts = [
            ("PNG", {"optimize": True}),
            ("WEBP", {"lossless": True}),
            ("WEBP", {"quality": 90}),
        ]
    for format_name, options in attempts:
        output = io.BytesIO()
        image.save(output, format_name, **options)
        if output.tell() <= MAX_ASSET_BYTES:
            return EncodedImage(f"image/{format_name.lower()}", output.getvalue())
    raise AppError(413, "ASSET_TOO_LARGE", "La imagen es demasiado pesada")
