from datetime import UTC, datetime
from os import environ
from tomllib import loads as toml_load

with open(environ["APP_CONFIG"]) as c:
    CONFIG = toml_load(c.read())

# fail at startup instead of silently showing no confetti on the displays
for celebration in CONFIG.get("celebrations", []):
    try:
        # 2000 is a leap year, so 02-29 is accepted
        datetime.strptime(f"2000-{celebration}", "%Y-%m-%d")
    except (TypeError, ValueError):
        raise ValueError(f"celebrations: {celebration!r} is not a MM-DD date")

# this is used by the clients to determine if the display has to be
# refreshed
APP_STARTUP = int(datetime.now(UTC).timestamp())
