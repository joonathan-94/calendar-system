"""TC-BRAND: marca de la empresa (RF-28, DR-47)."""

import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from app.main import create_app
from app.modules.settings.domain import MAX_ASSET_BYTES
from tests.conftest import make_settings
from tests.test_auth import Api

PUBLIC = "/api/v1/branding"
URL = "/api/v1/settings/branding"
LOGO = f"{URL}/assets/logo_light"
BASE = {
    "name": "Empresa Ficticia",
    "accent_color": None,
    "default_theme": "system",
    "login_message": None,
    "logo_light_url": None,
    "logo_dark_url": None,
    "icon_url": None,
}


def picture(format_name: str = "PNG", size: tuple[int, int] = (40, 20), **options: object) -> bytes:
    output = io.BytesIO()
    Image.new("RGB", size, "#336699").save(output, format_name, **options)
    return output.getvalue()


def test_public_branding_needs_no_session_and_exposes_nothing_else(api: Api) -> None:
    assert api().get(PUBLIC).json() == BASE


def test_update_is_partial_and_normalized(admin: TestClient, api: Api) -> None:
    first = admin.patch(
        URL, json={"accent_color": "#AABBCC", "default_theme": "dark", "login_message": " Hola "}
    )
    assert first.status_code == 200
    second = admin.patch(URL, json={"show_logo_on_display": False}).json()

    expected = {
        **BASE,
        "accent_color": "#aabbcc",
        "default_theme": "dark",
        "login_message": "Hola",
    }
    assert second == {**expected, "show_logo_on_display": False}
    assert admin.get(URL).json() == second
    assert api().get(PUBLIC).json() == expected
    assert admin.patch(URL, json={"login_message": " "}).json()["login_message"] is None


@pytest.mark.parametrize(
    "body",
    [
        {"accent_color": "red"},
        {"accent_color": "#12345"},
        {"accent_color": "#123456;x"},
        {"default_theme": None},
        {"login_message": "x" * 161},
        {"name": "Otra"},
    ],
)
def test_invalid_values_are_rejected(admin: TestClient, body: dict[str, object]) -> None:
    assert admin.patch(URL, json=body).json()["code"] == "VALIDATION_ERROR"


@pytest.mark.parametrize(
    ("format_name", "stored"), [("PNG", "png"), ("JPEG", "jpeg"), ("WEBP", "png")]
)
def test_images_are_reencoded_and_cached_by_content(
    admin: TestClient,
    api: Api,
    format_name: str,
    stored: str,
) -> None:
    exif = Image.Exif()
    exif[0x010E] = "dato privado"
    original = picture(format_name, exif=exif)
    assert b"dato privado" in original

    url = admin.put(LOGO, content=original).json()["logo_light_url"]
    response = api().get(url)

    assert response.headers["content-type"] == f"image/{stored}"
    assert "immutable" in response.headers["cache-control"]
    assert b"dato privado" not in response.content
    with Image.open(io.BytesIO(response.content)) as image:
        assert image.size == (40, 20)
    assert api().get(url.split("?")[0]).headers["cache-control"] == "no-cache"


def test_transparency_is_kept_and_large_icons_are_reduced(admin: TestClient, api: Api) -> None:
    output = io.BytesIO()
    Image.new("RGBA", (1000, 500), (0, 0, 0, 0)).save(output, "PNG")

    url = admin.put(f"{URL}/assets/icon", content=output.getvalue()).json()["icon_url"]

    with Image.open(io.BytesIO(api().get(url).content)) as image:
        assert image.size == (256, 128)
        assert image.getpixel((0, 0)) == (0, 0, 0, 0)


@pytest.mark.parametrize(
    "data",
    [
        b"",
        b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>",
        b"<html></html>",
        picture("GIF"),
        picture()[:60],
        picture("PNG", (2049, 1)),
    ],
    ids=["vacía", "svg", "html", "gif", "dañada", "dimensiones"],
)
def test_invalid_images_are_rejected(admin: TestClient, data: bytes) -> None:
    response = admin.put(LOGO, content=data, headers={"Content-Type": "image/png"})

    assert response.status_code == 422
    assert response.json()["code"] == "ASSET_INVALID"
    assert admin.get(URL).json()["logo_light_url"] is None


def test_heavy_images_are_rejected(admin: TestClient) -> None:
    response = admin.put(LOGO, content=picture() + b"0" * MAX_ASSET_BYTES)

    assert response.status_code == 413
    assert response.json()["code"] == "ASSET_TOO_LARGE"


def test_replace_delete_and_restore(admin: TestClient, api: Api) -> None:
    first = admin.put(LOGO, content=picture()).json()["logo_light_url"]
    second = admin.put(LOGO, content=picture(size=(30, 30))).json()["logo_light_url"]
    assert first != second

    assert admin.delete(LOGO).json()["logo_light_url"] is None
    assert api().get(second).json()["code"] == "NOT_FOUND"
    assert api().get(f"{PUBLIC}/assets/otro").json()["code"] == "VALIDATION_ERROR"

    admin.put(LOGO, content=picture())
    admin.patch(URL, json={"accent_color": "#aabbcc", "show_logo_on_display": False})
    assert admin.delete(URL).json() == {**BASE, "show_logo_on_display": True}


def test_instance_without_company_uses_the_base_look(
    engine: object, test_database_url: str
) -> None:
    with TestClient(create_app(make_settings(database_url=test_database_url))) as client:
        assert client.get(PUBLIC).json() == {**BASE, "name": None}
