// Application State
let appState = {
    releases: [],
    filteredReleases: [],
    activeFilter: 'all',
    searchQuery: '',
    selectedId: null
};

// DOM Elements
const btnSync = document.getElementById('btnSync');
const refreshIcon = document.getElementById('refreshIcon');
const syncText = document.getElementById('syncText');
const syncStatus = document.getElementById('syncStatus');
const searchInput = document.getElementById('searchInput');
const clearSearchBtn = document.getElementById('clearSearchBtn');
const filterTypeButtons = document.getElementById('filterTypeButtons');
const releasesList = document.getElementById('releasesList');
const feedLoader = document.getElementById('feedLoader');
const feedEmpty = document.getElementById('feedEmpty');
const btnResetFilters = document.getElementById('btnResetFilters');

// Modal Elements
const tweetModal = document.getElementById('tweetModal');
const tweetContent = document.getElementById('tweetContent');
const charCount = document.getElementById('charCount');
const progressRing = document.getElementById('progressRing');
const composerWarning = document.getElementById('composerWarning');
const btnModalCancel = document.getElementById('btnModalCancel');
const btnModalClose = document.getElementById('btnModalClose');
const btnTweetPost = document.getElementById('btnTweetPost');

// Floating Selection Bar Elements
const selectionBar = document.getElementById('selectionBar');
const selectionTitle = document.getElementById('selectionTitle');
const btnDeselect = document.getElementById('btnDeselect');
const btnTweetSelected = document.getElementById('btnTweetSelected');


// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    fetchReleases();
    setupEventListeners();
});

// Setup Event Listeners
function setupEventListeners() {
    // Sync button
    btnSync.addEventListener('click', () => fetchReleases(true));
    
    // Search input
    searchInput.addEventListener('input', (e) => {
        appState.searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = appState.searchQuery ? 'flex' : 'none';
        filterAndRender();
    });
    
    // Clear search
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        appState.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        filterAndRender();
    });
    
    // Reset filters empty state
    btnResetFilters.addEventListener('click', () => {
        searchInput.value = '';
        appState.searchQuery = '';
        clearSearchBtn.style.display = 'none';
        appState.activeFilter = 'all';
        
        // Update active filter button
        document.querySelectorAll('.filter-btn').forEach(btn => {
            if (btn.dataset.type === 'all') {
                btn.classList.add('active');
            } else {
                btn.classList.remove('active');
            }
        });
        
        filterAndRender();
    });
    
    // Filter type buttons
    filterTypeButtons.addEventListener('click', (e) => {
        const clickedBtn = e.target.closest('.filter-btn');
        if (!clickedBtn) return;
        
        document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active'));
        clickedBtn.classList.add('active');
        
        appState.activeFilter = clickedBtn.dataset.type;
        filterAndRender();
    });
    
    // Modal controls
    btnModalCancel.addEventListener('click', closeTweetComposer);
    btnModalClose.addEventListener('click', closeTweetComposer);
    tweetModal.addEventListener('click', (e) => {
        if (e.target === tweetModal) closeTweetComposer();
    });
    
    // Textarea input character count
    tweetContent.addEventListener('input', () => {
        updateTweetRing(tweetContent.value.length);
    });
    
    // Post tweet
    btnTweetPost.addEventListener('click', () => {
        const text = tweetContent.value;
        // Twitter counts any URL as 23 characters, so total length might vary. We let the user post, web intent handles it.
        const encodedText = encodeURIComponent(text);
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
        closeTweetComposer();
    });
    
    // Escape key closes modal
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && tweetModal.style.display !== 'none') {
            closeTweetComposer();
        }
    });
    
    // Floating Selection Bar controls
    if (btnDeselect) {
        btnDeselect.addEventListener('click', () => {
            if (appState.selectedId) {
                document.getElementById(appState.selectedId)?.classList.remove('selected');
            }
            appState.selectedId = null;
            updateSelectionBar();
        });
    }
    
    if (btnTweetSelected) {
        btnTweetSelected.addEventListener('click', () => {
            if (appState.selectedId) {
                initTweetComposer(appState.selectedId);
            }
        });
    }
}

// Fetch Release Notes from API
async function fetchReleases(forceRefresh = false) {
    showLoader();
    
    // Disable sync button during load
    btnSync.disabled = true;
    refreshIcon.classList.add('spin');
    
    // Status dot indicators
    const dot = syncStatus.querySelector('.status-dot');
    dot.className = 'status-dot loading';
    syncText.textContent = 'Syncing notes...';
    
    try {
        const url = `/api/releases${forceRefresh ? '?refresh=true' : ''}`;
        const response = await fetch(url);
        const result = await response.json();
        
        if (result.status === 'success' || result.status === 'warning') {
            appState.releases = result.data || [];
            
            // Format last updated time
            const lastUpdatedTime = new Date(result.last_updated * 1000);
            const timeString = lastUpdatedTime.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            
            dot.className = 'status-dot green';
            syncText.textContent = `Synced at ${timeString}`;
            
            if (result.status === 'warning') {
                console.warn(result.message);
                syncText.textContent = `Sync failed. Showing cached.`;
            }
            
            filterAndRender();
        } else {
            throw new Error(result.message || 'Unknown API error');
        }
    } catch (error) {
        console.error('Failed to sync release notes:', error);
        dot.className = 'status-dot'; // grey
        syncText.textContent = 'Sync failed. Try again.';
        
        // Show empty state if no releases in memory
        if (appState.releases.length === 0) {
            hideLoader();
            releasesList.style.display = 'none';
            feedEmpty.style.display = 'flex';
        }
    } finally {
        btnSync.disabled = false;
        refreshIcon.classList.remove('spin');
    }
}

// Filter and render the cards
function filterAndRender() {
    // 1. Filter by category type
    let filtered = appState.releases;
    if (appState.activeFilter !== 'all') {
        filtered = filtered.filter(item => item.type.toLowerCase() === appState.activeFilter);
    }
    
    // 2. Filter by search query
    if (appState.searchQuery) {
        const q = appState.searchQuery;
        filtered = filtered.filter(item => 
            item.date.toLowerCase().includes(q) ||
            item.type.toLowerCase().includes(q) ||
            item.plain_text.toLowerCase().includes(q)
        );
    }
    
    appState.filteredReleases = filtered;
    
    renderStats();
    renderCards();
}

// Render Stats Overview
function renderStats() {
    const total = appState.releases.length;
    const features = appState.releases.filter(item => item.type.toLowerCase() === 'feature').length;
    const breaking = appState.releases.filter(item => item.type.toLowerCase() === 'breaking').length;
    const issues = appState.releases.filter(item => item.type.toLowerCase() === 'issue').length;
    
    animateCounter('statTotal', total);
    animateCounter('statFeatures', features);
    animateCounter('statBreaking', breaking);
    animateCounter('statIssues', issues);
}

// Smoothly animate counting numbers
function animateCounter(id, targetValue) {
    const el = document.getElementById(id);
    if (!el) return;
    const startValue = parseInt(el.textContent) || 0;
    if (startValue === targetValue) return;
    
    const duration = 600; // ms
    const startTime = performance.now();
    
    function update(currentTime) {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        // Easing: outQuad
        const ease = progress * (2 - progress);
        const currentValue = Math.floor(startValue + (targetValue - startValue) * ease);
        el.textContent = currentValue;
        
        if (progress < 1) {
            requestAnimationFrame(update);
        } else {
            el.textContent = targetValue;
        }
    }
    requestAnimationFrame(update);
}

// Render the actual update cards
function renderCards() {
    hideLoader();
    
    if (appState.filteredReleases.length === 0) {
        releasesList.style.display = 'none';
        feedEmpty.style.display = 'flex';
        return;
    }
    
    feedEmpty.style.display = 'none';
    releasesList.style.display = 'flex';
    
    // Clear list
    releasesList.innerHTML = '';
    
    appState.filteredReleases.forEach((item, index) => {
        const card = document.createElement('div');
        const categoryClass = `category-${item.type.toLowerCase()}`;
        const isSelected = appState.selectedId === item.id;
        
        card.className = `release-card ${categoryClass} ${isSelected ? 'selected' : ''}`;
        card.id = item.id;
        card.style.animationDelay = `${Math.min(index * 0.04, 0.4)}s`;
        
        // Prepare beautiful HTML inside the card
        card.innerHTML = `
            <div class="card-meta">
                <div class="meta-left">
                    <span class="type-tag ${item.type.toLowerCase()}">${item.type}</span>
                    <span class="date-badge">${item.date}</span>
                </div>
                <div class="card-selector" title="Select this update">
                    <div class="custom-checkbox">
                        <svg viewBox="0 0 24 24" width="12" height="12" stroke="currentColor" stroke-width="3" fill="none">
                            <polyline points="20 6 9 17 4 12"></polyline>
                        </svg>
                    </div>
                </div>
            </div>
            
            <div class="card-body">
                ${item.content}
            </div>
            
            <div class="card-actions">
                <div class="action-left">
                    <a href="${item.url}" target="_blank" class="card-btn" rel="noopener">
                        <svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2" fill="none"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path><polyline points="15 3 21 3 21 9"></polyline><line x1="10" y1="14" x2="21" y2="3"></line></svg>
                        <span>View Source</span>
                    </a>
                </div>
                <button class="btn btn-secondary card-btn btn-tweet-action" onclick="event.stopPropagation(); initTweetComposer('${item.id}');">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"></path>
                    </svg>
                    <span>Tweet</span>
                </button>
            </div>
        `;
        
        // Add click listener to select cards
        card.addEventListener('click', (e) => {
            // If the user clicks on links, we shouldn't trigger selection
            if (e.target.tagName === 'A' || e.target.closest('a')) {
                return;
            }
            toggleCardSelection(item.id);
        });
        
        releasesList.appendChild(card);
    });
}

// Toggle Card Selection
function toggleCardSelection(id) {
    if (appState.selectedId === id) {
        // Unselect
        appState.selectedId = null;
        document.getElementById(id)?.classList.remove('selected');
    } else {
        // Remove previous selected
        if (appState.selectedId) {
            document.getElementById(appState.selectedId)?.classList.remove('selected');
        }
        appState.selectedId = id;
        document.getElementById(id)?.classList.add('selected');
    }
    updateSelectionBar();
}

// Update Floating Selection Bar Visibility and Content
function updateSelectionBar() {
    if (!selectionBar) return;
    
    if (appState.selectedId) {
        const item = appState.releases.find(r => r.id === appState.selectedId);
        if (item) {
            if (selectionTitle) {
                selectionTitle.textContent = `${item.type} (${item.date})`;
            }
            selectionBar.classList.add('active');
        } else {
            selectionBar.classList.remove('active');
        }
    } else {
        selectionBar.classList.remove('active');
    }
}

// Loader state toggles
function showLoader() {
    feedLoader.style.display = 'flex';
    releasesList.style.display = 'none';
    feedEmpty.style.display = 'none';
}

function hideLoader() {
    feedLoader.style.display = 'none';
}

// Initiate Twitter Composer Modal
function initTweetComposer(updateId) {
    const item = appState.releases.find(r => r.id === updateId);
    if (!item) return;
    
    // We construct a short draft that fits under 280 characters
    // Link text will be counted as 23 characters by Twitter.
    // Fixed part: "BigQuery Release (June 15, 2026) - Feature:\n\n""\n\nRead:  #BigQuery"
    // Let's compute characters available for the snippet:
    const fixedText = `BigQuery Release (${item.date}) - ${item.type}:\n\n""\n\nRead:  #BigQuery`;
    
    // Twitter URL counts as 23 chars
    const fixedLength = fixedText.length + 23;
    const availableLength = 280 - fixedLength - 5; // buffer
    
    let snippet = item.plain_text;
    if (snippet.length > availableLength) {
        snippet = snippet.substring(0, availableLength) + '...';
    }
    
    const defaultTweet = `BigQuery Release (${item.date}) - ${item.type}:\n\n"${snippet}"\n\nRead: ${item.url} #BigQuery`;
    
    tweetContent.value = defaultTweet;
    updateTweetRing(defaultTweet.length);
    
    // Open modal
    tweetModal.style.display = 'flex';
    tweetContent.focus();
    // Select snippet portion or just position cursor at the end
    tweetContent.setSelectionRange(tweetContent.value.length, tweetContent.value.length);
}

// Close Modal
function closeTweetComposer() {
    tweetModal.style.display = 'none';
}

// Update Twitter character progress ring UI
function updateTweetRing(length) {
    // Update text character counter
    charCount.textContent = 280 - length;
    
    const circumference = 75.4; // 2 * pi * r (12)
    const percentage = Math.min(length / 280, 1);
    const offset = circumference - (percentage * circumference);
    
    progressRing.style.strokeDashoffset = offset;
    
    // Change coloring based on limits
    if (length <= 240) {
        progressRing.style.stroke = 'var(--color-primary)';
        charCount.className = 'char-count';
        composerWarning.style.display = 'none';
        btnTweetPost.disabled = false;
    } else if (length <= 280) {
        progressRing.style.stroke = 'var(--color-issue-text)';
        charCount.className = 'char-count warning';
        composerWarning.style.display = 'none';
        btnTweetPost.disabled = false;
    } else {
        progressRing.style.stroke = 'var(--color-breaking-text)';
        charCount.className = 'char-count danger';
        composerWarning.style.display = 'flex';
        // X allows posting slightly longer content for subscribers, but standard limit is 280.
        // We'll warn, but let them click if they wish since web intent will just truncate or complain on X.com itself.
    }
}
