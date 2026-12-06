"""Run against a staging DayQuid API. Creates and deletes its own synthetic account."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
import json
import secrets
from urllib.error import HTTPError
from urllib.request import Request, urlopen


def verify(origin):
    token = None

    def request(method, path, body=None, expected=200):
        headers = {"Content-Type": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        req = Request(origin.rstrip("/") + path, method=method, headers=headers,
                      data=json.dumps(body).encode() if body is not None else None)
        try:
            response = urlopen(req, timeout=15)
        except HTTPError as error:
            response = error
        with response:
            raw = response.read()
            if response.status not in (expected if isinstance(expected, tuple) else (expected,)):
                raise RuntimeError(f"{method} {path} returned {response.status}, expected {expected}")
            return response.status, json.loads(raw) if raw else None

    password = secrets.token_urlsafe(24)
    username = "calendar_test_" + secrets.token_hex(6)
    _, account = request("POST", "/auth/signup", {"username": username, "password": password}, 201)
    token = account["token"]
    print(f"Created rehearsal account {username}")
    try:
        url = "/me/calendar/v3"
        _, initial = request("GET", url)
        if initial != {"version": 3, "revision": 0, "data": None}:
            raise RuntimeError("Unexpected initial document")
        tag = {"id": "date", "name": "Date", "color": "#222222", "bg": "#ffccbb"}
        payee = {**tag, "id": "p", "name": "Restaurant", "pinned": True, "accent": False}
        child = {**tag, "id": "dinner", "name": "Dinner", "parent": "date"}
        entry = {"id": "e", "date": "2026-01-10", "amount": 12.5, "note": "",
                 "general": "date", "specific": "p", "context": ["date", "gift"]}
        plan = {"id": "plan", "startsOn": "2026-01-01", "amount": 4, "cadence": "monthly"}
        ledger = {"general": [tag, child], "specific": [payee],
                  "context": [tag, {**tag, "id": "gift", "name": "Gift"}], "entries": [entry],
                  "subscriptions": [{"id": "s", "general": "", "specific": "p", "context": ["gift"],
                                     "endsOn": "2026-03-01", "plans": [plan]}]}
        for revision in (0, 1):
            drafts = [deepcopy(ledger), deepcopy(ledger)]
            drafts[0]["entries"][0]["note"] = "A"
            drafts[1]["entries"][0]["note"] = "B"

            def write(data):
                return request("PUT", url, {"version": 3, "revision": revision, "data": data}, (200, 409))

            with ThreadPoolExecutor(max_workers=2) as pool:
                results = list(pool.map(write, drafts))
            if sorted(code for code, _ in results) != [200, 409]:
                raise RuntimeError("Concurrent saves did not produce exactly one winner")
            winner = next(i for i, (code, _) in enumerate(results) if code == 200)
            expected = {"version": 3, "revision": revision + 1, "data": drafts[winner]}
            if results[winner][1] != expected or request("GET", url)[1] != expected:
                raise RuntimeError("Stored ledger differs from the winning draft")
        request("PUT", "/me/calendar", ledger, 428)
        request("PUT", "/me/calendar/v2", {"version": 2, "revision": 2, "data": ledger}, 428)
        invalid = deepcopy(ledger)
        invalid["general"][0]["parent"] = "dinner"
        request("PUT", url, {"version": 3, "revision": 2, "data": invalid}, 422)
        incomplete = deepcopy(ledger)
        del incomplete["subscriptions"][0]["plans"]
        request("PUT", url, {"version": 3, "revision": 2, "data": incomplete}, 422)
        if request("GET", url)[1] != expected:
            raise RuntimeError("A rejected save changed the ledger")
        print("Passed creation and update races, reload, old-client rejection and incomplete-save rejection.")
    finally:
        request("DELETE", "/me", {"password": password}, 204)
        print("Removed rehearsal account")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("staging_api_origin")
    verify(parser.parse_args().staging_api_origin)
