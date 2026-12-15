"""Download public source documents to a separate cache for review."""

import argparse
import hashlib
import json
import re
import subprocess
import sys
import time
from pathlib import Path
from urllib.parse import urlsplit
from urllib.robotparser import RobotFileParser

HERE = Path(__file__).resolve().parent
CLIENT = "CivicLens-evidence/1.0"
SCRAPE = "https://api.firecrawl.dev/v2/scrape"


def request(url, payload=None):
    command = [
        "curl",
        "--disable",
        "--silent",
        "--show-error",
        "--location",
        "--max-redirs",
        "5",
        "--max-time",
        "75",
        "--max-filesize",
        "25000000",
        "--proto",
        "=https",
        "--user-agent",
        CLIENT,
        "--write-out",
        "%{http_code}",
    ]
    if payload:
        command.extend(
            [
                "--header",
                "Content-Type: application/json",
                "--data",
                json.dumps(payload),
            ]
        )
    result = subprocess.run([*command, url], capture_output=True, check=True)
    return int(result.stdout[-3:]), result.stdout[:-3]


def permitted(url, robots, last):
    origin = urlsplit(url)
    host = origin.netloc
    if host not in robots:
        status, data = request(f"https://{host}/robots.txt")
        rules = RobotFileParser()
        if status in (404, 410):
            rules.parse([])
        elif status == 200:
            rules.parse(data.decode("utf-8", "replace").splitlines())
        else:
            print(
                f"Skipping {host} after HTTP {status} for robots.txt", file=sys.stderr
            )
            robots[host] = None
            return False
        robots[host] = rules
    rules = robots[host]
    if not rules or not rules.can_fetch(CLIENT, url):
        return False
    delay = rules.crawl_delay(CLIENT) or 1
    remaining = delay - (time.monotonic() - last.get(host, -delay))
    if remaining > 0:
        time.sleep(remaining)
    last[host] = time.monotonic()
    return True


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument(
        "cache", type=Path, help="Directory for downloads. Existing files are retained."
    )
    cli.add_argument(
        "--firecrawl",
        action="store_true",
        help="Use the keyless Firecrawl endpoint for the five public Markdown sources only.",
    )
    cli.add_argument(
        "--only",
        nargs="+",
        metavar="FILENAME",
        help="Only fetch these entries from sources.json.",
    )
    args = cli.parse_args()
    manifest = json.loads((HERE / "sources.json").read_text())
    if args.only and not set(args.only) <= set(manifest):
        cli.error("Unknown source filename. See sources.json.")
    mode = "firecrawl" if args.firecrawl else "direct"
    chosen = {
        name: src
        for name, src in manifest.items()
        if src["method"] == mode and (not args.only or name in args.only)
    }
    if not chosen:
        cli.error("No sources selected for this method.")
    args.cache.mkdir(exist_ok=True, parents=True)
    robots, last, failed = {}, {}, []
    for filename, source in chosen.items():
        url = source["url"]
        if (
            not re.fullmatch(r"[\w-]+\.\w+", filename)
            or urlsplit(url).scheme != "https"
        ):
            raise ValueError(f"Unexpected source metadata for {filename}")
        target = args.cache / filename
        if not target.exists():
            try:
                if args.firecrawl:
                    status, data = request(
                        SCRAPE, {"url": url, "formats": ["markdown"]}
                    )
                elif permitted(url, robots, last):
                    status, data = request(url)
                else:
                    failed.append(filename)
                    continue
                if status == 429:
                    raise SystemExit(
                        f"Rate limit reached at {filename}. Stopped without retrying."
                    )
                if status != 200:
                    raise ValueError(f"HTTP {status}")
                if args.firecrawl:
                    response = json.loads(data)
                    if (
                        not response.get("success")
                        or response["data"]["metadata"].get("statusCode") != 200
                    ):
                        raise ValueError(
                            "Firecrawl did not retrieve a successful source document."
                        )
                    data = response["data"]["markdown"].encode()
                if not data:
                    raise ValueError("Empty document")
                with target.open("xb") as out:
                    out.write(data)
            except (
                subprocess.CalledProcessError,
                OSError,
                ValueError,
                KeyError,
            ) as exc:
                failed.append(filename)
                print(f"{filename}: {exc}", file=sys.stderr)
                continue
        match = hashlib.sha256(target.read_bytes()).hexdigest() == source["sha256"]
        print(
            filename,
            "matches snapshot"
            if match
            else "changed since snapshot, review before using",
        )
    if failed:
        raise SystemExit(f"Did not collect {', '.join(failed)}")


if __name__ == "__main__":
    main()
