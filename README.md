# DulaZpot

A free, responsive music discovery website. Search songs, artists and albums, view metadata and artwork, then open a Spotify search for the selected result. **This is not a music player.**

## Files
- `index.html` — page structure
- `style.css` — responsive dark/emerald design
- `app.js` — search, filters, result cards and Spotify links

## Run locally
Open `index.html` in a browser. Search requires an internet connection.

## Publish free with GitHub Pages
1. Create a **new public repository** named `dulazpot` on GitHub.
2. Upload these four files (`index.html`, `style.css`, `app.js`, `README.md`) to the repository root. Upload the files themselves, not this ZIP.
3. Open **Settings → Pages**.
4. Under **Build and deployment**, select **Deploy from a branch**.
5. Select branch **main** and folder **/(root)**, then Save.
6. Wait for GitHub Pages to publish the site. The public URL will be shown in the Pages section.

## How search works
The first version uses Apple's public iTunes Search API for catalogue metadata and cover artwork. It does not require an API key or payment card. Clicking a result opens a Spotify search in a new tab/app using the song or artist title.

## Important limitations
- The iTunes catalogue is not identical to Spotify's catalogue, so it cannot guarantee every Spotify track will appear.
- The Spotify link opens a Spotify search for the matching title/artist, rather than claiming an exact Spotify track ID.
- Search requires an internet connection.
- No audio is streamed or played by DulaZpot.
- DulaZpot is independent and is not affiliated with Spotify or Apple.
