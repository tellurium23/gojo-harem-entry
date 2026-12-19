import unittest
import xml.etree.ElementTree as ET
from unittest.mock import patch
from tempfile import TemporaryDirectory
from pathlib import Path
import build_sitemap as sm


def source(*urls):
    return ('<urlset xmlns="'+sm.NS+'">' + ''.join(
        '<url><loc>'+url+'</loc><lastmod>2026-12-01</lastmod></url>' for url in urls
    ) + '</urlset>').encode()


class Maps(unittest.TestCase):
    def test_only_public_article_locations(self):
        a = sm.ORACLE + "/post/abc-123"
        b = sm.ORACLE + "/post/quest-name"
        bad = ["/home", "/settings", "/post/a/b", "/post/k?token=hidden",
               "/black-store/seller", "/post/..", "/post/%2F", "/post/a#x", "/api/posts"]
        output, count = sm.article_map(source(b, a, b, 'https://wrong.example/post/x',
                                               *(sm.ORACLE + u for u in bad)))
        self.assertEqual(count, 2)
        self.assertEqual([x.text for x in ET.fromstring(output).findall('.//{*}loc')], [a,b])
        self.assertNotIn(b'lastmod', output)

    def test_disabled_empty_or_invalid(self):
        self.assertEqual(sm.article_map(source()), (None, 0))
        for raw in (b'<!DOCTYPE html><html/>',b'<urlset/>',b'<sitemapindex/>'):
            with self.assertRaises(ValueError):
                sm.article_map(raw)

    def test_entry_preserved(self):
        for raw, available in [(source(sm.ORACLE+'/post/a'),True),(source(),False)]:
            with TemporaryDirectory() as root, patch.object(sm,'get',return_value=raw):
                dst = Path(root) / 'entry'
                sm.build(dst)
                self.assertEqual((dst/sm.FILE).exists(), available)
                for name in ['index.html','entry.js','entry.css','.nojekyll']:
                    self.assertEqual((dst/name).read_bytes(), (Path('docs')/name).read_bytes())
