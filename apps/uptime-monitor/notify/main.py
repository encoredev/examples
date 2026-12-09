"""The notify service: posts to Slack when a site goes down or comes back up.

It subscribes to the monitor service's status-changes topic, which is declared
in Go, and records each alert in Postgres.

GET /notify/alerts  the 50 most recent alerts
"""

import logging
from datetime import datetime

import encore
import httpx
from encore import pubsub
from encore.logs import StructuredLogHandler
from encore.secrets import Secret
from encore.storage import postgres
from fastapi import FastAPI
from pydantic import BaseModel

# Encore provisions the database and applies ./migrations before the service starts.
db = postgres.Database("notify", migrations="./migrations")

# The Slack incoming webhook to post to (https://api.slack.com/messaging/webhooks).
# While it is unset, alerts are only logged.
slack_webhook_url = Secret[str]("SlackWebhookURL")


def webhook() -> str:
    """The webhook URL, or "" if the secret is unset."""
    try:
        return slack_webhook_url.value
    except KeyError:
        # Deployed, an unset secret raises KeyError. Locally it reads as "".
        return ""


logging.basicConfig(level=logging.INFO, handlers=[StructuredLogHandler()])
logger = logging.getLogger(__name__)


class Site(BaseModel):
    id: int
    url: str


class StatusChange(BaseModel):
    site: Site
    up: bool


# Declared by the monitor service, in Go.
status_changes = pubsub.Topic[StatusChange].named("status-changes")


def slack_escape(text: str) -> str:
    """Escapes text for Slack's markup, so it can't add mentions or links."""
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


async def notify(message: pubsub.Message[StatusChange]) -> None:
    change = message.data
    text = (
        f"*{slack_escape(change.site.url)} is {'back up.' if change.up else 'down!'}*"
    )

    # Post first, so a failed post that Pub/Sub retries stores no alert twice.
    url = webhook()
    if not url:
        logger.info("SlackWebhookURL is not set, skipping Slack", extra={"text": text})
    else:
        async with httpx.AsyncClient(timeout=10) as client:
            try:
                resp = await client.post(url, json={"text": text})
            except httpx.HTTPError:
                # Not the error itself: it can quote the webhook URL, which is a secret.
                raise RuntimeError(
                    "notify slack: the request to the webhook failed"
                ) from None
            if resp.is_error:
                raise RuntimeError(f"notify slack: {resp.status_code}: {resp.text}")
        logger.info("notified slack", extra={"text": text})

    await db.exec(
        "INSERT INTO alerts (site_id, url, up) VALUES ($1, $2, $3)",
        change.site.id,
        change.site.url,
        change.up,
    )


slack = pubsub.Subscription[StatusChange](status_changes, "slack", handler=notify)


class Alert(BaseModel):
    site_id: int
    url: str
    up: bool
    sent_at: datetime


class AlertList(BaseModel):
    alerts: list[Alert]


app = FastAPI(
    title="notify",
    docs_url="/notify/docs",
    redoc_url=None,
    openapi_url="/notify/openapi.json",
)


@app.get("/notify/alerts")
async def list_alerts() -> AlertList:
    rows = await db.query(
        "SELECT site_id, url, up, sent_at FROM alerts ORDER BY id DESC LIMIT 50"
    ).all()
    return AlertList(alerts=[Alert(**row) for row in rows])


if __name__ == "__main__":
    # Serve the app where Encore assigns the service, and start the subscription.
    encore.run(app)
