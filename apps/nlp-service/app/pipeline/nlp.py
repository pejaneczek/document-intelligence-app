"""spaCy pipeline: built once per process and reused."""
import threading
from functools import lru_cache

import spacy
from spacy.language import Language
from spacy.matcher import Matcher

from app.config import get_settings
from app.pipeline.rules import add_entity_ruler, build_matcher

# spaCy pipelines are not guaranteed thread-safe; FastAPI runs sync tasks in a threadpool.
nlp_lock = threading.Lock()


def build_nlp(model: str | None = None) -> Language:
    nlp = spacy.load(model or get_settings().spacy_model, disable=["lemmatizer"])
    add_entity_ruler(nlp)
    return nlp


@lru_cache
def get_nlp() -> Language:
    return build_nlp()


@lru_cache
def get_matcher() -> Matcher:
    return build_matcher(get_nlp())
