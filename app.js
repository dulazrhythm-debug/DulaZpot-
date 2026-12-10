
const form = document.querySelector("#search-form");
const input = document.querySelector("#search-input");
const resultsEl = document.querySelector("#results");
const statusEl = document.querySelector("#status");
const titleEl = document.querySelector("#result-title");
const kickerEl = document.querySelector("#result-kicker");
const countEl = document.querySelector("#result-count");
const moreBtn = document.querySelector("#load-more");
const filters = [...document.querySelectorAll(".filter")];

let activeType = "all";
let currentTerm = "";
let allResults = [];
let shown = 0;
let requestNumber = 0;

const PAGE_SIZE = 24;

function normalize(value = "") {
  return String(value)
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function itemType(item) {
  if (item.wrapperType === "artist") return "artist";
  if (item.wrapperType === "collection") return "album";
  return "song";
}

function yearOf(date) {
  if (!date) return "";
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? "" : d.getFullYear();
}

function scoreText(value, query) {
  const text = normalize(value);
  const q = normalize(query);

  if (!text || !q) return 0;
  if (text === q) return 120;
  if (text.startsWith(q)) return 90;
  if (text.includes(q)) return 70;

  const words = q.split(" ").filter(Boolean);
  const matched = words.filter(w => text.includes(w)).length;

  return words.length ? matched / words.length * 45 : 0;
}

function relevance(item, query) {
  const type = itemType(item);

  const title = type === "artist"
    ? item.artistName
    : item.trackName || item.collectionName || "";

  const artist = item.artistName || "";
  const album = item.collectionName || "";

  const titleScore = scoreText(title, query);
  const artistScore = scoreText(artist, query);
  const albumScore = scoreText(album, query);

  if (type === "artist") return titleScore + 12;

  if (type === "song") {
    return Math.max(
      titleScore,
      artistScore + 8,
      albumScore - 8
    );
  }

  return Math.max(titleScore, artistScore - 12);
}

// Spotify search with song and artist information.
// Exact Spotify track IDs are not available from the iTunes catalogue.
function spotifySearchUrl(item) {
  const type = itemType(item);

  const title = type === "artist"
    ? item.artistName || ""
    : item.trackName || item.collectionName || "";

  const artist = type === "artist"
    ? ""
    : item.artistName || "";

  const query = [
    `${type}:"${title}"`,
    artist ? `artist:"${artist}"` : ""
  ].filter(Boolean).join(" ");

  return "https://open.spotify.com/search/" +
    encodeURIComponent(query);
}

function filteredResults() {
  return activeType === "all"
    ? allResults
    : allResults.filter(x => itemType(x) === activeType);
}

function render(reset = false) {
  const list = filteredResults();

  if (reset) {
    shown = 0;
    resultsEl.innerHTML = "";
  }

  const next = list.slice(shown, shown + PAGE_SIZE);

  next.forEach(item => {
    const type = itemType(item);

    const name = type === "artist"
      ? item.artistName
      : item.trackName || item.collectionName || "Unknown title";

    const subtitle = type === "artist"
      ? item.primaryGenreName || "Artist"
      : item.artistName || "Unknown artist";

    const album = type === "song"
      ? item.collectionName || ""
      : type === "album" ? "Album" : "";

    const image = item.artworkUrl100
      ? item.artworkUrl100.replace(/100x100bb/g, "400x400bb")
      : "";

    const spotifyUrl = spotifySearchUrl(item);

    const card = document.createElement("article");
    card.className = "music-card";

    card.innerHTML = `
      <div class="cover-wrap">
        ${image
          ? `<img class="cover" loading="lazy"
              src="${escapeHtml(image)}"
              alt="${escapeHtml(name)} cover">`
          : `<div class="cover-placeholder">♫</div>`
        }
        <span class="card-type">${escapeHtml(type)}</span>
      </div>

      <h3 title="${escapeHtml(name)}">
        ${escapeHtml(name)}
      </h3>

      <div class="artist">
        ${escapeHtml(subtitle)}
      </div>

      ${album ? `<div class="album">${escapeHtml(album)}</div>` : ""}

      <div class="card-bottom">
        <span class="year">${yearOf(item.releaseDate) || ""}</span>

        <a class="spotify-link"
           href="${escapeHtml(spotifyUrl)}"
           target="_blank"
           rel="noopener noreferrer">

          Spotify ↗
        </a>
      </div>
    `;

    resultsEl.appendChild(card);
  });

  shown += next.length;

  countEl.textContent =
    `${list.length} result${list.length === 1 ? "" : "s"}`;

  moreBtn.classList.toggle(
    "hidden",
    shown >= list.length || list.length === 0
  );

  statusEl.classList.toggle("hidden", list.length > 0);

  if (!list.length) {
    statusEl.innerHTML = `
      <div class="status-icon">⌕</div>
      <h3>No results in this category.</h3>
      <p>Try another search.</p>
    `;
  }
}

async function requestCatalog(term, country) {
  const url =
    `https://itunes.apple.com/search?term=${encodeURIComponent(term)}` +
    `&media=music&entity=song,musicArtist,album&limit=200&country=${country}`;

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("Music catalogue unavailable.");
  }

  const data = await response.json();
  return data.results || [];
}

async function search(term) {
  currentTerm = term.trim();

  if (!currentTerm) return;

  const thisRequest = ++requestNumber;

  input.value = currentTerm;

  titleEl.textContent = `Results for "${currentTerm}"`;
  kickerEl.textContent = "MUSIC SEARCH";

  countEl.textContent = "";
  resultsEl.innerHTML = "";

  moreBtn.classList.add("hidden");
  statusEl.classList.remove("hidden");

  statusEl.innerHTML = `
    <div class="status-icon">⌕</div>
    <h3>Finding your music...</h3>
    <p>Searching music catalogue.</p>
  `;

  try {
    let results = await requestCatalog(currentTerm, "LK");

    if (thisRequest !== requestNumber) return;

    if (results.length < 12) {
      const extra = await requestCatalog(currentTerm, "US");

      if (thisRequest !== requestNumber) return;

      results = results.concat(extra);
    }

    const seen = new Set();

    allResults = results.filter(item => {
      if (!["track", "artist", "collection"].includes(item.wrapperType)) {
        return false;
      }

      const key = `${item.wrapperType}:${
        item.trackId || item.artistId || item.collectionId || ""
      }`;

      if (seen.has(key)) return false;

      seen.add(key);
      return true;
    });

    allResults.sort((a, b) => {
      const difference =
        relevance(b, currentTerm) - relevance(a, currentTerm);

      if (difference) return difference;

      const rank = x =>
        x.wrapperType === "track" ? 0 :
        x.wrapperType === "artist" ? 1 : 2;

      return rank(a) - rank(b);
    });

    if (!allResults.length) {
      statusEl.innerHTML = `
        <div class="status-icon">♫</div>
        <h3>No matches found.</h3>
        <p>Try another spelling or artist name.</p>
      `;

      countEl.textContent = "0 results";
      return;
    }

    render(true);

    try {
      const recent = JSON.parse(
        localStorage.getItem("dulazpot-recent") || "[]"
      );

      localStorage.setItem(
        "dulazpot-recent",
        JSON.stringify([
          currentTerm,
          ...recent.filter(
            x => normalize(x) !== normalize(currentTerm)
          )
        ].slice(0, 8))
      );
    } catch {}

  } catch (error) {
    if (thisRequest !== requestNumber) return;

    statusEl.innerHTML = `
      <div class="status-icon">!</div>
      <h3>Couldn't load results.</h3>
      <p>${escapeHtml(error.message)}</p>
    `;
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  search(input.value);
});

filters.forEach(button => {
  button.addEventListener("click", () => {
    filters.forEach(filter => {
      filter.classList.toggle("active", filter === button);
    });

    activeType = button.dataset.type;

    if (currentTerm && allResults.length) {
      render(true);
    }
  });
});

document.querySelectorAll("[data-query]").forEach(button => {
  button.addEventListener("click", () => {
    search(button.dataset.query);
  });
});

moreBtn.addEventListener("click", () => render(false));
