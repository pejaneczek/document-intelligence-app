from fastapi import APIRouter
from sqlalchemy import text

from app.config import get_settings
from app.db import engine
from app.pipeline.classify import DOC_TYPES, classifier_name
from app.pipeline.nlp import get_nlp
from app.pipeline.rules import MODEL_LABELS, RULE_LABELS

router = APIRouter()


@router.get("/health")
def health() -> dict:
    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {"status": "ok"}


@router.get("/model/info")
def model_info() -> dict:
    nlp = get_nlp()
    return {
        "spacy_model": f"{nlp.meta['lang']}_{nlp.meta['name']}",
        "spacy_model_version": nlp.meta["version"],
        "pipeline": nlp.pipe_names,
        "entity_labels": {"model": sorted(MODEL_LABELS), "rule": sorted(RULE_LABELS)},
        "classifier": classifier_name(),
        "doc_types": list(DOC_TYPES),
        "textcat_model_path": str(get_settings().textcat_model_path),
    }
