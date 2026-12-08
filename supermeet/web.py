import logging
from os import environ
from os.path import abspath, dirname

import sentry_sdk
from flask import Flask
from sentry_sdk.integrations.flask import FlaskIntegration

from . import CONFIG

FLASK_ROOT = dirname(abspath(__file__))
PROJECT_ROOT = dirname(FLASK_ROOT)

app = Flask("supermeet")
app.secret_key = environ["FLASK_SECRET"]

if environ.get("SENTRY_DSN"):
    sentry_sdk.init(
        dsn=environ["SENTRY_DSN"],
        data_collection={"user_info": True},
        integrations=[FlaskIntegration()],
    )

if not app.debug:
    stream_handler = logging.StreamHandler()
    stream_handler.setLevel(logging.INFO)
    app.logger.addHandler(stream_handler)



@app.context_processor
def inject_celebrations():
    # yearly dates on which snow.js shows confetti
    return {"celebrations": CONFIG.get("celebrations", [])}


from . import views  # noqa: F401
