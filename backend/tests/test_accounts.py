from datetime import timedelta

import pytest

from bid_tracker.accounts import INVITATION_LIFETIME, LOCK_TIME, MAX_FAILED_SIGN_INS, SESSION_LIFETIME, AlertLevel
from tests.test_store import NOW

EMAIL = "ana@app.test"
PASSWORD = "una clave larga"


@pytest.fixture
def session(accounts, workspace):
    return accounts.accept(accounts.invite(workspace.company_id, EMAIL, NOW), PASSWORD, NOW)


def test_a_session_belongs_to_one_company_and_expires(accounts, workspace, session):
    user = accounts.user_of(session, NOW)
    assert (user.email, user.company_id) == (EMAIL, workspace.company_id)
    assert accounts.user_of(session, NOW + SESSION_LIFETIME) is None
    assert accounts.user_of("made up", NOW) is None


def test_invitations_work_once_and_expire(accounts, workspace):
    invitation = accounts.invite(workspace.company_id, EMAIL, NOW)
    assert accounts.user_of(invitation, NOW) is None
    assert accounts.accept(invitation, PASSWORD, NOW + INVITATION_LIFETIME) is None
    assert accounts.accept(invitation, PASSWORD, NOW)
    assert accounts.accept(invitation, PASSWORD, NOW) is None


def test_a_new_password_closes_earlier_sessions(accounts, workspace, session):
    accounts.accept(accounts.invite(workspace.company_id, EMAIL, NOW), "otra clave larga", NOW)
    assert accounts.user_of(session, NOW) is None
    assert accounts.sign_in(EMAIL, PASSWORD, NOW) is None
    assert accounts.sign_in(EMAIL, "otra clave larga", NOW)


def test_nobody_enters_before_accepting(accounts, workspace):
    accounts.invite(workspace.company_id, EMAIL, NOW)
    assert accounts.sign_in(EMAIL, "", NOW) is None
    assert accounts.recipients(workspace.company_id, AlertLevel.FULL_FIT) == []


def test_locks_the_account_after_repeated_failures(accounts, session):
    for _ in range(MAX_FAILED_SIGN_INS):
        assert accounts.sign_in(EMAIL, "wrong", NOW) is None
    assert accounts.sign_in(EMAIL, PASSWORD, NOW) is None
    assert accounts.sign_in(EMAIL, PASSWORD, NOW + LOCK_TIME + timedelta(seconds=1))


def test_a_person_cannot_be_moved_to_another_company(accounts, store, session):
    with pytest.raises(ValueError):
        accounts.invite(store.add_company("Otra").company_id, EMAIL, NOW)
