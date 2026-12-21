#!/usr/bin/env python3
"""Unit tests for the read-only official source connectivity probe."""
import importlib.util
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location(
    "education_source_diagnostics",
    ROOT / "scripts" / "diagnose-education-source-connectivity.py",
)
DIAGNOSTICS = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(DIAGNOSTICS)


class EducationSourceDiagnosticsTests(unittest.TestCase):
    def test_dns_failure_is_reported_without_attempting_tcp(self):
        with mock.patch.object(
            DIAGNOSTICS.socket, "getaddrinfo",
            side_effect=OSError("temporary name resolution failure"),
        ), mock.patch.object(DIAGNOSTICS.socket, "create_connection") as connect:
            result = DIAGNOSTICS.diagnose_host("www.men.gov.ma")
        self.assertEqual(result["dns"], "failed")
        self.assertEqual(result["tcp"], "not_run")
        self.assertEqual(result["tls"], "not_run")
        self.assertEqual(result["http"], "not_run")
        connect.assert_not_called()

    def test_empty_dns_result_is_not_reported_as_success(self):
        with mock.patch.object(
            DIAGNOSTICS.socket, "getaddrinfo", return_value=[]
        ), mock.patch.object(DIAGNOSTICS.socket, "create_connection") as connect:
            result = DIAGNOSTICS.diagnose_host("www.men.gov.ma")
        self.assertEqual(result["dns"], "failed")
        self.assertEqual(result["tcp"], "not_run")
        self.assertIn("no usable addresses", result["error"])
        connect.assert_not_called()

    def test_dns_lookup_timeout_is_bounded_and_reported(self):
        with mock.patch.object(
            DIAGNOSTICS, "DNS_TIMEOUT", 0.01
        ), mock.patch.object(
            DIAGNOSTICS.socket, "getaddrinfo",
            side_effect=lambda *args, **kwargs: __import__("time").sleep(0.1),
        ):
            result = DIAGNOSTICS.diagnose_host("www.men.gov.ma")
        self.assertEqual(result["dns"], "failed")
        self.assertIn("TimeoutError", result["error"])
        self.assertEqual(result["tcp"], "not_run")

    def test_tcp_failure_is_distinguished_from_dns_failure(self):
        address = (socket_family(), socket_type(), 6, "", ("192.0.2.10", 443))
        with mock.patch.object(
            DIAGNOSTICS.socket, "getaddrinfo", return_value=[address]
        ), mock.patch.object(
            DIAGNOSTICS.socket, "create_connection",
            side_effect=TimeoutError("connection timed out"),
        ):
            result = DIAGNOSTICS.diagnose_host("www.men.gov.ma")
        self.assertEqual(result["dns"], "ok")
        self.assertEqual(result["tcp"], "failed")
        self.assertEqual(result["tls"], "not_run")
        self.assertEqual(result["http"], "not_run")

    def test_result_contains_elapsed_time_and_error_context(self):
        with mock.patch.object(
            DIAGNOSTICS.socket, "getaddrinfo",
            side_effect=OSError("resolver unavailable"),
        ):
            result = DIAGNOSTICS.diagnose_host("emploi-public.ma")
        self.assertIn("duration_seconds", result)
        self.assertIn("OSError", result["error"])


def socket_family():
    import socket
    return socket.AF_INET


def socket_type():
    import socket
    return socket.SOCK_STREAM


if __name__ == "__main__":
    unittest.main()
