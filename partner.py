"""Validate partner requests and send the existing Google Sheets row format."""
import json
import os
import re
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

COUNTRIES = json.loads(Path(__file__).with_name("countries.json").read_text())
DIAL = {code: dial for code, _, dial in COUNTRIES}
NAMES = {name for _, name, _ in COUNTRIES}
PARTNERS = {"shop": "Shop or dealer", "expert": "Expert or appraiser",
            "creator": "Creator or club", "other": "Other"}
DEALS = {"coins": "Coins", "bullion": "Bullion", "banknotes": "Banknotes and paper money",
         "antiques": "Antiques", "rocks": "Rocks, minerals and gems", "other": "Other"}
APPS = {"coins": "Coinzy", "bullion": "Coinzy", "banknotes": "Banknote",
        "antiques": "Antiqzy", "rocks": "Rockzy"}
STORES = ["Physical shop", "Own website", "eBay", "Etsy", "Whatnot", "Shows and fairs", "Other"]
recent = {}
lock = threading.Lock()


def limited(ip):
    now = time.monotonic()
    with lock:
        for key in list(recent):
            if recent[key][-1] <= now - 3600:
                del recent[key]
        times = [t for t in recent.get(ip, []) if t > now - 3600]
        if len(times) >= 5:
            return True
        recent[ip] = times + [now]
        return False


def text(data, key):
    value = data.get(key)
    return value.strip() if isinstance(value, str) else ""


def validate(data):
    errors = {}

    def clean(key):
        return " ".join(text(data, key).split())

    def options(key):
        values = data.get(key)
        return [s for s in values if isinstance(s, str)] if isinstance(values, list) else []

    def labels(options, choices, key, message):
        selected = [choices[v] for v in choices if v in options]
        if "Other" in selected:
            detail = clean(key)
            if not detail:
                errors[key] = message
            elif len(detail) > 150:
                errors[key] = "Please keep this to 150 characters."
            selected[selected.index("Other")] = "Other: " + detail
        return selected

    types, categories = options("partnerTypes"), options("categories")
    partners = labels(types, PARTNERS, "partnerTypeOther", "Please tell us how you want to partner.")
    deals = labels(categories, DEALS, "categoryOther", "Please tell us what else you deal in.")
    stores = labels(options("sellToday") if "shop" in types else [], {s: s for s in STORES},
                    "sellTodayOther", "Please tell us where else you sell.")
    if not partners or len(partners) != len(types):
        errors["partnerTypes"] = "Please choose how you want to partner."
    if not deals or len(deals) != len(categories):
        errors["categories"] = "Please choose what you deal in."
    apps = dict.fromkeys(app for key, app in APPS.items() if key in categories)

    name = clean("fullName")
    if len(name) < 2:
        errors["fullName"] = "Please enter your full name."
    email = text(data, "email").lower()
    if not email:
        errors["email"] = "Please enter your email."
    elif len(email) > 254 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]{2,}", email):
        errors["email"] = "Please enter a valid email."
    dial = DIAL.get(text(data, "phoneCountry").upper(), "")
    number = text(data, "phoneNational")
    digits = re.sub("[^0-9]", "", number).lstrip("0")
    if not dial:
        errors["phoneCountry"] = "Please choose a country code."
    if not number:
        errors["phone"] = "Please enter your phone number."
    elif dial and not (6 <= len(digits) <= 14 and 8 <= len(dial + digits) <= 15):
        errors["phone"] = "Please enter a valid phone number."
    country = text(data, "country")
    if country not in NAMES:
        errors["country"] = "Please choose your country."
    website = text(data, "website")
    if len(website) > 200:
        errors["website"] = "Please enter a shorter link."
    elif website:
        if not re.match("^https?://", website, re.I):
            website = "https://" + website
        try:
            parsed = urlsplit(website)
            host = parsed.hostname or ""
            if "." not in host or re.search(r"\s", host) or parsed.port == 0:
                raise ValueError
            website = parsed._replace(path=parsed.path or "/").geturl()
        except ValueError:
            errors["website"] = "Please enter a valid link."
    years = text(data, "years")
    if years not in ("Under 2", "2–5", "5–10", "10–20", "20+"):
        errors["years"] = "Please choose your years of experience."
    for key, limit, message in [
        ("fullName", 60, "enter a shorter name"),
        ("businessName", 100, "enter a shorter business or page name"),
        ("cityState", 80, "enter a shorter city and state"),
        ("specialties", 150, "keep specialties to 150 characters"),
        ("memberships", 150, "keep memberships to 150 characters"),
        ("notes", 500, "keep this to 500 characters"),
    ]:
        if len(text(data, key) if key == "notes" else clean(key)) > limit:
            errors[key] = "Please " + message + "."
    if data.get("consent") is not True:
        errors["consent"] = "Please agree so we can contact you about this application."
    row = {
        "Submitted at": datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        "Status": "New", "Full name": name, "Email": email, "Phone": "+" + dial + digits,
        "Country": country, "City and state": clean("cityState"), "Business or page": clean("businessName"),
        "Partner as": ", ".join(partners), "Deals in": ", ".join(deals), "Apps": ", ".join(apps),
        "Years of experience": years, "Website": website, "Specialties": clean("specialties"),
        "Memberships": clean("memberships"), "Sells today": ", ".join(stores), "Notes": text(data, "notes"),
    }
    return row, errors


def deliver(row):
    url = os.getenv("GOOGLE_SHEETS_WEBHOOK_URL")
    secret = os.getenv("GOOGLE_SHEETS_WEBHOOK_SECRET")
    if not url or not secret:
        return os.getenv("NODE_ENV") != "production"
    payload = json.dumps({"secret": secret, "row": row}).encode()
    req = Request(url, payload, {"Content-Type": "application/json"})
    with urlopen(req, timeout=15) as response:
        result = json.loads(response.read(65536))
        return isinstance(result, dict) and result.get("ok") is True


def submit(data, ip):
    first = (text(data, "fullName").split() or ["there"])[0]
    success = {"ok": True, "firstName": first}
    if text(data, "fax"):
        return 200, success
    row, errors = validate(data)
    if errors:
        return 400, {"error": "Please check the form and try again.", "errors": errors}
    try:
        elapsed = time.time() * 1000 - float(data.get("startedAt"))
    except (TypeError, ValueError, OverflowError):
        elapsed = 0
    if not 1500 <= elapsed <= 86400000:
        return 400, {"error": "Please wait a moment and try again."}
    if limited(ip):
        return 429, {"error": "Please wait a little while before sending another application."}
    try:
        if deliver(row):
            return 200, success
    except (OSError, ValueError):
        pass
    return 503, {"error": "We couldn't save your application. Please try again."}
