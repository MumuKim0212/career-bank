"""Google OAuth (authorization code flow). Kept in one small module so tests can replace `fetch_profile`."""

from urllib.parse import urlencode

import httpx

from app.config import settings

AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"


def login_url(state: str) -> str:
    query = {
        "client_id": settings.google_client_id,
        "redirect_uri": settings.google_redirect_uri,
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
    }
    return f"{AUTH_URL}?{urlencode(query)}"


# The profile comes straight from Google over TLS with the access token we just obtained, so no JWT checks are needed.
def fetch_profile(code: str) -> dict:
    token = httpx.post(
        TOKEN_URL,
        data={
            "code": code,
            "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret,
            "redirect_uri": settings.google_redirect_uri,
            "grant_type": "authorization_code",
        },
        timeout=10,
    )
    token.raise_for_status()
    info = httpx.get(USERINFO_URL, headers={"Authorization": f"Bearer {token.json()['access_token']}"}, timeout=10)
    info.raise_for_status()
    return info.json()  # sub, email, name, picture, email_verified
