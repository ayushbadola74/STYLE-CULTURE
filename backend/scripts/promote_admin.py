"""
Secure CLI utility to promote an existing registered STYLE CULTURE user to admin.

Security properties:
- Operates strictly via backend CLI with PostgreSQL access (never exposed over HTTP).
- Never creates accounts, never accepts passwords, never hardcodes credentials.
- Requires the user to already exist in the `users` table (registered via Supabase Auth).
- Requires explicit interactive confirmation matching the exact email before promoting.

Usage (from repository root):
    python backend/scripts/promote_admin.py --email admin@example.com
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from sqlalchemy import func, select
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import get_settings
from app.db.session import dispose_engine, get_session_factory
from app.models.user import User

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def promote_user_to_admin(email: str, session_factory=None, confirm_fn=input) -> int:
    normalized = (email or "").strip().lower()
    if not _EMAIL_RE.match(normalized):
        print("ERROR: Please provide a valid email address.", file=sys.stderr)
        return 2

    if session_factory is None:
        settings = get_settings()
        if not settings.is_database_configured:
            print("ERROR: DATABASE_URL is not configured.", file=sys.stderr)
            return 1
        session_factory = get_session_factory()
        if session_factory is None:
            print("ERROR: Unable to initialize database connection.", file=sys.stderr)
            return 1

    with session_factory() as db:
        try:
            user = db.scalar(select(User).where(func.lower(User.email) == normalized))
            if user is None:
                print(
                    f"ERROR: No user found in `users` table with email '{normalized}'. "
                    "Sign up via Supabase Auth and open Dashboard/profile once first.",
                    file=sys.stderr,
                )
                return 1

            if not user.is_active:
                print(
                    f"ERROR: Account '{normalized}' is inactive and cannot be promoted.",
                    file=sys.stderr,
                )
                return 1

            if user.role == "admin":
                print(f"Account '{normalized}' is already an admin. No changes made.")
                return 0

            print("\nUser found:")
            print(f"  ID:     {user.id}")
            print(f"  Name:   {user.name}")
            print(f"  Email:  {user.email}")
            print(f"  Role:   {user.role} -> admin")
            print(f"  Active: {user.is_active}")
            confirmation = confirm_fn(
                f"\nType the exact email '{user.email}' to confirm promotion to admin: "
            ).strip().lower()

            if confirmation != normalized:
                print("Confirmation did not match. Promotion cancelled; no changes made.")
                return 1

            user.role = "admin"
            db.commit()
            print(f"SUCCESS: User '{user.email}' has been promoted to role='admin'.")
            return 0
        except SQLAlchemyError as exc:
            db.rollback()
            print(f"ERROR: Database operation failed ({exc.__class__.__name__}).", file=sys.stderr)
            return 1


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Promote an existing registered STYLE CULTURE user to admin."
    )
    parser.add_argument("--email", required=True, help="Email of the existing registered user")
    args = parser.parse_args()
    try:
        return promote_user_to_admin(args.email)
    finally:
        dispose_engine()


if __name__ == "__main__":
    raise SystemExit(main())
