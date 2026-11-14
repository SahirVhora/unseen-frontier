#!/usr/bin/env python3
"""
Unseen Frontier — Daily Dynamic Source Regenerator
Fetches the latest under-the-radar AI & Science preprints/papers from:
  1. OpenAlex API (arXiv, bioRxiv, Nature, Science, etc.)
  2. arXiv Atom API (cs.AI, cs.LG, q-bio, cond-mat.mtrl-sci, physics)
  3. Hacker News Algolia API (to measure mainstream tech buzz)

Computes a Hidden Gem Score (high scholarly signal, low mainstream buzz)
and regenerates:
  - data.js
  - data.json
  - sitemap.xml
  - feed.xml
"""

from __future__ import annotations

import datetime as dt
import html
import json
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_JS_PATH = ROOT / "data.js"
DATA_JSON_PATH = ROOT / "data.json"
SITEMAP_PATH = ROOT / "sitemap.xml"
RSS_PATH = ROOT / "feed.xml"

USER_AGENT = "UnseenFrontierBot/1.0 (+https://github.com/unseen-frontier)"

TOPIC_QUERIES = [
    {
        "category": "ai",
        "categoryLabel": "AI & Interpretability",
        "query": "mechanistic interpretability sparse autoencoder",
        "arxiv_cat": "cs.LG",
    },
    {
        "category": "bio",
        "categoryLabel": "Bio & Genomics",
        "query": "genomic foundation model non-coding RNA editing",
        "arxiv_cat": "q-bio.GN",
    },
    {
        "category": "physics",
        "categoryLabel": "Quantum & Physics",
        "query": "ultrafast quantum transition topological graphene",
        "arxiv_cat": "cond-mat.mes-hall",
    },
    {
        "category": "materials",
        "categoryLabel": "Materials & Energy",
        "query": "autonomous synthesis perovskite alloy discovery",
        "arxiv_cat": "cond-mat.mtrl-sci",
    },
    {
        "category": "neuro",
        "categoryLabel": "Neuro & Biocomputing",
        "query": "cortical organoid active inference neuromorphic",
        "arxiv_cat": "q-bio.NC",
    },
    {
        "category": "metascience",
        "categoryLabel": "Meta-Science",
        "query": "science of science AI research novelty bibliometrics",
        "arxiv_cat": "cs.DL",
    },
]


def http_get_text(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def reconstruct_abstract(inv_idx: dict | None) -> str:
    if not inv_idx or not isinstance(inv_idx, dict):
        return ""
    words: dict[int, str] = {}
    for word, positions in inv_idx.items():
        for pos in positions:
            words[pos] = word
    text = " ".join(words[k] for k in sorted(words))
    return re.sub(r"\s+", " ", text).strip()


def fetch_hn_buzz(query: str) -> int:
    try:
        url = (
            "https://hn.algolia.com/api/v1/search?query="
            + urllib.parse.quote(query)
            + "&tags=story&hitsPerPage=5"
        )
        data = json.loads(http_get_text(url, timeout=10))
        return int(data.get("nbHits", 0))
    except Exception:
        return 0


def fetch_openalex(topic: dict) -> list[dict]:
    since = (dt.date.today() - dt.timedelta(days=120)).isoformat()
    url = (
        "https://api.openalex.org/works?"
        + urllib.parse.urlencode(
            {
                "search": topic["query"],
                "filter": f"from_publication_date:{since}",
                "sort": "publication_date:desc",
                "per-page": "4",
                "mailto": "unseen-frontier@example.org",
            }
        )
    )
    data = json.loads(http_get_text(url))
    out = []
    for w in data.get("results", []):
        title = (w.get("title") or "").strip()
        if not title:
            continue
        abstract = reconstruct_abstract(w.get("abstract_inverted_index"))
        if not abstract:
            abstract = (
                f"Recent {topic['categoryLabel']} research indexed by OpenAlex "
                f"exploring {topic['query']}."
            )
        doi_raw = w.get("doi") or ""
        doi = doi_raw.replace("https://doi.org/", "")
        oa_url = (w.get("open_access") or {}).get("oa_url") or doi_raw or w.get("id")
        venue = (
            ((w.get("primary_location") or {}).get("source") or {}).get("display_name")
            or "OpenAlex Preprint"
        )
        citations = int(w.get("cited_by_count") or 0)
        pub_date = (w.get("publication_date") or dt.date.today().isoformat())[:7]

        # Score: high novelty, low buzz
        hn_hits = fetch_hn_buzz(title[:60])
        awareness = min(45, 8 + hn_hits * 4 + min(citations, 20))
        impact = min(96, 78 + min(citations * 2, 14) + (4 if oa_url else 0))

        slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48]
        out.append(
            {
                "id": f"daily-{topic['category']}-{slug}",
                "featured": False,
                "isDaily": True,
                "category": topic["category"],
                "categoryLabel": topic["categoryLabel"],
                "title": title,
                "subtitle": abstract[:220] + ("..." if len(abstract) > 220 else ""),
                "date": pub_date,
                "readTime": "3 min",
                "impactScore": impact,
                "awarenessScore": awareness,
                "trl": 4,
                "badge": "Daily Radar",
                "tags": [topic["categoryLabel"], "Daily Auto-Sync", "OpenAlex"],
                "sourceName": venue,
                "sourceUrl": oa_url,
                "doi": doi or "arXiv/OpenAlex",
                "tldr": abstract[:380] + ("..." if len(abstract) > 380 else ""),
                "whyMissed": (
                    f"Newly published ({pub_date}) in {venue} with only {hn_hits} "
                    f"mainstream tech forum mentions so far."
                ),
                "plainEnglish": abstract[:460] + ("..." if len(abstract) > 460 else ""),
                "technical": (
                    f"Indexed via OpenAlex ({venue}). Citations: {citations}. "
                    f"Abstract excerpt: {abstract[:420]}"
                ),
                "metrics": {
                    "impact": f"Emerging {topic['categoryLabel']} signal",
                    "timeline": f"Published {pub_date}",
                    "bottleneck": "Early preprint / awaiting independent replication",
                },
            }
        )
    return out


def fetch_arxiv(topic: dict) -> list[dict]:
    url = (
        "http://export.arxiv.org/api/query?"
        + urllib.parse.urlencode(
            {
                "search_query": f"cat:{topic['arxiv_cat']}",
                "sortBy": "submittedDate",
                "sortOrder": "descending",
                "max_results": "2",
            }
        )
    )
    xml_text = http_get_text(url)
    root = ET.fromstring(xml_text)
    ns = {"atom": "http://www.w3.org/2005/Atom"}
    out = []
    for entry in root.findall("atom:entry", ns):
        title = re.sub(r"\s+", " ", (entry.findtext("atom:title", "", ns) or "")).strip()
        summary = re.sub(
            r"\s+", " ", (entry.findtext("atom:summary", "", ns) or "")
        ).strip()
        link = entry.findtext("atom:id", "", ns) or "https://arxiv.org/"
        published = (entry.findtext("atom:published", "", ns) or "")[:7]
        if not title:
            continue
        slug = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:48]
        out.append(
            {
                "id": f"arxiv-{topic['category']}-{slug}",
                "featured": False,
                "isDaily": True,
                "category": topic["category"],
                "categoryLabel": topic["categoryLabel"],
                "title": title,
                "subtitle": summary[:220] + ("..." if len(summary) > 220 else ""),
                "date": published or dt.date.today().strftime("%Y-%m"),
                "readTime": "3 min",
                "impactScore": 84,
                "awarenessScore": 10,
                "trl": 3,
                "badge": "Fresh arXiv",
                "tags": [topic["categoryLabel"], "arXiv", topic["arxiv_cat"]],
                "sourceName": f"arXiv ({topic['arxiv_cat']})",
                "sourceUrl": link,
                "doi": link.split("/abs/")[-1] if "/abs/" in link else "arXiv",
                "tldr": summary[:380] + ("..." if len(summary) > 380 else ""),
                "whyMissed": f"Fresh arXiv preprint in {topic['arxiv_cat']} ({published}) before media coverage.",
                "plainEnglish": summary[:460] + ("..." if len(summary) > 460 else ""),
                "technical": summary[:520] + ("..." if len(summary) > 520 else ""),
                "metrics": {
                    "impact": f"Frontier {topic['categoryLabel']} preprint",
                    "timeline": f"Submitted {published}",
                    "bottleneck": "Preprint stage — pending peer review",
                },
            }
        )
    return out


def load_existing_curated() -> dict:
    """Extract existing curated (non-daily) items from data.js."""
    if DATA_JSON_PATH.exists():
        data = json.loads(DATA_JSON_PATH.read_text(encoding="utf-8"))
        data["items"] = [i for i in data.get("items", []) if not i.get("isDaily")]
        return data

    raw = DATA_JS_PATH.read_text(encoding="utf-8")
    m = re.search(r"window\.FRONTIER_DATA\s*=\s*(\{.*\});\s*$", raw, re.DOTALL)
    if not m:
        raise RuntimeError("Could not parse window.FRONTIER_DATA in data.js")
    # Convert JS object keys if needed; data.js is valid JSON except unquoted keys
    # Fallback: evaluate via node if present, else parse from JSON
    text = m.group(1)
    # Quote unquoted JS object keys safely (outside string literals)
    text_json = re.sub(
        r'([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:',
        r'\1"\2":',
        text,
    )
    data = json.loads(text_json)
    data["items"] = [i for i in data.get("items", []) if not i.get("isDaily")]
    return data


def write_sitemap(items: list[dict], today: str) -> None:
    base_url = "https://sahirvhora.github.io/unseen-frontier/"
    urls = [
        f"""  <url>
    <loc>{base_url}</loc>
    <lastmod>{today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>"""
    ]
    for item in items[:30]:
        loc = f"{base_url}#signal={urllib.parse.quote(item['id'])}"
        urls.append(
            f"""  <url>
    <loc>{html.escape(loc)}</loc>
    <lastmod>{today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>"""
        )

    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(urls)
        + "\n</urlset>\n"
    )
    SITEMAP_PATH.write_text(xml, encoding="utf-8")


def write_rss(items: list[dict], today_rfc: str) -> None:
    base_url = "https://sahirvhora.github.io/unseen-frontier/"
    rss_items = []
    for item in items[:20]:
        link = f"{base_url}#signal={urllib.parse.quote(item['id'])}"
        rss_items.append(
            f"""    <item>
      <title>{html.escape(item['title'])}</title>
      <link>{html.escape(link)}</link>
      <guid isPermaLink="false">{html.escape(item['id'])}</guid>
      <description>{html.escape(item['tldr'])}</description>
      <category>{html.escape(item['categoryLabel'])}</category>
    </item>"""
        )

    rss = f"""<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0">
  <channel>
    <title>Unseen Frontier — AI &amp; Science Signal Observatory</title>
    <link>{base_url}</link>
    <description>Daily under-the-radar breakthroughs in AI and Science.</description>
    <lastBuildDate>{today_rfc}</lastBuildDate>
{chr(10).join(rss_items)}
  </channel>
</rss>
"""
    RSS_PATH.write_text(rss, encoding="utf-8")


def main() -> None:
    today = dt.date.today().isoformat()
    today_rfc = dt.datetime.now(dt.timezone.utc).strftime("%a, %d %b %Y %H:%M:%S +0000")

    base_data = load_existing_curated()
    curated_items = base_data["items"]
    seen_titles = {i["title"].lower() for i in curated_items}

    daily_items: list[dict] = []
    for topic in TOPIC_QUERIES:
        try:
            for item in fetch_openalex(topic)[:2]:
                if item["title"].lower() not in seen_titles:
                    seen_titles.add(item["title"].lower())
                    daily_items.append(item)
        except Exception as exc:
            print(f"[warn] OpenAlex fetch failed for {topic['category']}: {exc}")

        try:
            for item in fetch_arxiv(topic)[:1]:
                if item["title"].lower() not in seen_titles:
                    seen_titles.add(item["title"].lower())
                    daily_items.append(item)
        except Exception as exc:
            print(f"[warn] arXiv fetch failed for {topic['category']}: {exc}")

    base_data["lastUpdated"] = today
    base_data["dailyCount"] = len(daily_items)
    base_data["items"] = curated_items + daily_items

    json_str = json.dumps(base_data, indent=2, ensure_ascii=False)
    DATA_JSON_PATH.write_text(json_str + "\n", encoding="utf-8")
    DATA_JS_PATH.write_text(
        "/**\n * Unseen Frontier Data (Curated + Daily Auto-Synced Signals)\n"
        f" * Last updated: {today}\n */\n"
        f"window.FRONTIER_DATA = {json_str};\n",
        encoding="utf-8",
    )

    write_sitemap(base_data["items"], today)
    write_rss(base_data["items"], today_rfc)
    print(
        f"Updated Unseen Frontier: {len(curated_items)} curated + {len(daily_items)} daily signals."
    )


if __name__ == "__main__":
    main()
