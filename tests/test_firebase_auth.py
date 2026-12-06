"""Integration tests against a disposable MariaDB schema. See docs/firebase-deployment.md."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from pathlib import Path
import time
import unittest
from unittest.mock import patch
from uuid import uuid4

import pymysql
from fastapi.testclient import TestClient

os.environ.setdefault("DB_PASSWORD", "unused-in-test")
import server
from verify_calendar_api import verify_calendar


class FirebaseCalendarTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        connect = pymysql.connect
        options = dict(unix_socket=os.environ["DAYQUID_TEST_SOCKET"],
                       user=os.getenv("DAYQUID_TEST_USER", "root"),
                       password=os.getenv("DAYQUID_TEST_PASSWORD", ""), charset="utf8mb4")
        schema = "dayquid_test_" + uuid4().hex
        with connect(**options) as conn, conn.cursor() as cur:
            cur.execute(f"CREATE DATABASE `{schema}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci")

        def drop_fixture():
            with connect(**options) as conn, conn.cursor() as cur:
                cur.execute(f"DROP DATABASE `{schema}`")
        cls.addClassCleanup(drop_fixture)

        def test_connection(**kwargs):
            return connect(**options, database=schema, cursorclass=pymysql.cursors.DictCursor)
        cls.enterClassContext(patch.object(server.pymysql, "connect", test_connection))
        with server.db() as conn, conn.cursor() as cur:
            cur.execute("""CREATE TABLE users (
                id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
                username VARCHAR(30) NOT NULL UNIQUE, password_hash VARCHAR(255) NOT NULL,
                first_name VARCHAR(50), last_name VARCHAR(50), is_active BOOLEAN NOT NULL DEFAULT 1,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, last_login_at DATETIME)""")
            cur.execute("""CREATE TABLE calendars (id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
                user_id BIGINT UNSIGNED NOT NULL, name VARCHAR(50) NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE)""")
            cur.execute("""CREATE TABLE calendar_documents (calendar_id BIGINT UNSIGNED PRIMARY KEY,
                data JSON NOT NULL, revision BIGINT UNSIGNED NOT NULL DEFAULT 1,
                FOREIGN KEY (calendar_id) REFERENCES calendars(id) ON DELETE CASCADE)""")
            migrations = Path(__file__).resolve().parents[1] / "migrations"
            for name in ("002-firebase-auth.sql", "003-profile-setup.sql"):
                migration = (migrations / name).read_text()
                cur.execute(migration)
                cur.execute(migration)

    def setUp(self):
        self.client = self.enterContext(TestClient(server.app))
        self.claims = {"uid": uuid4().hex, "email": f"{uuid4().hex}@example.com",
                       "email_verified": True, "auth_time": int(time.time())}
        self.verify = self.enterContext(patch.object(server.auth, "verify_id_token", return_value=self.claims))
        self.client.headers["Authorization"] = "Bearer mock-firebase-token"

    def query(self, sql, args=()):
        with server.db() as conn, conn.cursor() as cur:
            cur.execute(sql, args)
            return list(cur.fetchall()) if cur.description else cur.lastrowid

    def legacy(self, **kwargs):
        return self.query("INSERT INTO users (username,email,password_hash,is_active) VALUES (%s,%s,'legacy',%s)",
                          (uuid4().hex[:20], kwargs.get("email", self.claims["email"]), kwargs.get("active", True)))

    def test_unverified_blocked_before_database(self):
        with patch.object(server, "db", side_effect=AssertionError("unverified request reached storage")):
            for flag in (False, None, 1, "true"):
                self.claims["email_verified"] = flag
                for method, path in [("GET", "/me"), ("GET", "/me/calendar/v3"), ("PUT", "/me/calendar/v3")]:
                    r = self.client.request(method, path, json={"version": 3, "revision": 0, "data": {}})
                    self.assertEqual(r.status_code, 403)
                    self.assertEqual(r.json()["detail"], "Please verify your email address before continuing.")
        self.verify.assert_called_with("mock-firebase-token", check_revoked=True)

    def test_invalid_or_missing_token(self):
        self.verify.side_effect = server.auth.InvalidIdTokenError("invalid token")
        self.assertEqual(self.client.get("/me").status_code, 401)
        del self.client.headers["Authorization"]
        self.assertEqual(self.client.get("/me").status_code, 401)
        self.verify.assert_called_once()

    def test_concurrent_first_login_and_versioned_calendar(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            responses = list(pool.map(lambda _: self.client.get("/me"), range(4)))
        self.assertEqual([r.status_code for r in responses], [200] * 4)
        ids = {r.json()["id"] for r in responses}
        self.assertEqual(len(ids), 1)
        self.assertEqual(len(self.query("SELECT id FROM calendars WHERE user_id=%s AND name='Main'", (ids.pop(),))), 1)

        def request(method, path, body=None, expected=200):
            r = self.client.request(method, path, json=body)
            self.assertIn(r.status_code, expected if isinstance(expected, tuple) else (expected,), r.text)
            return r.status_code, r.json()
        verify_calendar(request)
        self.claims.update(uid=uuid4().hex, email="other@example.com")
        self.assertEqual(self.client.get("/me/calendar/v3").json(), {"version": 3, "revision": 0, "data": None})

    def test_link_preserves_identity_profile_calendar_and_revision(self):
        user_id = self.legacy(email=self.claims["email"].upper())
        calendar_id = self.query("INSERT INTO calendars (user_id,name) VALUES (%s,'Existing')", (user_id,))
        ledger = dict(general=[], specific=[], context=[], subscriptions=[], entries=[
            dict(id="old", date="2025-05-12", amount=7, general="", specific="", context=[], note="Legacy")])
        self.query("INSERT INTO calendar_documents VALUES (%s,%s,9)", (calendar_id, json.dumps(ledger)))
        profile = self.client.get("/me").json()
        self.assertEqual(profile["id"], user_id)
        self.assertFalse(profile["needs_profile_setup"])
        self.assertEqual(self.client.get("/me/calendar/v3").json(), {"version": 3, "data": ledger, "revision": 9})
        self.assertEqual(self.query("SELECT id FROM calendars WHERE user_id=%s", (user_id,)), [{"id": calendar_id}])
        self.claims["email"] = "changed@example.com"
        self.assertEqual(self.client.get("/me").json()["id"], user_id)
        self.assertEqual(self.client.patch("/me", json={"email": "unverified@example.com"}).status_code, 422)
        self.claims["uid"] = self.claims["uid"].upper()
        self.assertEqual(self.client.get("/me").status_code, 409)

    def test_first_time_profile_setup_checks_availability_and_persists(self):
        self.claims["firebase"] = {"sign_in_provider": "google.com"}
        legacy_id = self.legacy(email="legacy-onboarding@example.com")
        taken = self.query("SELECT username FROM users WHERE id=%s", (legacy_id,))[0]["username"]

        initial = self.client.get("/me").json()
        self.assertTrue(initial["needs_profile_setup"])
        self.assertFalse(self.client.get("/auth/check-username", params={"username": taken.upper()}).json()["available"])
        self.assertTrue(self.client.get("/auth/check-username", params={"username": "new_profile"}).json()["available"])

        endpoint = "/me/profile-setup"
        self.assertEqual(self.client.put(endpoint, json={"username": "new_profile", "first_name": " "}).status_code, 422)
        self.assertEqual(self.client.put(endpoint, json={"username": taken.upper(), "first_name": "Sam"}).status_code, 409)
        self.assertTrue(self.client.get("/me").json()["needs_profile_setup"])

        profile = self.client.put(endpoint, json={
            "username": "new_profile", "first_name": " Sam ", "last_name": " Rivera ",
        }).json()
        self.assertEqual(profile["id"], initial["id"])
        self.assertEqual(profile["username"], "new_profile")
        self.assertEqual(profile["first_name"], "Sam")
        self.assertEqual(profile["last_name"], "Rivera")
        self.assertFalse(profile["needs_profile_setup"])
        self.assertEqual(self.client.get("/me").json(), profile)
        self.assertEqual(self.client.put(endpoint, json={"username": "ignored", "first_name": "Other"}).json(), profile)

    def test_inactive_and_collation_equivalent_emails_cannot_link(self):
        self.legacy(active=False)
        self.assertEqual(self.client.get("/me").status_code, 403)
        self.legacy(email="tést@example.com")
        self.claims["email"] = "test@example.com"
        self.assertEqual(self.client.get("/me").status_code, 409)
        self.assertEqual(self.query("SELECT id FROM users WHERE firebase_uid=%s", (self.claims["uid"],)), [])

    def test_delete_requires_recent_firebase_authentication(self):
        with patch.object(server.auth, "delete_user") as delete:
            self.claims["auth_time"] -= 600
            self.assertEqual(self.client.delete("/me").status_code, 403)
            delete.assert_not_called()
            self.claims["auth_time"] = int(time.time())
            self.assertEqual(self.client.delete("/me").status_code, 204)
            delete.assert_called_once_with(self.claims["uid"])
            self.assertEqual(self.query("SELECT id FROM users WHERE firebase_uid=%s", (self.claims["uid"],)), [])
