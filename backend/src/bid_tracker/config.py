"""Runtime configuration, read from the environment."""

import logging
import os

from sqlalchemy import create_engine

from bid_tracker.alerts import EmailNotifier, Notifier
from bid_tracker.store import Store

logger = logging.getLogger(__name__)

DEVELOPMENT_DATABASE = "sqlite:///io-bid.db"


def open_store() -> Store:
    """Connect to DATABASE_URL, for example postgresql+psycopg://user:password@host/name."""
    return Store(create_engine(os.environ.get("DATABASE_URL", DEVELOPMENT_DATABASE), pool_pre_ping=True))


def open_notifier() -> Notifier | None:
    """Return the alert channel, or None while SMTP_HOST is not set."""
    host = os.environ.get("SMTP_HOST")
    if not host:
        logger.warning("Alerts are off: SMTP_HOST is not set")
        return None
    return EmailNotifier(
        host=host,
        port=int(os.environ.get("SMTP_PORT", "587")),
        user=os.environ["SMTP_USER"],
        password=os.environ["SMTP_PASSWORD"],
        sender=os.environ["ALERT_SENDER"],
        recipients=[address.strip() for address in os.environ["ALERT_RECIPIENTS"].split(",")],
        app_url=os.environ["APP_URL"],
    )
