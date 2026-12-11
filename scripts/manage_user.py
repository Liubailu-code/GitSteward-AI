#!/usr/bin/env python3
"""Provision a password account with an explicitly selected role."""
import argparse
from getpass import getpass

from sqlalchemy import select

from app.core.security import hash_password
from app.db.migrations import upgrade_database
from app.db.models import User
from app.db.session import SessionLocal, engine
from app.services.permissions import ROLE_PERMISSIONS


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--role", required=True, choices=ROLE_PERMISSIONS)
    args = parser.parse_args()
    email, name = args.email.strip().casefold(), args.name.strip()
    if not 5 <= len(email) <= 320 or "@" not in email or email.endswith("@gitsteward.invalid"):
        parser.error("Supply an email address outside the reserved Demo domain.")
    if not 1 <= len(name) <= 200:
        parser.error("The name must contain 1–200 characters.")
    password = getpass("Password: ")
    if not 12 <= len(password) <= 256 or password != getpass("Confirm password: "):
        parser.error("The passwords must match and contain 12–256 characters.")
    upgrade_database(engine)
    with SessionLocal.begin() as db:
        if db.scalar(select(User.id).where(User.email == email)) is not None:
            parser.error("An account with that email already exists.")
        db.add(User(name=name, email=email, password_hash=hash_password(password), role=args.role))


if __name__ == "__main__":
    main()
