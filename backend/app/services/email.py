import smtplib
from email.message import EmailMessage
from app.config import settings


def send_password_reset_email(to_email: str, user_name: str, reset_link: str) -> bool:
    """
    Send a password reset email with a clickable link via SMTP.
    Returns True if sent, False if SMTP is not configured or delivery fails.
    """
    if not settings.SMTP_HOST or not settings.SMTP_USER or not settings.SMTP_PASSWORD:
        return False

    sender = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
    msg = EmailMessage()
    msg["Subject"] = "GeoAttend — Reset Your Password"
    msg["From"] = f"GeoAttend Security <{sender}>"
    msg["To"] = to_email

    msg.set_content(
        f"Hi {user_name},\n\n"
        f"We received a request to reset your GeoAttend password.\n"
        f"Click the link below to set a new password (valid for {settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutes):\n\n"
        f"{reset_link}\n\n"
        f"If you did not request this, you can safely ignore this email.\n"
    )

    msg.add_alternative(
        f"""
        <html>
          <body style="font-family: Arial, sans-serif; background:#f8fafc; padding:24px; color:#0f172a;">
            <div style="max-width:520px; margin:0 auto; background:#ffffff; border-radius:12px; padding:28px; border:1px solid #e2e8f0;">
              <h2 style="margin-top:0; color:#0284c7;">GeoAttend Password Reset</h2>
              <p>Hi <strong>{user_name}</strong>,</p>
              <p>We received a request to reset your GeoAttend account password. Click the button below to set a new password:</p>
              <p style="margin:24px 0;">
                <a href="{reset_link}" style="background:#0ea5e9; color:#ffffff; text-decoration:none; padding:12px 22px; border-radius:8px; font-weight:bold; display:inline-block;">
                  Reset My Password
                </a>
              </p>
              <p style="font-size:12px; color:#64748b;">
                This link expires in {settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES} minutes.<br/>
                If the button doesn't work, copy and paste this link:<br/>
                <span style="word-break:break-all; color:#0284c7;">{reset_link}</span>
              </p>
            </div>
          </body>
        </html>
        """,
        subtype="html",
    )

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=15) as server:
            if settings.SMTP_USE_TLS:
                server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.send_message(msg)
        return True
    except Exception:
        return False
