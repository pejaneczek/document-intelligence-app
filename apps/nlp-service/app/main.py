import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy import update

from app.db import session_scope
from app.models import Document
from app.pipeline.classify import classifier_name
from app.pipeline.nlp import get_matcher, get_nlp
from app.routes import meta, process

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    # Load the spaCy pipeline once at startup, not per request
    get_nlp()
    get_matcher()
    logging.getLogger(__name__).info("NLP pipeline loaded; classifier=%s", classifier_name())
    # Jobs interrupted by a restart would otherwise stay "processing" forever
    with session_scope() as s:
        s.execute(update(Document).where(Document.status == "processing")
                  .values(status="failed", error="Interrupted by service restart; retry"))
    yield


app = FastAPI(title="Document Intelligence NLP service", version="0.1.0", lifespan=lifespan)
app.include_router(meta.router)
app.include_router(process.router)
