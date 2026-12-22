from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.routers import admin, auth, claims, cover_letters, experiences, imports, me, stories

app = FastAPI(title="career-db")

app.add_middleware(
    CORSMiddleware, allow_origins=[settings.frontend_origin], allow_credentials=True, allow_methods=["*"], allow_headers=["*"]
)


# CSRF: the session cookie is SameSite=Lax, and a browser that sends an Origin on a data-changing request must send ours.
@app.middleware("http")
async def same_origin_for_writes(request: Request, call_next):
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin and origin != settings.frontend_origin:
        return JSONResponse({"detail": "bad origin"}, status_code=403)
    return await call_next(request)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


for r in (auth, me, experiences, stories, claims, imports, cover_letters, admin):
    app.include_router(r.router)
