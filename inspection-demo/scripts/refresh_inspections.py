"""Rebuild the demo snapshot from the Ministry's public, English-language inspection pages."""

import json
import re
import time
from datetime import date, datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright


PROJECT = Path(__file__).resolve().parents[1]
DATA = PROJECT / "data" if (PROJECT / "data").is_dir() else PROJECT / "dist/data"
PORTAL = "https://publicreports.mltc.gov.on.ca"
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"
DATED = re.compile(rf"^(.+?)\s+((?:{MONTHS})\s+\d{{1,2}},\s+\d{{4}})$", re.I)
NUMBER = re.compile(r"\bInspection\s+(?:Number|No\.?)\s*:\s*([A-Z0-9][A-Z0-9_/-]*)", re.I)
TYPE_FIELD = re.compile(r"Inspection\s+Type(?:\(s\)|s)?\s*:\s*(.{1,600}?)\s*(?:Licensee\s*:|Long.Term Care Home(?: and City)?\s*:)", re.I | re.S)
TYPE_NAMES = {
    "critical incident": "Critical incident", "critical incident system": "Critical incident",
    "complaint": "Complaint", "follow up": "Follow-up", "follow-up": "Follow-up",
    "proactive compliance inspection": "Proactive compliance",
}
HEADING = re.compile(
    r"^(?:(?:AMENDED|RE-ISSUED)\s+)?(WRITTEN NOTIFICATION|COMPLIANCE ORDER|ADMINISTRATIVE MONETARY PENALTY)"
    r"\b(?:\s+(?:CO|AMP|WN))?(?:\s*#?\s*\d+)?\s*:\s*(.{1,130})$", re.I)
ORDER_HEADING = re.compile(r"^(?:AMENDED\s+)?COMPLIANCE ORDER\s+(?:CO\s*)?#\s*\d+\s*:?\s*(.{0,110})$", re.I)
EMPTY = re.compile(r"^(?:No (?:inspections?|(?:inspection )?reports?) (?:are )?(?:available|found|posted)|There are no (?:inspections?|reports?) available)[.!]?$", re.I)


def report_fields(body, listing_type):
    body = body.replace("\xa0", " ")
    match = TYPE_FIELD.search(body)
    entries = [line.strip() for line in re.split(r"[\n;]+", match[1])] if match else []
    types = [TYPE_NAMES.get(line.lower(), line) for line in entries if line]
    if not types:
        types = [TYPE_NAMES.get(listing_type.lower(), listing_type)]
    number = NUMBER.search(body)
    sections = re.split(r"INSPECTION RESULTS\s*", body, maxsplit=1, flags=re.I)
    results, topics = set(), set()
    if len(sections) == 2:
        for line in map(str.strip, sections[1].splitlines()):
            heading = HEADING.fullmatch(line)
            order = ORDER_HEADING.fullmatch(line)
            if heading:
                results.add(heading[1].capitalize())
                topic = heading[2].strip()
                if len(topic) <= 105 and re.search(r"[a-z]", topic, re.I):
                    topics.add(topic)
            if order or re.match(r"^NC\s*#\s*\d+\s+Compliance Order pursuant\b", line, re.I):
                results.add("Compliance order")
                if order and re.search(r"[a-z]", order[1], re.I):
                    topics.add(order[1].strip())
            if re.match(r"^NC\s*#\s*\d+\s+Written Notification pursuant\b", line, re.I):
                results.add("Written notification")
            if re.match(r"^(?:Non[-– ]Compliance Remedied|Remedied Non[-– ]Compliance)(?:\s*[:.-]|$)", line, re.I):
                results.add("Non-compliance remedied")
        if not results and re.search(r"there (?:were|are) no findings of non[-– ]compliance", sections[1], re.I):
            results.add("No findings of non-compliance")
    return number[1] if number else "", list(dict.fromkeys(types)), sorted(results), sorted(topics)


def collect_home(page, home):
    page.goto(home["reportsUrl"], wait_until="domcontentloaded")
    page.get_by_role("heading", name="Inspection type and date", exact=True).wait_for()
    links = page.get_by_role("link", name=DATED)
    explicit_empty = page.get_by_text(EMPTY).filter(visible=True)
    links.or_(explicit_empty).first.wait_for()
    labels = [" ".join(label.split()) for label in links.all_inner_texts()]
    if not labels and not explicit_empty.first.is_visible():
        raise ValueError("Could not read the listing for " + home["id"])
    rows = {}
    for i, label in enumerate(labels):
        link = links.nth(i)
        if " ".join(link.inner_text().split()) != label:
            raise ValueError("The listing changed during collection for " + home["id"])
        match = DATED.fullmatch(label)
        link.click()
        page.wait_for_url(re.compile(r"/reportDetails\?", re.I), wait_until="domcontentloaded")
        url = page.url
        parts = urlsplit(url)
        query = parse_qs(parts.query)
        if parts.scheme != "https" or parts.hostname != urlsplit(PORTAL).hostname or query.get("homeId") != [home["id"]] or len(query.get("detailId", [])) != 1:
            raise ValueError("Unexpected report destination " + url)
        report_id = query["detailId"][0]
        # Wait for the public document itself. A loading or error screen must not erase cached metadata.
        page.get_by_text(NUMBER).first.wait_for()
        body = page.locator("body").inner_text()
        number, types, results, topics = report_fields(body, match[1])
        if not number:
            raise ValueError("Could not read inspection number for " + url)
        rows[report_id] = {
            "home": home["id"], "date": datetime.strptime(match[2], "%B %d, %Y").date().isoformat(),
            "id": report_id, "number": number, "types": types, "results": results, "topics": topics, "url": url,
        }
        time.sleep(1)
        if i + 1 < len(labels):
            page.go_back(wait_until="domcontentloaded")
            if parse_qs(urlsplit(page.url).query).get("home") != [home["id"]]:
                page.goto(home["reportsUrl"], wait_until="domcontentloaded")
    return list(rows.values())


def main():
    homes = json.loads((DATA / "homes.json").read_text(encoding="utf-8"))
    if not homes or len({h["id"] for h in homes}) != len(homes):
        raise ValueError("Home registry is empty or contains duplicate home IDs")
    rows = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(locale="en-CA")
        for h in homes:
            listing = urlsplit(h["reportsUrl"])
            if listing.scheme != "https" or listing.hostname != urlsplit(PORTAL).hostname or parse_qs(listing.query).get("home") != [h["id"]]:
                raise ValueError("Check the Ministry URL for " + h["id"])
            data = collect_home(page, h)
            rows.extend(data)
            print(h["name"], len(data), "reports", flush=True)
        browser.close()
    rows.sort(key=lambda r: (-date.fromisoformat(r["date"]).toordinal(), r["id"]))
    snapshot = {"checked": datetime.now(timezone.utc).date().isoformat(), "reports": rows}
    with TemporaryDirectory(dir=DATA) as temp:
        out = Path(temp) / "reports.json"
        out.write_text(json.dumps(snapshot, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        out.replace(DATA / "reports.json")


if __name__ == "__main__":
    main()
