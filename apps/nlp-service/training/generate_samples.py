"""Generate synthetic invoices, contracts, CVs and "other" documents as PDFs with ground truth.

All data is fake (Faker). Usage:
    python -m training.generate_samples --out ../../samples --per-class 6 --seed 1
    python -m training.generate_samples --out training/data/eval --per-class 40 --seed 2
"""
import argparse
import json
import random
from datetime import timedelta
from pathlib import Path

from faker import Faker
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table

STYLES = getSampleStyleSheet()
CURRENCIES = [("$", ""), ("€", ""), ("", " EUR"), ("£", "")]
DATE_FORMATS = ["%B %d, %Y", "%d %B %Y", "%Y-%m-%d", "%b %d, %Y"]


def money(amount: float, cur: tuple[str, str]) -> str:
    return f"{cur[0]}{amount:,.2f}{cur[1]}"


def p(text: str, style: str = "BodyText"):
    return Paragraph(text.replace("\n", "<br/>"), STYLES[style])


def invoice(fake: Faker, rng: random.Random):
    cur = rng.choice(CURRENCIES)
    fmt = rng.choice(DATE_FORMATS)
    number = rng.choice(["INV-{y}-{n:04d}", "{y}/{n:03d}", "INV{n:06d}", "A{n:05d}"]).format(
        y=rng.randint(2023, 2026), n=rng.randint(1, 9999))
    issued = fake.date_between("-1y", "today")
    due = issued + timedelta(days=rng.choice([14, 30, 45, 60]))
    seller, buyer = fake.company(), fake.company()
    contact, support = fake.name(), fake.name()
    items = [(fake.bs().capitalize(), rng.randint(1, 20), round(rng.uniform(20, 900), 2))
             for _ in range(rng.randint(2, 6))]
    subtotal = sum(q * u for _, q, u in items)
    tax_rate = rng.choice([0.0, 0.08, 0.2, 0.23])
    total = round(subtotal * (1 + tax_rate), 2)
    label_no = rng.choice(["Invoice No:", "Invoice #", "Invoice Number:"])
    total_label = rng.choice(["Total Due:", "Amount Due:", "Total:", "Balance Due:"])
    due_label = rng.choice(["Due Date:", "Payment Due:", "Due date:"])

    flow = [
        p(seller, "Title"),
        p(f"{fake.address()}\n{fake.company_email()}"),
        Spacer(1, 0.4 * cm),
        p("INVOICE", "Heading1"),
        p(f"{label_no} {number}\nInvoice Date: {issued.strftime(fmt)}\n{due_label} {due.strftime(fmt)}"),
        Spacer(1, 0.3 * cm),
        p(f"Bill To:\n{buyer}\nAttn: {contact}\n{fake.address()}"),
        Spacer(1, 0.3 * cm),
        Table([["Description", "Qty", "Unit Price", "Amount"]]
              + [[d[:40], str(q), money(u, cur), money(q * u, cur)] for d, q, u in items]),
        Spacer(1, 0.3 * cm),
        p(f"Subtotal: {money(subtotal, cur)}\nTax ({int(tax_rate * 100)}%): {money(total - subtotal, cur)}"),
        p(f"{total_label} {money(total, cur)}"),
        Spacer(1, 0.3 * cm),
        p(f"Payment terms: Net {(due - issued).days}. Please remit to IBAN {fake.iban()}.\n"
          f"Questions? Contact {support} at {fake.email()}."),
    ]
    truth = {"invoice_number": number, "total": money(total, cur), "due_date": due.strftime(fmt),
             "persons": [contact, support], "orgs": [seller, buyer]}
    return flow, truth


def contract(fake: Faker, rng: random.Random):
    a, b = fake.company(), fake.company()
    sa, sb = fake.name(), fake.name()
    kind = rng.choice(["Services Agreement", "Non-Disclosure Agreement", "Consulting Agreement",
                       "Master Supply Agreement", "Software License Agreement"])
    eff = fake.date_between("-2y", "today").strftime(rng.choice(DATE_FORMATS))
    fee = money(rng.randint(5, 500) * 1000, rng.choice(CURRENCIES))
    law = rng.choice(["the State of New York", "England and Wales", "the State of Delaware", "Ireland"])
    clauses = [
        ("Services", f"{b} shall provide the services described in Schedule A. {fake.paragraph(4)}"),
        ("Fees and Payment", f"{a} shall pay {b} a fee of {fee}, payable within thirty (30) days of invoice."),
        ("Term and Termination", f"This Agreement commences on the Effective Date and continues for "
                                 f"{rng.randint(1, 5)} years. Either party may terminate on 30 days' written notice. "
                                 f"{fake.paragraph(3)}"),
        ("Confidentiality", "Each party shall keep confidential all information disclosed by the other party "
                            f"and shall not disclose it to any third party. {fake.paragraph(3)}"),
        ("Indemnification", f"Each party shall indemnify the other against claims arising from its breach. {fake.paragraph(2)}"),
        ("Governing Law", f"This Agreement shall be governed by the laws of {law}."),
    ]
    rng.shuffle(clauses[2:5])
    flow = [p(kind.upper(), "Title"),
            p(f'This {kind} (the "Agreement") is entered into as of {eff} (the "Effective Date") by and between '
              f'{a} (hereinafter "Client") and {b} (hereinafter "Provider"), together the "Parties".'),
            p(f"WHEREAS, Client wishes to engage Provider; and WHEREAS, Provider agrees to the terms below. "
              "NOW, THEREFORE, the Parties agree as follows:")]
    for i, (title, body) in enumerate(clauses, 1):
        flow += [p(f"{i}. {title}", "Heading3"), p(body)]
    flow += [Spacer(1, 0.5 * cm),
             p("IN WITNESS WHEREOF, the Parties have executed this Agreement as of the Effective Date."),
             p(f"For {a}: {sa}, {fake.job()}\nFor {b}: {sb}, {fake.job()}")]
    return flow, {"persons": [sa, sb], "orgs": [a, b]}


def cv(fake: Faker, rng: random.Random):
    name = fake.name()
    heading = rng.choice(["Curriculum Vitae", "Resume", "", "Professional Profile"])
    jobs, employers = [], []
    for _ in range(rng.randint(2, 4)):
        start = rng.randint(2008, 2022)
        employers.append(fake.company())
        jobs.append(f"<b>{fake.job()}</b>, {employers[-1]} ({start} - {start + rng.randint(1, 4)})\n"
                    f"- {fake.sentence(10)}\n- {fake.sentence(8)}")
    skills = ", ".join(rng.sample(["Python", "SQL", "Project management", "Excel", "Java", "Negotiation",
                                   "Data analysis", "AWS", "Customer service", "Docker", "Accounting",
                                   "Public speaking", "Machine learning", "Figma"], 6))
    flow = [p(name, "Title")]
    if heading:
        flow.append(p(heading, "Heading2"))
    flow += [p(f"{fake.email()} | {fake.phone_number()} | linkedin.com/in/{fake.user_name()}"),
             p("Summary", "Heading2"), p(fake.paragraph(3)),
             p(rng.choice(["Work Experience", "Professional Experience", "Employment History"]), "Heading2")]
    flow += [p(j) for j in jobs]
    flow += [p("Education", "Heading2"),
             p(f"{rng.choice(['Bachelor of Science', 'Master of Arts', 'Master of Science', 'BA'])} in "
               f"{rng.choice(['Computer Science', 'Economics', 'Marketing', 'Law', 'Biology'])}, "
               f"{fake.city()} University ({rng.randint(2000, 2018)})"),
             p("Skills", "Heading2"), p(skills),
             p("Languages", "Heading2"), p("English (fluent), " + rng.choice(["German", "Polish", "Spanish"]) + " (intermediate)")]
    return flow, {"persons": [name], "orgs": employers}


def other(fake: Faker, rng: random.Random):
    kind = rng.choice(["minutes", "letter", "article", "report"])
    if kind == "minutes":
        people = [fake.name() for _ in range(4)]
        flow = [p("Meeting Minutes", "Title"), p(f"Date: {fake.date()}\nAttendees: {', '.join(people)}"),
                *[p(f"{i}. {fake.sentence(6)} {fake.paragraph(3)}") for i in range(1, 5)],
                p(f"Next meeting scheduled by {people[0]}.")]
    elif kind == "letter":
        a, b = fake.name(), fake.name()
        people = [a, b]
        flow = [p(fake.address()), p(fake.date()), p(f"Dear {a},"),
                *[p(fake.paragraph(5)) for _ in range(3)], p(f"Kind regards,\n{b}")]
    elif kind == "article":
        people = [fake.name()]
        flow = [p(fake.catch_phrase(), "Title"), p(f"By {people[0]}"),
                *[p(fake.paragraph(6)) for _ in range(5)]]
    else:
        org, people = fake.company(), [fake.name()]
        flow = [p(f"{org} Quarterly Update", "Title"),
                *[p(fake.paragraph(6)) for _ in range(4)],
                p(f"Prepared by {people[0]}, {fake.job()}")]
        return flow, {"persons": people, "orgs": [org]}
    return flow, {"persons": people, "orgs": []}


GENERATORS = {"invoice": invoice, "contract": contract, "cv": cv, "other": other}


def generate(out: Path, per_class: int, seed: int) -> list[dict]:
    out.mkdir(parents=True, exist_ok=True)
    fake = Faker("en_US")
    Faker.seed(seed)
    rng = random.Random(seed)
    manifest = []
    for label, gen in GENERATORS.items():
        for i in range(1, per_class + 1):
            flow, truth = gen(fake, rng)
            filename = f"{label}_{i:03d}.pdf"
            SimpleDocTemplate(str(out / filename), pagesize=A4, title=filename,
                              topMargin=2 * cm, bottomMargin=2 * cm).build(flow)
            manifest.append({"filename": filename, "label": label, **truth})
    (out / "labels.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False))
    return manifest


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--per-class", type=int, default=6)
    ap.add_argument("--seed", type=int, default=1)
    args = ap.parse_args()
    m = generate(args.out, args.per_class, args.seed)
    print(f"wrote {len(m)} PDFs to {args.out}")
