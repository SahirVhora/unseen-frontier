# Unseen Frontier: AI & Science Signal Observatory

A zero-dependency, SEO-optimized web observatory for discovering ongoing breakthroughs in AI and Science that most people aren't aware of yet, **auto-regenerated daily via GitHub Actions** and hosted on **GitHub Pages**.

[**Explore the science observatory**](https://sahirvhora.github.io/unseen-frontier/)

## Features
- **Daily Auto-Sync (`scripts/update_feed.py`)**: GitHub Actions runs every day at `06:00 UTC` to fetch the latest under-the-radar papers from **OpenAlex**, **arXiv**, and **Hacker News**, scores them for *High Signal / Low Buzz*, and regenerates `data.js`, `data.json`, `sitemap.xml`, and `feed.xml`.
- **Interactive Signal vs. Hype Matrix**: Visual SVG scatter plot highlighting high-impact, low-awareness breakthroughs.
- **Dual-Depth Reader Drawer**: Toggle between **Plain English** and **Technical Depth**, inspect TRL readiness, copy citations, and share deep-linked URLs (`#signal=<id>`).
- **Live Preprint & Research Radar**: Real-time browser search across OpenAlex, Europe PMC, and Hacker News.
- **Full SEO & PWA Ready**: Open Graph & Twitter Cards, JSON-LD `CollectionPage` schema, `sitemap.xml`, `robots.txt`, RSS `feed.xml`, `manifest.json`, and `.nojekyll`.

## Deploy to GitHub Pages (Access From Anywhere)

1. Create a new empty repository on GitHub (e.g., `unseen-frontier`).
2. Push this folder to GitHub:
   ```bash
   cd /Users/sahirvhora/Code/sapsf/frontier-radar
   git remote add origin https://github.com/<YOUR_USERNAME>/unseen-frontier.git
   git push -u origin main
   ```
3. In your GitHub repository, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Go to **Settings → Actions → General → Workflow permissions** and select **Read and write permissions** (so the daily cron job can commit fresh signals).
5. Trigger **Actions → Daily Frontier Sync & GitHub Pages Deploy → Run workflow** once, or wait for the next daily `06:00 UTC` run!
6. *(Optional SEO polish)*: Update the `https://unseen-frontier.github.io/` URL in `index.html` (`rel="canonical"`), `robots.txt`, and `scripts/update_feed.py` to match your actual `https://<YOUR_USERNAME>.github.io/<REPO_NAME>/` URL.
