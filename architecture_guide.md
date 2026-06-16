# BigQuery Release Notes Tracker - Architecture Guide

Welcome! This document provides a detailed breakdown of the BigQuery Release Notes Tracker project. It covers the core features, the server-client split, and walks through a sample workflow with a sequence diagram.

---

## 🌟 Main Features

1. **GCP RSS Feed Syncing**: Fetches the official [BigQuery Release Notes Atom Feed](https://docs.cloud.google.com/feeds/bigquery-release-notes.xml) dynamically.
2. **Granular Release Splitting**: Instead of showing one giant block for a date, the application parses the feed's HTML content and splits updates into individual entries by `<h3>` headings (e.g., separating *Features* from *Issues* or *Breaking Changes*).
3. **Responsive Stats Dashboard**: Displays animated counts of total updates, features, breaking changes, and issues.
4. **Keyword Search & Category Filters**: Real-time filtering by category tags (e.g., Features, Changes, Announcements, Breaking, Issues) and key phrase searches (e.g., "Gemini", "Iceberg").
5. **Update Selection**: The ability to select a specific update card by checking it or clicking on it.
6. **Floating Selection Dock**: A glassmorphic footer that slides up when an update is selected, allowing the user to tweet the selection or cancel it.
7. **Twitter/X Composer Modal**: Populates a smart draft, tracks character usage (max 280) via a dynamic SVG circular progress ring, and opens Twitter's Web Intent interface.

---

## 🖥️ Architecture Breakdown

The project uses a standard **Client-Server** model built using Python (Flask) on the backend and plain vanilla HTML5, CSS3, and JavaScript on the frontend.

```mermaid
graph TD
    subgraph Client (Browser)
        UI[HTML/CSS View] <--> JS[app.js State & UI Logic]
    end
    subgraph Server (Flask)
        API[Flask Server - app.py] --> Cache[(In-Memory Cache)]
        API --> Parser[BS4 & XML Parser]
    end
    subgraph External
        Feed[GCP Feed XML]
        X[Twitter / X Intent]
    end
    
    JS -- HTTP GET /api/releases --> API
    API -- requests.get --> Feed
    JS -- window.open --> X
```

### 1. Server-Side (Python Flask)
Located in [app.py](file:///C:/agy-cli-projects/bq-releases-notes/app.py), the backend is responsible for fetching, caching, and parsing feed data:

* **Caching**: To prevent rate-limiting and improve load performance, parsed feed data is stored in memory (`CACHE`). It serves cached data unless it has expired (30-minute duration) or the client explicitly requests a force refresh (`?refresh=true`).
* **Parsing Feed**: 
  1. Fetches XML content via `requests`.
  2. Parses the XML tree under the Atom namespace (`http://www.w3.org/2005/Atom`) to locate `<entry>` items.
  3. Extracts the date from `<title>` and HTML content from `<content>`.
  4. Feeds the HTML content to `BeautifulSoup` to find `<h3>` headings.
  5. Groups all HTML elements following each `<h3>` until the next `<h3>` to isolate distinct updates.
  6. Sanitizes content into plain text for search indexing and Tweet composting.

### 2. Client-Side (Vanilla HTML/CSS/JS)
Located in `static/` and `templates/`:

* **Markup ([index.html](file:///C:/agy-cli-projects/bq-releases-notes/templates/index.html))**: Structure for dashboard stat cards, search bars, category tags, releases listing container, the floating selection bar, and the composer modal.
* **Styles ([style.css](file:///C:/agy-cli-projects/bq-releases-notes/static/css/style.css))**: 
  - Dark mode color theme matching Google Cloud and Twitter aesthetics.
  - Smooth scale-up and slide-up transitions using CSS keyframes and `transition`.
  - Glassmorphic filters (`backdrop-filter: blur()`).
* **Logic ([app.js](file:///C:/agy-cli-projects/bq-releases-notes/static/js/app.js))**:
  - **State Management**:
    ```javascript
    let appState = {
        releases: [],          // Raw parsed updates from API
        filteredReleases: [],  // Subset matching active search/filters
        activeFilter: 'all',   // Selected category tab
        searchQuery: '',       // Active search term
        selectedId: null       // ID of selected update
    };
    ```
  - **DOM Management**: Re-renders cards, updates animated numeric counters, manages classes like `.selected`, and controls visibility states.

---

## 🔄 Sample Workflow: Selecting & Tweeting

Below is a detailed trace of the workflow when a user selects a specific update card and Tweets about it.

### 1. Request/Response Flow (Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Browser as Client (app.js)
    participant Server as Flask (app.py)
    participant GCP as GCP Feed API
    participant X as Twitter/X Web Intent

    Note over User, GCP: Phase 1: Syncing Feed Data
    User->>Browser: Clicks "Sync Feed"
    Browser->>Browser: Shows spinner, disables button
    Browser->>Server: GET /api/releases?refresh=true
    Server->>GCP: GET bigquery-release-notes.xml
    GCP-->>Server: XML Feed Data
    Server->>Server: Parses entry nodes & splits by H3 headings
    Server->>Server: Updates cache
    Server-->>Browser: JSON response (status: success, data: [...])
    Browser->>Browser: Hides spinner, renders cards & animates stats

    Note over User, Browser: Phase 2: Selection
    User->>Browser: Clicks on a release card
    Browser->>Browser: Sets appState.selectedId = card_id
    Browser->>Browser: Toggles card UI highlight (.selected)
    Browser->>Browser: Slides up Floating Selection Bar

    Note over User, X: Phase 3: Tweeting
    User->>Browser: Clicks "Tweet Selected"
    Browser->>Browser: Automatically drafts tweet content
    Browser->>Browser: Opens Composer Modal (shows character count ring)
    User->>Browser: Clicks "Post to X / Twitter"
    Browser->>X: Opens new tab: https://twitter.com/intent/tweet?text=...
    Note over X: User completes tweet on X.com
    Browser->>Browser: Closes composer modal
```

### 2. Step-by-Step Breakdown

#### **Step 1: Selection Trigger**
* **User Action**: The user clicks a card in the feed.
* **JavaScript Event**: 
  - The card's click event handler catches the click (ignoring inner anchor link clicks).
  - It triggers `toggleCardSelection(itemId)`:
    ```javascript
    appState.selectedId = id;
    document.getElementById(id)?.classList.add('selected');
    updateSelectionBar();
    ```

#### **Step 2: Selection Bar Transition**
* **JavaScript Event**: `updateSelectionBar()` gets the corresponding item from `appState.releases`.
* **DOM Modification**: 
  - Sets the text: `selectionTitle.textContent = "Feature (June 15, 2026)"`.
  - Appends the class `.active` to the `#selectionBar` container.
* **CSS Transition**: `.selection-bar.active` triggers, sliding the bar up from below the viewport (`transform: translate(-50%, 0)`) and making it visible (`opacity: 1`).

#### **Step 3: Draft Tweeting**
* **User Action**: Click "Tweet Selected" on the floating dock.
* **JavaScript Event**: Triggers `initTweetComposer(appState.selectedId)`.
* **Draft Generation**: Formats the update text into a compact tweet draft:
  ```javascript
  const defaultTweet = `BigQuery Release (${item.date}) - ${item.type}:\n\n"${snippet}"\n\nRead: ${item.url} #BigQuery`;
  ```
  - Truncates the `plain_text` snippet to fit under the 280-character limit.
  - Updates the character count circular progress ring.
  - Displays the `#tweetModal` overlay.

#### **Step 4: Posting to Twitter/X**
* **User Action**: Click "Post to X / Twitter" inside the modal.
* **JavaScript Event**: 
  - Retrieves textarea value.
  - URL-encodes it using `encodeURIComponent(text)`.
  - Calls `window.open` targeting Twitter's web intent:
    ```javascript
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    ```
  - Closes the modal.
* **Browser Response**: Opens a new browser tab redirection to `https://twitter.com/intent/tweet` with the draft pre-filled, letting the user log in and post.
