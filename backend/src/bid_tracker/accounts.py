"""Who may enter, and for which company. People join by invitation and stay signed in with a session."""

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from enum import StrEnum

from sqlalchemy import Connection, Engine, delete, insert, select, update

from bid_tracker.database import access_tokens, as_utc, companies, users

INVITATION_LIFETIME = timedelta(days=7)
SESSION_LIFETIME = timedelta(days=30)
MAX_FAILED_SIGN_INS = 5
LOCK_TIME = timedelta(minutes=15)

# scrypt at the strength OWASP recommends for servers with little memory (16 MB per attempt).
SCRYPT_COST = {"n": 2**14, "r": 8, "p": 5}


class Purpose(StrEnum):
    INVITATION = "invitation"
    SESSION = "session"


class AlertLevel(StrEnum):
    """Which new bids a person wants by email."""

    NONE = "none"
    FULL_FIT = "full_fit"  # only those that meet every preference
    SECTOR = "sector"  # everything in the company's sector


@dataclass(frozen=True, slots=True)
class User:
    id: int
    email: str
    company_id: int
    company_name: str
    alert_level: AlertLevel


class Accounts:
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def invite(self, company_id: int, email: str, now: datetime) -> str:
        """Return the secret of an invitation. Inviting someone again also lets them choose a new password.

        Raise ValueError when the person already belongs to another company.
        """
        email = _normalize(email)
        with self._engine.begin() as connection:
            user = connection.execute(select(users.c.id, users.c.company_id).where(users.c.email == email)).first()
            if user is None:
                user_id = connection.scalar(
                    insert(users).values(company_id=company_id, email=email).returning(users.c.id)
                )
                assert user_id is not None
            elif user.company_id != company_id:
                raise ValueError("This person already belongs to another company.")
            else:
                user_id = user.id
            return _issue(connection, user_id, Purpose.INVITATION, now + INVITATION_LIFETIME)

    def invited(self, invitation: str, now: datetime) -> User | None:
        """The person an invitation is for, while it is valid."""
        return self._user(invitation, Purpose.INVITATION, now)

    def accept(self, invitation: str, password: str, now: datetime) -> str | None:
        """Set the password and return a session, or None when the invitation is not valid.

        Any earlier invitation or session of that person stops working.
        """
        with self._engine.begin() as connection:
            user_id = _owner(connection, invitation, Purpose.INVITATION, now)
            if user_id is None:
                return None
            connection.execute(delete(access_tokens).where(access_tokens.c.user_id == user_id))
            connection.execute(
                update(users)
                .where(users.c.id == user_id)
                .values(password_hash=_hash_password(password), failed_sign_ins=0, locked_until=None)
            )
            return _issue(connection, user_id, Purpose.SESSION, now + SESSION_LIFETIME)

    def sign_in(self, email: str, password: str, now: datetime) -> str | None:
        """Return a session, or None. Repeated failures lock the account for a while."""
        with self._engine.begin() as connection:
            user = connection.execute(select(users).where(users.c.email == _normalize(email))).first()
            # Always check a password, so the time taken does not reveal which emails exist.
            is_correct = _is_password(password, user.password_hash if user and user.password_hash else UNUSABLE_HASH)
            if user is None:
                return None
            locked_until = as_utc(user.locked_until)
            if locked_until and locked_until > now:
                return None
            failures = 0 if is_correct else user.failed_sign_ins + 1
            is_locked = failures >= MAX_FAILED_SIGN_INS
            connection.execute(
                update(users)
                .where(users.c.id == user.id)
                .values(
                    failed_sign_ins=0 if is_locked else failures,
                    locked_until=(now + LOCK_TIME).astimezone(UTC) if is_locked else None,
                )
            )
            return _issue(connection, user.id, Purpose.SESSION, now + SESSION_LIFETIME) if is_correct else None

    def user_of(self, session: str, now: datetime) -> User | None:
        return self._user(session, Purpose.SESSION, now)

    def _user(self, token: str, purpose: Purpose, now: datetime) -> User | None:
        with self._engine.connect() as connection:
            user_id = _owner(connection, token, purpose, now)
            row = connection.execute(
                select(users.c.id, users.c.email, companies.c.id, companies.c.name, users.c.alert_level)
                .join(companies, companies.c.id == users.c.company_id)
                .where(users.c.id == user_id)
            ).first()
            if row is None:
                return None
            user_id, email, company_id, company_name, alert_level = row
            return User(user_id, email, company_id, company_name, AlertLevel(alert_level))

    def choose_alerts(self, user_id: int, level: AlertLevel) -> None:
        with self._engine.begin() as connection:
            connection.execute(update(users).where(users.c.id == user_id).values(alert_level=level))

    def sign_out(self, session: str) -> None:
        with self._engine.begin() as connection:
            connection.execute(delete(access_tokens).where(access_tokens.c.token_hash == _fingerprint(session)))

    def recipients(self, company_id: int, level: AlertLevel) -> list[str]:
        """The people of a company who chose this level and accepted their invitation."""
        query = select(users.c.email).where(
            users.c.company_id == company_id, users.c.alert_level == level, users.c.password_hash.is_not(None)
        )
        with self._engine.connect() as connection:
            return list(connection.scalars(query.order_by(users.c.email)))


def _normalize(email: str) -> str:
    return email.strip().lower()


def _issue(connection: Connection, user_id: int, purpose: Purpose, expires_at: datetime) -> str:
    """Create a secret. Only its fingerprint is stored, so a leaked database opens no session."""
    secret = secrets.token_urlsafe(32)
    connection.execute(
        insert(access_tokens).values(
            token_hash=_fingerprint(secret), user_id=user_id, purpose=purpose, expires_at=expires_at.astimezone(UTC)
        )
    )
    return secret


def _owner(connection: Connection, secret: str, purpose: Purpose, now: datetime) -> int | None:
    return connection.scalar(
        select(access_tokens.c.user_id).where(
            access_tokens.c.token_hash == _fingerprint(secret),
            access_tokens.c.purpose == purpose,
            access_tokens.c.expires_at > now.astimezone(UTC),
        )
    )


def _fingerprint(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


def _hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}:{_scrypt(password, salt).hex()}"


def _is_password(password: str, stored: str) -> bool:
    salt, expected = (bytes.fromhex(part) for part in stored.split(":"))
    return hmac.compare_digest(_scrypt(password, salt), expected)


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, dklen=32, **SCRYPT_COST)


UNUSABLE_HASH = f"{'00' * 16}:{'00' * 32}"
