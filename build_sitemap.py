"""Build the Pages artifact. Never store article lists in source control."""
from pathlib import Path
from urllib.request import Request, HTTPRedirectHandler, build_opener
from urllib.error import URLError
import gzip
import os
import re
import shutil
import sys
import time
import xml.etree.ElementTree as ET

ORACLE = "https://168.110.42.16"
ENTRY = "https://tellurium23.github.io/gojo-harem-entry/"
FILE = "sitemap-posts.xml"
NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
LIMIT = 10000000
POST = re.compile(re.escape(ORACLE) + r"/post/[a-zA-Z0-9_-]{1,180}")
ET.register_namespace("", NS)


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def get(url):
    req = Request(url, headers={"Accept-Encoding": "gzip", "User-Agent": "GojoHarem-PublicSitemap/1.0"})
    with build_opener(Direct()).open(req, timeout=18) as res:
        if res.status != 200 or 'noindex' in res.headers.get('X-Robots-Tag', '').lower():
            raise ValueError("not available for indexing")
        if res.headers.get_content_type() not in ("application/xml", "text/xml"):
            raise ValueError("expected XML")
        stream = gzip.GzipFile(fileobj=res) if res.headers.get("Content-Encoding") == "gzip" else res
        body = stream.read(LIMIT+1)
        if len(body) > LIMIT:
            raise ValueError("response too large")
        return body


def article_map(raw):
    if b'<!' in raw:
        raise ValueError("unexpected XML declaration")
    source = ET.fromstring(raw)
    if source.tag != f"{{{NS}}}urlset":
        raise ValueError("expected a sitemap")
    urls = set()
    for item in source.findall(f"{{{NS}}}url"):
        url = item.findtext(f"{{{NS}}}loc", "")
        if POST.fullmatch(url):
            urls.add(url)
    if not urls:
        return None, 0
    if len(urls) > 50000:
        raise ValueError("split the sitemap")
    root = ET.Element(f"{{{NS}}}urlset")
    for url in sorted(urls):
        child = ET.SubElement(root, f"{{{NS}}}url")
        ET.SubElement(child, f"{{{NS}}}loc").text = url
    ET.indent(root)
    return ET.tostring(root, encoding="utf-8", xml_declaration=True) + b"\n", len(urls)


def build(destination):
    # Only the existing public entry and its assets are copied.
    shutil.copytree(Path(__file__).resolve().parent / "docs", destination)
    target = destination / FILE
    if target.exists():
        raise ValueError("article map must never be checked in")
    body, count = None, 0
    for attempt in range(2):
        try:
            body, count = article_map(get(ORACLE + "/sitemap.xml"))
            break
        except (URLError, OSError, ValueError, ET.ParseError, EOFError) as err:
            print("Sitemap unavailable:", type(err).__name__)
            if not attempt:
                time.sleep(2)
    if body:
        target.write_bytes(body)
    print("Public article URLs:", count)
    # If indexing stops, the next publication removes the mirror and retains the entrance.
    changed = True
    if os.environ.get("GITHUB_EVENT_NAME") == "schedule":
        try:
            changed = get(ENTRY + FILE) != body
        except (URLError, OSError, ValueError, EOFError) as err:
            changed = not (getattr(err, "code", None) == 404 and not body)
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as out:
            print("changed=" + str(changed).lower(), file=out)
            print("articles=" + str(count), file=out)


if __name__ == "__main__":
    build(Path(sys.argv[1]))
