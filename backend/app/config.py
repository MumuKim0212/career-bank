from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # SQLAlchemy URL, e.g. postgresql+psycopg://user:pass@host/db (Neon needs ?sslmode=require)
    database_url: str = "postgresql+psycopg://career:career@localhost:54330/career_dev"

    # Where the React app lives: CORS origin, post-login redirect, and the only Origin allowed to change data.
    frontend_origin: str = "http://localhost:5173"

    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/auth/google/callback"

    google_api_key: str = ""  # Gemini
    google_gemini_base_url: str = ""  # gateway address; empty = Google directly
    llm_model: str = "gemini-3.5-flash-lite"

    admin_email: str = ""  # the one account that may open /admin/errors; empty = nobody. Public: the privacy policy shows it

    session_cookie: str = "career_session"
    session_days: int = 30
    cookie_secure: bool = True  # browsers still accept Secure cookies on http://localhost


settings = Settings()
