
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

// Normalize search text
function normalize(value = "") {
  return String(value)
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Safe HTML
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

// Identify result type
function itemType(item) {
  if (item.wrapperType === "artist") return "artist";
  if (item.wrapperType === "collection") return "album";
  return "song";
}

// Release year
function yearOf(date) {
  if (!date) return "";

  const d = new Date(date);

  return Number.isNaN(d.getTime())
    ? ""
    : d.getFullYear();
}

// Search relevance
function scoreText(value, query) {
  const text = normalize(value);
  const q = normalize(query);

  if (!text || !q) return 0;

  if (text === q) return 120;
  if (text.startsWith(q)) return 90;
  if (text.includes(q)) return 70;

  const words = q.split(" ").filter(Boolean);

  const matched = words.filter(word =>
    text.includes(word)
  ).length;

  return words.length
    ? matched / words.length * 45
    : 0;
}

// Rank results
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

  if (type === "artist") {
    return titleScore + 12;
  }

  if (type === "song") {
    return Math.max(
      titleScore,
      artistScore + 8,
      albumScore - 8
    );
  }

  return Math.max(titleScore, artistScore - 12);
}

// YouTube search URL
function youtubeSearchUrl(item) {
  const type = itemType(item);

  const title = type === "artist"
    ? item.artistName || ""
    : item.trackName || item.collectionName || "";

  const artist = type === "artist"
    ? ""
    : item.artistName || "";

  let query = [title, artist]
    .filter(Boolean)
    .join(" ");

  if (type === "song") {
    query += " official audio";
  }

  return "https://www.youtube.com/results?search_query=" +
    encodeURIComponent(query);
}

// Filter results
function filteredResults() {
  return activeType === "all"
    ? allResults
    : allResults.filter(item =>
        itemType(item) === activeType
      );
}

// Display results
function render(reset = false) {
  const list = filteredResults();

  if (reset) {
    shown = 0;
    resultsEl.innerHTML = "";
  }

  const next = list.slice(
    shown,
    shown + PAGE_SIZE
  );

  next.forEach(item => {
    const type = itemType(item);

    const name = type === "artist"
      ? item.artistName
      : item.trackName ||
        item.collectionName ||
        "Unknown title";

    const subtitle = type === "artist"
      ? item.primaryGenreName || "Artist"
      : item.artistName || "Unknown artist";

    const album = type === "song"
      ? item.collectionName || ""
      : type === "album"
        ? "Album"
        : "";

    const image = item.artworkUrl100
      ? item.artworkUrl100.replace(
          /100x100bb/g,
          "400x400bb"
        )
      : "";

    const spotifyUrl = youtubeSearchUrl(item);

    const card = document.createElement("article");

    card.className = "music-card";

    card.innerHTML = `
      <div class="cover-wrap">

        ${
          image
            ? `<img
                class="cover"
                loading="lazy"
                src="${escapeHtml(image)}"
                alt="${escapeHtml(name)} cover"
              >`
            : `<div class="cover-placeholder">♫</div>`
        }

        <span class="card-type">
          ${escapeHtml(type)}
        </span>

      </div>

      <h3 title="${escapeHtml(name)}">
        ${escapeHtml(name)}
      </h3>

      <div class="artist">
        ${escapeHtml(subtitle)}
      </div>

      ${
        album
          ? `<div class="album">
              ${escapeHtml(album)}
            </div>`
          : ""
      }

      <div class="card-bottom">

        <span class="year">
          ${yearOf(item.releaseDate) || ""}
        </span>

        <a
          class="spotify-link"
          href="${escapeHtml(spotifyUrl)}"
          target="_blank"
          rel="noopener noreferrer"
        >
          <svg viewBox="0 0 24 24"
            aria-hidden="true">
            <path d="M10 3H21V14H19V6.4L9.7 15.7 8.3 14.3 17.6 5H10V3ZM5 5H10V7H5V19H17V14H19V19C19 20.1 18.1 21 17 21H5C3.9 21 3 20.1 3 19V7C3 5.9 3.9 5 5 5Z"/>
          </svg>

          YouTube ↗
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

  statusEl.classList.toggle(
    "hidden",
    list.length > 0
  );

  if (!list.length) {
    statusEl.innerHTML = `
      <div class="status-icon">⌕</div>
      <h3>No results in this category.</h3>
      <p>Try another search.</p>
    `;
  }
}

// Get music catalogue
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

// Main search
async function search(term) {

  currentTerm = term.trim();

  if (!currentTerm) return;

  const thisRequest = ++requestNumber;

  input.value = currentTerm;

  titleEl.textContent =
    `Results for "${currentTerm}"`;

  kickerEl.textContent = "MUSIC SEARCH";

  countEl.textContent = "";

  resultsEl.innerHTML = "";

  moreBtn.classList.add("hidden");

  statusEl.classList.remove("hidden");

  statusEl.innerHTML = `
    <div class="status-icon">♫</div>
    <h3>Finding your music...</h3>
    <p>Searching music catalogue.</p>
  `;

  try {

    // Search Sri Lanka first
    let results = await requestCatalog(
      currentTerm,
      "LK"
    );

    if (thisRequest !== requestNumber) return;

    // Expand search if results are limited
    if (results.length < 12) {

      const extra = await requestCatalog(
        currentTerm,
        "US"
      );

      if (thisRequest !== requestNumber) return;

      results = results.concat(extra);
    }

    // Remove duplicates
    const seen = new Set();

    allResults = results.filter(item => {

      if (
        !["track", "artist", "collection"]
          .includes(item.wrapperType)
      ) {
        return false;
      }

      const key =
        `${item.wrapperType}:` +
        `${item.trackId || item.artistId || item.collectionId || ""}`;

      if (seen.has(key)) return false;

      seen.add(key);

      return true;
    });

    // Sort by relevance
    allResults.sort((a, b) => {

      const difference =
        relevance(b, currentTerm) -
        relevance(a, currentTerm);

      if (difference) return difference;

      const rank = item =>
        item.wrapperType === "track"
          ? 0
          : item.wrapperType === "artist"
            ? 1
            : 2;

      return rank(a) - rank(b);
    });

    if (!allResults.length) {

      statusEl.innerHTML = `
        <div class="status-icon">♫</div>
        <h3>No matches found.</h3>
        <p>Try another spelling or artist name.</p>
      `;

      statusEl.classList.remove("hidden");

      countEl.textContent = "0 results";

      return;
    }

    render(true);

    // Save recent searches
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

    statusEl.classList.remove("hidden");
  }
}

// Search form
form.addEventListener("submit", event => {

  event.preventDefault();

  search(input.value);

});

// Category filters
filters.forEach(button => {

  button.addEventListener("click", () => {

    filters.forEach(filter => {
      filter.classList.toggle(
        "active",
        filter === button
      );
    });

    activeType = button.dataset.type;

    if (currentTerm && allResults.length) {
      render(true);
    }

  });

});

// Quick searches
document.querySelectorAll("[data-query]")
  .forEach(button => {

    button.addEventListener("click", () => {
      search(button.dataset.query);
    });

  });

// Load more
moreBtn.addEventListener("click", () => {
  render(false);
});
