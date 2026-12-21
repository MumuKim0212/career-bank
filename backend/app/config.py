from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # SQLAlchemy URL, e.g. postgresql+psycopg://user:pass@host/db (Neon needs ?sslmode=require)
    database_url: str = "postgresql+psycopg://career:career@localhost:54330/career_dev"


settings = Settings()
