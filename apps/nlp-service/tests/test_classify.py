import pytest

from app.pipeline.classify import classify_keywords

SAMPLES = {
    "invoice": "INVOICE\nInvoice Number: 123\nBill To: Globex\nQty Unit Price Amount\nSubtotal $10\nTotal Due: $12\nDue Date: May 1",
    "contract": "SERVICES AGREEMENT. This Agreement is entered into by and between the Parties. WHEREAS the Client "
                "hereinafter... Termination. Confidentiality. Governing Law. IN WITNESS WHEREOF the parties shall sign.",
    "cv": "Jane Doe\nCurriculum Vitae\nWork Experience\nData Analyst at Initech\nEducation\nBachelor of Science, "
          "State University\nSkills: Python, SQL\nlinkedin.com/in/janedoe",
    "other": "Meeting notes. We discussed the roadmap and agreed to meet again next week to review progress.",
}


@pytest.mark.parametrize("label,text", SAMPLES.items())
def test_keyword_classifier(label, text):
    predicted, conf = classify_keywords(text)
    assert predicted == label
    assert 0 <= conf <= 1


def test_empty_text_is_other():
    assert classify_keywords("")[0] == "other"
