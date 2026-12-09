"""
Generate a local self-signed HTTPS certificate for DuplicateZero LAN development.

Private keys and certificates are saved inside backend/certs/ (excluded by .gitignore).
Usage:
    ./venv/bin/python generate_local_cert.py
    ./venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 \\
        --ssl-keyfile certs/localhost.key --ssl-certfile certs/localhost.crt
"""

from __future__ import annotations

import shutil
import socket
import subprocess
from pathlib import Path

CERTS_DIR = Path(__file__).resolve().parent / "certs"


def _detect_lan_ip() -> str:
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.connect(("8.8.8.8", 80))
        return sock.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        sock.close()


def generate_self_signed_cert() -> tuple[Path, Path]:
    """Create backend/certs/localhost.{key,crt} with localhost and current LAN IP SANs."""
    openssl = shutil.which("openssl")
    if not openssl:
        raise RuntimeError("openssl binary not found on PATH.")

    CERTS_DIR.mkdir(parents=True, exist_ok=True)
    key_path = CERTS_DIR / "localhost.key"
    cert_path = CERTS_DIR / "localhost.crt"
    san_conf = CERTS_DIR / "openssl_san.cnf"
    lan_ip = _detect_lan_ip()

    san_conf.write_text(
        "\n".join(
            [
                "[req]",
                "default_bits = 2048",
                "prompt = no",
                "default_md = sha256",
                "x509_extensions = v3_req",
                "distinguished_name = dn",
                "",
                "[dn]",
                "CN = DuplicateZero Local Companion",
                "",
                "[v3_req]",
                "subjectAltName = @alt_names",
                "",
                "[alt_names]",
                "DNS.1 = localhost",
                "IP.1 = 127.0.0.1",
                f"IP.2 = {lan_ip}",
            ]
        ),
        encoding="utf-8",
    )

    subprocess.run(
        [
            openssl,
            "req",
            "-x509",
            "-nodes",
            "-days",
            "365",
            "-newkey",
            "rsa:2048",
            "-keyout",
            str(key_path),
            "-out",
            str(cert_path),
            "-config",
            str(san_conf),
        ],
        check=True,
    )
    key_path.chmod(0o600)
    return key_path, cert_path


if __name__ == "__main__":
    k, c = generate_self_signed_cert()
    print(f"Generated local TLS key : {k}")
    print(f"Generated local TLS cert: {c}")
