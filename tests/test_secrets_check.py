#!/usr/bin/env python3
"""Tests for scripts/check-secrets.py (findings must never leak values)."""
import base64
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "secrets_check", ROOT / "scripts" / "check-secrets.py"
)
CHECK = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(CHECK)


def fake_jwt(role):
    def segment(payload):
        raw = json.dumps(payload, separators=(",", ":")).encode()
        return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
    return ".".join([
        segment({"alg": "HS256", "typ": "JWT"}),
        segment({"role": role, "iss": "supabase"}),
        "fakesignature",
    ])


class SecretsCheckTests(unittest.TestCase):
    def patterns(self, text):
        return {f["pattern"] for f in CHECK.scan_text(text, "fixture.txt")}

    def test_service_role_jwt_is_rejected(self):
        self.assertIn("jwt-service-role", self.patterns(fake_jwt("service_role")))

    def test_anon_jwt_is_allowed(self):
        self.assertEqual(self.patterns(fake_jwt("anon")), set())

    def test_unparsable_jwt_is_ignored(self):
        self.assertEqual(self.patterns("eyJnot.a.real.jwt"), set())

    def test_supabase_secret_key_is_rejected(self):
        token = "sb_" + "secret_" + "Ab1" * 10
        self.assertIn("supabase-secret-key", self.patterns(token))

    def test_publishable_key_is_allowed(self):
        token = "sb_" + "publishable_" + "Ab1" * 10
        self.assertEqual(self.patterns(token), set())

    def test_private_key_header_is_rejected(self):
        header = "-----BEGIN " + "PRIVATE KEY-----"
        self.assertIn("pem-private-key", self.patterns(header))

    def test_github_and_aws_shapes_are_rejected(self):
        self.assertIn("github-token", self.patterns("ghp_" + "Ab1" * 10))
        self.assertIn("aws-access-key-id", self.patterns("AKIA" + "A1" * 8))

    def test_findings_never_contain_matched_values(self):
        token = fake_jwt("service_role")
        findings = CHECK.scan_text(token, "fixture.txt")
        self.assertTrue(findings)
        self.assertNotIn(token, repr(findings))
        for finding in findings:
            self.assertEqual(set(finding), {"file", "line", "pattern"})


if __name__ == "__main__":
    unittest.main()
