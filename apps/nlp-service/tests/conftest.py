import pytest

from app.pipeline.nlp import get_matcher, get_nlp


@pytest.fixture(scope="session")
def nlp():
    return get_nlp()


@pytest.fixture(scope="session")
def matcher():
    return get_matcher()
