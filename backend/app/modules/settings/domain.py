from zoneinfo import available_timezones


def is_valid_timezone(name: str) -> bool:
    return name in available_timezones()
