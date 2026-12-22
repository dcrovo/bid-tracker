"""Add companies and invite people: python -m bid_tracker.manage invite COMPANY EMAIL"""

import argparse
import os
from datetime import UTC, datetime

from bid_tracker.accounts import Accounts
from bid_tracker.config import open_database
from bid_tracker.store import Store


def main() -> None:
    parser = argparse.ArgumentParser(description="Manage companies and people in IO Bid.")
    commands = parser.add_subparsers(dest="command", required=True)
    invite = commands.add_parser("invite", help="invite a person, adding the company if it is new")
    invite.add_argument("company")
    invite.add_argument("email")
    arguments = parser.parse_args()

    engine = open_database()
    store = Store(engine)
    existing = {workspace.company_name: workspace for workspace in store.workspaces()}
    workspace = existing.get(arguments.company) or store.add_company(arguments.company)
    secret = Accounts(engine).invite(workspace.company_id, arguments.email, datetime.now(UTC))
    # After the #, so the secret never reaches server logs.
    print(f"{os.environ.get('APP_URL', 'http://localhost:4200')}/entrar#invitacion={secret}")


if __name__ == "__main__":
    main()
