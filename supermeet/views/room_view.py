from flask import abort, render_template, request

from .. import APP_STARTUP, CONFIG
from ..web import app


@app.route("/room/<room_id>/")
def room_view(room_id):
    room_type = None
    if room_id in CONFIG["rooms"]["google"]:
        room_type = "google"
    elif room_id in CONFIG["rooms"]["anny"]:
        room_type = "anny"

    if not room_type:
        abort(404)

    # Opt-in, for the meeting room tablets which run meetingtablet-ledbridge.
    # Other devices have no bridge, and desktop browsers ask for permission
    # to access the local network when a public site requests 127.0.0.1.
    led_enabled = request.args.get("led") == "1"

    return render_template(
        "room_view.html",
        app_startup=APP_STARTUP,
        led_enabled=led_enabled,
        room=CONFIG["rooms"][room_type][room_id],
        room_id=room_id,
        room_type=room_type,
    )
