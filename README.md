# SeungBin Hong

[Research profile](https://hongrizon.github.io/) · [CV (PDF)](SeungBin-Hong-CV.pdf) · [USD/KRW prediction intervals](https://hongrizon.github.io/usdkrw.html)

Both pages are static. Fonts and data are local. The profile, figures, methodology and forecast table work without JavaScript. JavaScript adds year and date selection, theme preferences and CSV export for a selected forecast.

## Open or share

- For a website, keep the repository together and open `index.html`. The homepage embeds the typefaces it needs. The exchange rate explorer, downloadable CV and other attachments are separate files.
- For an offline copy, move just [HongRizon.html](portable/HongRizon.html) anywhere. It includes the profile, explorer, PDF, citations, source data and Python coverage script. The CV button saves the embedded PDF. External publication, competition and social links require a connection.
- For an application, use [SeungBin-Hong-CV.pdf](SeungBin-Hong-CV.pdf). The website’s Print CV button opens a one-page version that retains the mock investment results. Find it in Contact on both desktop and mobile. The PDF is always available in the header. The PDF focuses on research and the two WorldQuant results.

## Color theme

Click the half-filled circle on either page to switch between light and dark. Your browser remembers the choice. Select **Use system theme** in the footer or Shift-click the circle to follow your device again. Both pages and the offline edition share the same controls.

## Quick start

Open `index.html` directly from a checkout, or rebuild both pages with Node.js 22 and serve the repository locally.

```sh
npm run build
python3 -m http.server 8000 --bind 127.0.0.1
```

Visit [the profile](http://127.0.0.1:8000/) or [the explorer](http://127.0.0.1:8000/usdkrw.html). The build uses the checked-in data and Node.js standard library. Only the development checks and image renderer require npm dependencies.

## Editing

| Change | Files |
| --- | --- |
| Research interests for the heading, metadata and share image | `INTERESTS` in `build.mjs` |
| Profile, publications, links and metadata | `src/index.template.html` |
| Shared typography and light, dark and print colors | `theme.css` |
| Theme controls, preference storage and system changes | `src/theme.mjs` |
| Profile layout, print styles and interactions | `src/profile.css`, `src/profile.js` |
| Offline edition and embedded downloads | `tools/portable.mjs` |
| Annual distributions | `tools/terrain.mjs` |
| Explorer, chart interaction and accessible table | `src/usdkrw.template.html` |
| Static chart, intervals, coverage and initial table | `tools/build-fx.mjs` |
| BibTeX files, mark, local Inter and Lora fonts and their licenses | `assets/` |

After editing, run `npm run build` and commit the sources alongside the regenerated `index.html`, `usdkrw.html` and `portable/HongRizon.html`. The entry point `build.mjs` checks every CSV row against the compressed JSON before building the explorer. The homepage takes its coverage figures directly from that build. It checks that both pages refer to the same snapshot. Keep the static and interactive calculations in sync when changing the model.

`SeungBin-Hong-CV.pdf` is a separate, one-page A4 document. Replace it manually when the CV changes. Check names, author order, dates, links and the corresponding BibTeX records against the profile. Run the build again after replacing it so the offline copy stays current. The browser print layout has its own tests.

Run `npm run images` after a build to refresh the share image and icons, then build again to update the icons in the offline copy. The share image is a historical snapshot. The scheduled data refresh leaves it and the PDF unchanged.

## Data and methods

The observations are Korean won per US dollar, starting 4 January 1999. The refresh script reads [Federal Reserve H.10](https://www.federalreserve.gov/releases/h10/hist/) rates from the [exchange-rates mirror](https://github.com/datasets/exchange-rates) with [FRED DEXKOUS](https://fred.stlouisfed.org/series/DEXKOUS) as a fallback. The weekly release can lag the dates shown. The repository stores a [readable CSV](data/usdkrw.csv) and a [lossless JSON representation](data/usdkrw.json) with the source, first value, date gaps and price changes in hundredths of a won.

- **Profile.** Each annual curve smooths that year's observations with a Gaussian kernel of bandwidth ₩16. All curves share a vertical scale. The range reports the observed minimum and maximum in the selected year. The SVG line simplification retains the sampled profile to within 0.12 vertical SVG units. The reported extrema are calculated directly from the CSV.
- **Explorer.** The homepage compares endpoint and full-path coverage. The default forecast is the last one with all 20 observations. “Latest” selects the last stored rate. A step advances one recorded observation, skipping missing dates. In the forecast table, the low and high bounds stack on small screens. A dash marks an observation that is not yet available.
- **Downloads.** Open “Method & data” for the Python script, the complete rate series and the selected forecast. The forecast filename includes the origin date. “Reproduce results” opens a separate check with the run command and expected counts in browsers that support HTML popovers. Without JavaScript the same files are available for the default forecast. The CSV keeps separate columns for each bound, with six decimal places. The table rounds values to two.
- **Model.** With log return `r[t] = log(P[t] / P[t−1])`, initialize variance with the mean of the first 20 squared returns. Then update `v[t] = 0.94 v[t−1] + 0.06 r[t]²`. At horizon `h`, the pointwise interval is `P[t] exp(± z √(h v[t]))`. The zero-drift normal approximation uses `z ≈ 0.674` for 50% and `1.645` for 90%. Only displayed annualized volatility uses `√252`.
- **Historical coverage.** For each eligible end date from 2000 onward, compare the actual rate with forecasts made one and 20 observations earlier. The third measure asks whether all 20 rates stayed inside their respective pointwise bands from the same origin. These windows overlap. A 90% pointwise interval provides no 90% guarantee for the whole path. The small chart on the profile links to the most recent completed 20-step path within the 260-observation view that left its 90% band and finished inside. Its first breach is marked in rust. The preview and the explorer use the same forecast origin. If no path qualifies, the link is omitted. This selection does not affect the estimates.

To reproduce the three coverage rates independently, run `python3 tools/usdkrw.py` with Python 3.9 or later. It reads the CSV directly and needs no third-party packages. For the two downloaded files, put `usdkrw.py` and `usdkrw.csv` together and run `python usdkrw.py`. The script reports the hit counts and shared denominator along with the three rates.

## Refreshing the snapshot

```sh
node tools/fetch-data.mjs --dry-run
node tools/fetch-data.mjs
npm run build
npm run validate
```

The fetcher checks ordering, plausible ranges and lossless encoding. It stops if the source goes backwards or changes the existing history. Investigate upstream revisions before replacing historical observations.

The [Update data workflow](.github/workflows/update-data.yml) runs Tuesday through Saturday at 09:17 UTC and can be started from GitHub Actions. When observations are added, it rebuilds and validates both pages, then commits both data files, both pages and the offline copy together. The workflow needs permission to push to its branch. It handles the repository update only. Check the configured Pages deployment separately.

## Development checks

Use Node.js 22, npm and a POSIX shell. Print checks use Poppler's `pdfinfo` and `pdftoppm` (`poppler-utils` on Debian and Ubuntu).

```sh
npm ci
npx playwright install --with-deps chromium
npm run build
npm run validate
npm run qa
npm run shots
```

To use a local Chromium executable, set `CHROMIUM_PATH` to its absolute path instead of downloading the Playwright browser.

- `validate` checks HTML against the repository's validation rules.
- `qa` checks static and interactive output, coverage against the CSV, chart and keyboard interactions, CSV downloads, themes, print layout and accessibility. The detail checks cover 18 viewport widths with and without JavaScript, including the 20th row, sticky headers, touch targets and keyboard dismissal. The offline test moves the exported file to a clean directory, blocks networking and compares its downloads with the source files.
- `shots` checks both documents at widths from 320 to 1920 pixels, including selected forced-color and JavaScript-disabled views. It also checks the profile header, coverage alignment, line wrapping and touch targets at intermediate widths. Inspect the screenshots and test PDFs in `qa/out/` before committing design changes.
