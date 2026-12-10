const form = document.querySelector("#search-form");
const input = document.querySelector("#search-input");
const resultsEl = document.querySelector("#results");
const statusEl = document.querySelector("#status");
const titleEl = document.querySelector("#result-title");
const kickerEl = document.querySelector("#result-kicker");
const countEl = document.querySelector("#result-count");
const moreBtn = document.querySelector("#load-more");
const filters = [...document.querySelectorAll(".filter")];
let activeType = "all", currentTerm = "", allResults = [], shown = 0;
const PAGE_SIZE = 24;

function spotifySearchUrl(term) {
  return "https://open.spotify.com/search/" + encodeURIComponent(term);
}
function spotifyItemUrl(item) {
  // Spotify catalog IDs are not supplied by the public iTunes Search endpoint.
  // Search Spotify using the exact title + artist instead of inventing a track URL.
  const query = [item.trackName || item.collectionName || "", item.artistName || ""].filter(Boolean).join(" ");
  return spotifySearchUrl(query);
}
function escapeHtml(value="") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function yearOf(date) {
  if (!date) return "";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : d.getFullYear();
}
function itemType(item) {
  if (item.wrapperType === "artist") return "artist";
  if (item.wrapperType === "collection") return "album";
  return "song";
}
function filteredResults() {
  return activeType === "all" ? allResults : allResults.filter(x => itemType(x) === activeType);
}
function render(reset=false) {
  const list = filteredResults();
  if (reset) { shown = 0; resultsEl.innerHTML = ""; }
  const next = list.slice(shown, shown + PAGE_SIZE);
  next.forEach(item => {
    const type = itemType(item);
    const name = type === "artist" ? item.artistName : (item.trackName || item.collectionName || "Unknown title");
    const subtitle = type === "artist" ? (item.primaryGenreName || "Artist") : (item.artistName || "Unknown artist");
    const album = type === "song" ? (item.collectionName || "") : (type === "album" ? "Album" : "");
    const image = item.artworkUrl100 ? item.artworkUrl100.replace("100x100bb", "400x400bb") : "";
    const year = yearOf(item.releaseDate);
    const query = type === "artist" ? item.artistName : [item.trackName || item.collectionName, item.artistName].filter(Boolean).join(" ");
    const card = document.createElement("article");
    card.className = "music-card";
    card.innerHTML = `
      <div class="cover-wrap">${image ? `<img class="cover" loading="lazy" src="${escapeHtml(image)}" alt="${escapeHtml(name)} cover">` : `<div class="cover-placeholder">♫</div>`}
        <span class="card-type">${escapeHtml(type)}</span>
      </div>
      <h3 title="${escapeHtml(name)}">${escapeHtml(name)}</h3>
      <div class="artist" title="${escapeHtml(subtitle)}">${escapeHtml(subtitle)}</div>
      ${album ? `<div class="album" title="${escapeHtml(album)}">${escapeHtml(album)}</div>` : ""}
      <div class="card-bottom"><span class="year">${year || (type === "artist" ? "Artist" : "")}</span>
        <a class="spotify-link" href="${spotifySearchUrl(query)}" target="_blank" rel="noopener noreferrer" aria-label="Find ${escapeHtml(name)} on Spotify">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.8A10.2 10.2 0 1 0 12 22.2 10.2 10.2 0 0 0 12 1.8Zm4.68 14.7a.64.64 0 0 1-.88.21c-2.42-1.48-5.46-1.81-9.04-.99a.64.64 0 1 1-.29-1.25c3.92-.9 7.29-.52 10 1.15.3.18.4.58.21.88Zm1.25-2.78a.8.8 0 0 1-1.1.26c-2.77-1.7-6.99-2.2-10.26-1.2a.8.8 0 1 1-.47-1.53c3.74-1.13 8.39-.58 11.57 1.37.38.23.5.72.26 1.1Zm.11-2.9c-3.32-1.97-8.8-2.15-11.97-1.19a.96.96 0 1 1-.56-1.83c3.64-1.1 9.68-.89 13.5 1.38a.96.96 0 0 1-.97 1.65Z"/></svg>
          Spotify ↗
        </a>
      </div>`;
    resultsEl.appendChild(card);
  });
  shown += next.length;
  countEl.textContent = `${list.length} result${list.length === 1 ? "" : "s"}`;
  moreBtn.classList.toggle("hidden", shown >= list.length || list.length === 0);
  statusEl.classList.toggle("hidden", list.length > 0);
  if (!list.length) {
    statusEl.innerHTML = `<div class="status-icon">⌕</div><h3>No results in this category.</h3><p>Try another filter or a different search.</p>`;
  }
}
async function search(term) {
  currentTerm = term.trim();
  if (!currentTerm) return;
  input.value = currentTerm;
  titleEl.textContent = `Results for “${currentTerm}”`;
  kickerEl.textContent = "MUSIC SEARCH";
  countEl.textContent = "";
  resultsEl.innerHTML = "";
  moreBtn.classList.add("hidden");
  statusEl.classList.remove("hidden");
  statusEl.innerHTML = `<div class="status-icon">⌕</div><h3>Finding your music...</h3><p>Searching the music catalogue.</p>`;
  try {
    // Public Apple/iTunes Search API: no API key or payment card required.
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(currentTerm)}&media=music&entity=song,musicArtist,album&limit=200&country=LK`;
    const response = await fetch(url);
    if (!response.ok) throw new Error("Search service is temporarily unavailable.");
    const data = await response.json();
    allResults = (data.results || []).filter(x => x.wrapperType === "track" || x.wrapperType === "artist" || x.wrapperType === "collection");
    allResults.sort((a,b) => {
      const score = x => (x.wrapperType === "track" ? 0 : x.wrapperType === "artist" ? 1 : 2);
      return score(a) - score(b);
    });
    if (!allResults.length) {
      statusEl.innerHTML = `<div class="status-icon">♫</div><h3>No matches found.</h3><p>Try another spelling, artist name, or a shorter search.</p>`;
      statusEl.classList.remove("hidden");
      countEl.textContent = "0 results";
      return;
    }
    render(true);
    try {
      const recent = JSON.parse(localStorage.getItem("dulazpot-recent") || "[]");
      localStorage.setItem("dulazpot-recent", JSON.stringify([currentTerm, ...recent.filter(x => x.toLowerCase() !== currentTerm.toLowerCase())].slice(0,8)));
    } catch {}
  } catch (error) {
    statusEl.innerHTML = `<div class="status-icon">!</div><h3>Couldn't load results.</h3><p class="status-error">${escapeHtml(error.message)} Check your connection and try again.</p>`;
    statusEl.classList.remove("hidden");
  }
}
form.addEventListener("submit", e => { e.preventDefault(); search(input.value); });
filters.forEach(button => button.addEventListener("click", () => {
  filters.forEach(x => x.classList.toggle("active", x === button));
  activeType = button.dataset.type;
  if (currentTerm && allResults.length) render(true);
}));
document.querySelectorAll("[data-query]").forEach(button => button.addEventListener("click", () => search(button.dataset.query)));
moreBtn.addEventListener("click", () => render(false));
