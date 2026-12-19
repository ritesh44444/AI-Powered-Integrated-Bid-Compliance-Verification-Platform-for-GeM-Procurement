from fastapi import FastAPI

app = FastAPI(title="BidVerify AI • simulated verification")


@app.get("/api/health")
def health():
    return {"status": "ok"}
