from fastapi import FastAPI

app = FastAPI(title="career-db")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
