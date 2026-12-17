import argparse
import sys
import getpass
from app.database import SessionLocal
from app.models.user import User, UserRole
from app.models.audit_log import AuditLog
from app.core.security import hash_password


def create_admin(name: str, email: str, password: str) -> None:
    db = SessionLocal()
    try:
        email_clean = email.lower().strip()
        existing = db.query(User).filter(User.email == email_clean).first()
        if existing:
            if existing.role == UserRole.ADMIN:
                print(f"[!] User with email '{email_clean}' is already an ADMIN (ID: {existing.id}).")
                return
            else:
                print(f"[*] Upgrading existing user '{email_clean}' to ADMIN role...")
                existing.role = UserRole.ADMIN
                db.commit()
                print(f"[+] Successfully upgraded user ID {existing.id} to ADMIN.")
                return

        hashed_pwd = hash_password(password)
        admin_user = User(
            name=name.strip(),
            email=email_clean,
            password_hash=hashed_pwd,
            role=UserRole.ADMIN,
            is_active=True,
        )
        db.add(admin_user)
        db.flush()

        # Record audit log for admin provisioning
        audit = AuditLog(
            actor_user_id=admin_user.id,
            action="PROVISION_ADMIN",
            target_type="User",
            target_id=str(admin_user.id)
        )
        db.add(audit)
        db.commit()
        db.refresh(admin_user)

        print(f"[+] Administrator successfully created!")
        print(f"    ID:    {admin_user.id}")
        print(f"    Name:  {admin_user.name}")
        print(f"    Email: {admin_user.email}")
        print(f"    Role:  {admin_user.role}")
    except Exception as e:
        db.rollback()
        print(f"[!] Failed to create administrator: {e}")
        sys.exit(1)
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Securely provision an administrator account for GeoAttend")
    parser.add_argument("--name", type=str, help="Admin full name")
    parser.add_argument("--email", type=str, help="Admin email address")
    parser.add_argument("--password", type=str, help="Admin password (min 8 chars)")

    args = parser.parse_args()

    name = args.name or input("Enter administrator full name: ").strip()
    email = args.email or input("Enter administrator email: ").strip()
    password = args.password
    if not password:
        password = getpass.getpass("Enter administrator password: ").strip()
        confirm_password = getpass.getpass("Confirm administrator password: ").strip()
        if password != confirm_password:
            print("[!] Error: Passwords do not match.")
            sys.exit(1)

    if len(password) < 8:
        print("[!] Error: Password must be at least 8 characters.")
        sys.exit(1)

    create_admin(name, email, password)


if __name__ == "__main__":
    main()
