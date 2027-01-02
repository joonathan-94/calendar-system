from enum import StrEnum
from zoneinfo import available_timezones

MAX_ASSET_BYTES = 512 * 1024
MAX_ASSET_SIDE = 2048
LOGIN_MESSAGE_MAX_LENGTH = 160


class AssetKind(StrEnum):
    LOGO_LIGHT = "logo_light"
    LOGO_DARK = "logo_dark"
    ICON = "icon"


class ThemeChoice(StrEnum):
    SYSTEM = "system"
    LIGHT = "light"
    DARK = "dark"


def is_valid_timezone(name: str) -> bool:
    return name in available_timezones()
