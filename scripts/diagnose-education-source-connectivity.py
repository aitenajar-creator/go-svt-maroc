#!/usr/bin/env python3
"""Read-only DNS/TCP/TLS/HTTP diagnostics for configured official sources.

This probe never downloads announcement bodies, follows redirects, or changes
the publication feed. It emits one compact JSON record per allowlisted host.
"""
import json
import socket
import ssl
import time
import queue
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REGISTRY = ROOT / "education-updates-sources.json"
PHASE_TIMEOUT = 4
DNS_TIMEOUT = 5


def resolve_with_timeout(host, timeout=None):
    """Run getaddrinfo in a daemon thread so a stuck resolver cannot hang CI."""
    if timeout is None:
        timeout = DNS_TIMEOUT
    result_queue = queue.Queue(maxsize=1)

    def resolve():
        try:
            result_queue.put((True, socket.getaddrinfo(
                host, 443, type=socket.SOCK_STREAM
            )))
        except Exception as exc:
            result_queue.put((False, exc))

    worker = threading.Thread(target=resolve, daemon=True)
    worker.start()
    try:
        succeeded, value = result_queue.get(timeout=timeout)
    except queue.Empty:
        raise TimeoutError(f"DNS lookup exceeded {timeout}s")
    if not succeeded:
        raise value
    return value


def diagnose_host(host, timeout=None):
    if timeout is None:
        timeout = PHASE_TIMEOUT
    result = {"host": host, "dns": "not_run", "tcp": "not_run",
              "tls": "not_run", "http": "not_run"}
    started = time.monotonic()
    try:
        addresses = resolve_with_timeout(host)
        ips = list(dict.fromkeys(item[4][0] for item in (addresses or [])))
        if not ips:
            raise OSError("DNS lookup returned no usable addresses")
        result["dns"] = "ok"
        result["resolved_ips"] = ips[:6]
    except Exception as exc:
        result["dns"] = "failed"
        result["error"] = f"{type(exc).__name__}: {str(exc)[:240]}"
        result["duration_seconds"] = round(time.monotonic() - started, 3)
        return result

    last_error = None
    for ip in ips[:3]:
        raw = None
        wrapped = None
        try:
            raw = socket.create_connection((ip, 443), timeout=timeout)
            result["tcp"] = "ok"
            context = ssl.create_default_context()
            wrapped = context.wrap_socket(raw, server_hostname=host)
            result["tls"] = "ok"
            request = (
                f"HEAD / HTTP/1.1\r\nHost: {host}\r\n"
                "User-Agent: GOSVTMaroc-ConnectivityProbe/1.0\r\n"
                "Connection: close\r\n\r\n"
            )
            wrapped.settimeout(timeout)
            wrapped.sendall(request.encode("ascii"))
            status_line = wrapped.recv(512).split(b"\r\n", 1)[0].decode(
                "ascii", errors="replace"
            )
            result["http"] = "ok" if status_line.startswith("HTTP/") else "failed"
            result["http_status_line"] = status_line[:120]
            if result["http"] == "failed":
                result["error"] = "Unexpected HTTP status line"
            break
        except ssl.SSLError as exc:
            result["tls"] = "failed"
            last_error = exc
        except (OSError, TimeoutError) as exc:
            if result["tcp"] != "ok":
                result["tcp"] = "failed"
            elif result["tls"] == "not_run":
                result["tls"] = "failed"
            else:
                result["http"] = "failed"
            last_error = exc
        finally:
            if wrapped is not None:
                wrapped.close()
            elif raw is not None:
                raw.close()
    if last_error is not None and result["http"] != "ok":
        result["error"] = f"{type(last_error).__name__}: {str(last_error)[:240]}"
    result["duration_seconds"] = round(time.monotonic() - started, 3)
    return result


def main():
    config = json.loads(REGISTRY.read_text(encoding="utf-8"))
    hosts = sorted({
        host
        for source in config.get("feeds", [])
        for host in source.get("allowed_hosts", [])
    })
    failures = 0
    print("SOURCE_CONNECTIVITY_DIAGNOSTICS_BEGIN")
    for host in hosts:
        result = diagnose_host(host)
        if any(result.get(phase) != "ok" for phase in ("dns", "tcp", "tls", "http")):
            failures += 1
        print("SOURCE_CONNECTIVITY_DIAGNOSTIC " + json.dumps(
            result, ensure_ascii=False, sort_keys=True
        ))
    print(json.dumps({"hosts_checked": len(hosts), "hosts_with_failures": failures},
                     ensure_ascii=False, sort_keys=True))
    print("SOURCE_CONNECTIVITY_DIAGNOSTICS_END")


if __name__ == "__main__":
    main()
