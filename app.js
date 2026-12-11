
const $ = selector => document.querySelector(selector);

const form = $("#search-form");
const input = $("#search-input");
const resultsEl = $("#results");
const statusEl = $("#status");
const titleEl = $("#result-title");
const kickerEl = $("#result-kicker");
const countEl = $("#result-count");
const moreBtn = $("#load-more");

const PAGE_SIZE = 24;

let activeType = "all";
let currentTerm = "";
let allResults = [];
let shown = 0;
let requestNumber = 0;
let currentView = "home";

const STORAGE = {
  favorites: "dulazpot-favorites-v2",
  history: "dulazpot-recent",
  trending: "dulazpot-trending",
  latest: "dulazpot-latest"
};

function readStore(key, fallback = []) {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return Array.isArray(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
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

function normalize(value = "") {
  return String(value)
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function typeOf(item) {
  if (item.wrapperType === "artist" || item.kind === "artist") {
    return "artist";
  }

  if (item.wrapperType === "collection" || item.kind === "album") {
    return "album";
  }

  return "song";
}

function itemId(item) {
  return String(
    item.trackId ||
    item.artistId ||
    item.collectionId ||
    item.id ||
    ""
  );
}

function itemName(item) {
  const type = typeOf(item);

  return type === "artist"
    ? item.artistName || item.name || "Unknown artist"
    : item.trackName || item.collectionName || item.name || "Unknown title";
}

function itemArtist(item) {
  return item.artistName || item.artist || "Unknown artist";
}

function itemImage(item) {
  const image =
    item.artworkUrl100 ||
    item.artworkUrl60 ||
    item.image ||
    "";

  return image
    .replace(/100x100bb/g, "400x400bb")
    .replace(/60x60bb/g, "400x400bb");
}

function yearOf(date) {
  if (!date) return "";

  const year = new Date(date).getFullYear();

  return Number.isNaN(year) ? "" : year;
}

function youtubeUrl(item) {
  const type = typeOf(item);
  const name = itemName(item);
  const artist = type === "artist" ? "" : itemArtist(item);

  let query = [name, artist].filter(Boolean).join(" ");

  if (type === "song") {
    query += " official audio";
  }

  return "https://www.youtube.com/results?search_query=" +
    encodeURIComponent(query);
}

function getFavorites() {
  return readStore(STORAGE.favorites);
}

function isFavorite(item) {
  return getFavorites().some(saved =>
    itemId(saved) === itemId(item)
  );
}

function findItem(id) {
  const all = [
    ...allResults,
    ...getFavorites(),
    ...readStore(STORAGE.trending),
    ...readStore(STORAGE.latest)
  ];

  return all.find(item => itemId(item) === String(id));
}

function toggleFavorite(id) {
  const item = findItem(id);

  if (!item) return;

  let favorites = getFavorites();

  if (favorites.some(saved => itemId(saved) === String(id))) {
    favorites = favorites.filter(saved =>
      itemId(saved) !== String(id)
    );
  } else {
    favorites.unshift(item);
  }

  writeStore(STORAGE.favorites, favorites);

  renderFavorites();

  document.querySelectorAll("[data-fav]").forEach(button => {
    if (button.dataset.fav !== String(id)) return;

    const active = favorites.some(saved =>
      itemId(saved) === String(id)
    );

    button.classList.toggle("is-favorite", active);
    button.textContent = active ? "♥" : "♡";
    button.setAttribute(
      "aria-label",
      active ? "Remove from favorites" : "Add to favorites"
    );
  });
}

function cardMarkup(item) {
  const type = typeOf(item);
  const id = itemId(item);
  const name = itemName(item);
  const artist = type === "artist"
    ? item.primaryGenreName || "Artist"
    : itemArtist(item);

  const image = itemImage(item);
  const favorite = isFavorite(item);
  const artistId = item.artistId || "";

  return `
    <article class="music-card">
      <div class="cover-wrap">
        ${
          image
            ? `<img class="cover" loading="lazy"
                src="${escapeHtml(image)}"
                alt="${escapeHtml(name)}">`
            : `<div class="cover-placeholder">♫</div>`
        }

        <span class="card-type">${escapeHtml(type)}</span>

        <button
          class="favorite-btn ${favorite ? "is-favorite" : ""}"
          data-fav="${escapeHtml(id)}"
          aria-label="${favorite ? "Remove from favorites" : "Add to favorites"}">
          ${favorite ? "♥" : "♡"}
        </button>
      </div>

      <h3 title="${escapeHtml(name)}">
        ${escapeHtml(name)}
      </h3>

      <button
        class="artist-link"
        data-artist="${escapeHtml(artistId)}"
        data-artist-name="${escapeHtml(itemArtist(item))}">
        ${escapeHtml(artist)}
      </button>

      ${
        type !== "artist" && item.collectionName
          ? `<div class="album">${escapeHtml(item.collectionName)}</div>`
          : ""
      }

      <div class="card-bottom">
        <span class="year">
          ${yearOf(item.releaseDate || item.releaseDateTime)}
        </span>

        <a
          class="youtube-link"
          href="${escapeHtml(youtubeUrl(item))}"
          target="_blank"
          rel="noopener noreferrer">
          YouTube ↗
        </a>
      </div>
    </article>
  `;
}

function renderGrid(element, items, emptyText = "Nothing to show yet.") {
  if (!element) return;

  if (!items.length) {
    element.innerHTML = `
      <div class="empty-inline">
        ${escapeHtml(emptyText)}
      </div>
    `;
    return;
  }

  element.innerHTML = items.map(cardMarkup).join("");
}

function filteredResults() {
  return activeType === "all"
    ? allResults
    : allResults.filter(item => typeOf(item) === activeType);
}

function renderSearch(reset = false) {
  const list = filteredResults();

  if (reset) {
    shown = 0;
    resultsEl.innerHTML = "";
  }

  const next = list.slice(shown, shown + PAGE_SIZE);

  resultsEl.insertAdjacentHTML(
    "beforeend",
    next.map(cardMarkup).join("")
  );

  shown += next.length;

  countEl.textContent =
    `${list.length} result${list.length === 1 ? "" : "s"}`;

  moreBtn.classList.toggle(
    "hidden",
    shown >= list.length || !list.length
  );

  statusEl.classList.toggle("hidden", list.length > 0);

  if (!list.length) {
    statusEl.innerHTML = `
      <div class="status-icon">⌕</div>
      <h3>No results found.</h3>
      <p>Try another search or category.</p>
    `;
  }
}

async function requestCatalog(term, country = "LK") {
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

function score(item, query) {
  const q = normalize(query);

  const fields = [
    item.trackName,
    item.artistName,
    item.collectionName
  ].map(normalize);

  return fields.reduce((total, field) => {
    if (field === q) return total + 100;
    if (field.startsWith(q)) return total + 70;
    if (field.includes(q)) return total + 45;

    return total;
  }, 0);
}

async function search(term) {
  term = term.trim();

  if (!term) return;

  const thisRequest = ++requestNumber;

  currentTerm = term;
  input.value = term;

  showView("search");

  titleEl.textContent = `Results for "${term}"`;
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
    let results = await requestCatalog(term, "LK");

    if (thisRequest !== requestNumber) return;

    if (results.length < 12) {
      const extra = await requestCatalog(term, "US");

      if (thisRequest !== requestNumber) return;

      results = results.concat(extra);
    }

    const seen = new Set();

    allResults = results.filter(item => {
      if (!["track", "artist", "collection"].includes(item.wrapperType)) {
        return false;
      }

      const key = `${item.wrapperType}:${itemId(item)}`;

      if (!itemId(item) || seen.has(key)) return false;

      seen.add(key);

      return true;
    });

    allResults.sort((a, b) => score(b, term) - score(a, term));

    const history = readStore(STORAGE.history);

    writeStore(STORAGE.history, [
      term,
      ...history.filter(value =>
        normalize(value) !== normalize(term)
      )
    ].slice(0, 15));

    renderHistory();
    renderHomeHistory();

    if (!allResults.length) {
      statusEl.innerHTML = `
        <div class="status-icon">♫</div>
        <h3>No matches found.</h3>
        <p>Try another spelling or artist name.</p>
      `;

      countEl.textContent = "0 results";
      return;
    }

    renderSearch(true);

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

/* APPLE MUSIC FEED WITH COUNTRY FALLBACK */

async function loadAppleFeed(type) {
  const countries = ["lk", "us", "gb", "au"];

  const path = type === "trending"
    ? "most-played/25/songs.json"
    : "new-releases/25/albums.json";

  for (const country of countries) {
    try {
      const url =
        `https://rss.applemarketingtools.com/api/v2/${country}/music/${path}`;

      const response = await fetch(url);

      if (!response.ok) continue;

      const data = await response.json();
      const items = data.feed?.results || [];

      if (items.length) return items;

    } catch (error) {
      console.warn(`${type} feed failed for ${country}`, error);
    }
  }

  throw new Error("All music feeds are unavailable.");
}

async function loadTrending() {
  const target = $("#trending-results");

  if (!target) return;

  const saved = readStore(STORAGE.trending);

  if (saved.length) {
    renderGrid(target, saved.slice(0, 8));
  } else {
    target.innerHTML = `
      <div class="loading-inline">Loading popular music...</div>
    `;
  }

  try {
    const results = await loadAppleFeed("trending");

    const items = results.map(item => ({
      ...item,
      wrapperType: "track",
      trackId: item.id,
      trackName: item.name,
      artistName: item.artistName,
      collectionName: item.name,
      artworkUrl100: item.artworkUrl100,
      releaseDate: item.releaseDate
    }));

    writeStore(STORAGE.trending, items);

    renderGrid(target, items.slice(0, 8));

  } catch (error) {
    console.error("Trending error:", error);

    if (!saved.length) {
      target.innerHTML = `
        <div class="empty-inline">
          Trending songs could not load right now.
          Please try again later.
        </div>
      `;
    }
  }
}

async function loadLatest() {
  const target = $("#latest-results");

  if (!target) return;

  const saved = readStore(STORAGE.latest);

  if (saved.length) {
    renderGrid(target, saved.slice(0, 8));
  } else {
    target.innerHTML = `
      <div class="loading-inline">Loading latest releases...</div>
    `;
  }

  try {
    const results = await loadAppleFeed("latest");

    const items = results.map(item => ({
      ...item,
      wrapperType: "collection",
      collectionId: item.id,
      collectionName: item.name,
      artistName: item.artistName,
      artworkUrl100: item.artworkUrl100,
      releaseDate: item.releaseDate
    }));

    writeStore(STORAGE.latest, items);

    renderGrid(target, items.slice(0, 8));

  } catch (error) {
    console.error("Latest releases error:", error);

    if (!saved.length) {
      target.innerHTML = `
        <div class="empty-inline">
          Latest releases could not load right now.
          Please try again later.
        </div>
      `;
    }
  }
}

/* FAVORITES */

function renderFavorites() {
  const favorites = getFavorites();

  $("#favorite-count").textContent = `${favorites.length} saved`;

  renderGrid($("#favorites-results"), favorites);

  $("#favorites-empty").classList.toggle(
    "hidden",
    favorites.length > 0
  );
}

/* SEARCH HISTORY */

function renderHistory() {
  const history = readStore(STORAGE.history);
  const target = $("#history-list");

  $("#history-empty").classList.toggle(
    "hidden",
    history.length > 0
  );

  target.innerHTML = history.map(term => `
    <div class="history-item">
      <span class="history-clock">◷</span>

      <button
        type="button"
        class="history-query"
        data-history="${escapeHtml(term)}">
        ${escapeHtml(term)}
      </button>

      <button
        type="button"
        class="history-search"
        data-history="${escapeHtml(term)}">
        Search ↗
      </button>
    </div>
  `).join("");
}

function renderHomeHistory() {
  const history = readStore(STORAGE.history).slice(0, 6);

  $("#home-history").innerHTML = history.length
    ? history.map(term => `
        <button
          type="button"
          class="history-chip"
          data-history="${escapeHtml(term)}">
          ${escapeHtml(term)}
        </button>
      `).join("")
    : `<span class="muted-note">Your searches will appear here.</span>`;
}

/* PAGE NAVIGATION */

function showView(view) {
  currentView = view;

  document.querySelectorAll(".page-view").forEach(section => {
    section.classList.add("hidden");
  });

  const target = $(`#${view}-view`);

  if (target) {
    target.classList.remove("hidden");
  }

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.nav === view
    );
  });

  $("#hero").classList.toggle(
    "hidden",
    !["home", "search"].includes(view)
  );

  if (view === "favorites") renderFavorites();
  if (view === "history") renderHistory();

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });
}

/* ARTIST PROFILE */

async function openArtist(id, name) {
  if (!id) {
    search(name);
    return;
  }

  showView("artist");

  const profile = $("#artist-profile");

  profile.innerHTML = `
    <div class="loading-inline">
      Loading artist profile...
    </div>
  `;

  try {
    const url =
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}` +
      "&entity=song&limit=50";

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error("Artist profile unavailable");
    }

    const data = await response.json();

    const artist = data.results?.[0];

    const tracks = (data.results || []).filter(item =>
      item.wrapperType === "track"
    );

    if (!artist) {
      throw new Error("Artist not found");
    }

    profile.innerHTML = `
      <div class="artist-hero">
        <div class="artist-avatar">♫</div>

        <div>
          <div class="section-kicker">ARTIST PROFILE</div>
          <h2>${escapeHtml(artist.artistName || name)}</h2>
          <p>${escapeHtml(artist.primaryGenreName || "Music artist")}</p>
          <span class="result-count">${tracks.length} tracks found</span>
        </div>
      </div>

      <div class="section-head">
        <div>
          <div class="section-kicker">MUSIC COLLECTION</div>
          <h2>Popular Tracks</h2>
        </div>
      </div>

      <div class="results-grid">
        ${
          tracks.slice(0, 24).map(cardMarkup).join("") ||
          '<div class="empty-inline">No tracks found.</div>'
        }
      </div>
    `;

  } catch (error) {
    profile.innerHTML = `
      <div class="status-panel">
        <h3>Couldn't load artist.</h3>
        <p>${escapeHtml(error.message)}</p>
      </div>
    `;
  }
}

/* SEARCH FORM */

form.addEventListener("submit", event => {
  event.preventDefault();
  search(input.value);
});

/* FILTERS */

document.querySelectorAll(".filter").forEach(button => {
  button.addEventListener("click", () => {
    document.querySelectorAll(".filter").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    activeType = button.dataset.type;

    if (currentTerm && allResults.length) {
      renderSearch(true);
    }
  });
});

/* LOAD MORE */

moreBtn.addEventListener("click", () => {
  renderSearch(false);
});

/* ALL CLICK INTERACTIONS */

document.addEventListener("click", event => {
  const favorite = event.target.closest("[data-fav]");

  if (favorite) {
    toggleFavorite(favorite.dataset.fav);
    return;
  }

  const artist = event.target.closest("[data-artist]");

  if (artist) {
    openArtist(
      artist.dataset.artist,
      artist.dataset.artistName
    );
    return;
  }

  const history = event.target.closest("[data-history]");

  if (history) {
    search(history.dataset.history);
    return;
  }

  const nav = event.target.closest("[data-nav]");

  if (nav) {
    showView(nav.dataset.nav);
    return;
  }

  if (event.target.closest("[data-home]")) {
    event.preventDefault();
    showView("home");
  }
});

/* CLEAR HISTORY */

$("#clear-history").addEventListener("click", () => {
  writeStore(STORAGE.history, []);

  renderHistory();
  renderHomeHistory();
});

/* START */

renderFavorites();
renderHistory();
renderHomeHistory();

loadTrending();
loadLatest();
