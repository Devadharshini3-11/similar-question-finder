// ==========================================================================
// STATE MANAGEMENT & CONSTANTS
// ==========================================================================
let token = localStorage.getItem('jwt_token') || null;
let currentUser = null;
let allQuestions = [];
let activeCategoryFilter = 'all';
let selectedQuestionId = null;
let debounceTimer = null;
let existingTags = [];

const API_BASE = '/api';

// ==========================================================================
// INITIALIZATION
// ==========================================================================
document.addEventListener('DOMContentLoaded', () => {
    initAuth();
    initAppEvents();
    if (token) {
        verifySession();
    } else {
        showScreen('auth');
    }
});

// ==========================================================================
// AUTHENTICATION FLOW
// ==========================================================================
function initAuth() {
    const showSignup = document.getElementById('show-signup');
    const showLogin = document.getElementById('show-login');
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const logoutBtn = document.getElementById('logout-btn');

    // Toggle Forms
    showSignup.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.classList.add('hidden');
        signupForm.classList.remove('hidden');
    });

    showLogin.addEventListener('click', (e) => {
        e.preventDefault();
        signupForm.classList.add('hidden');
        loginForm.classList.remove('hidden');
    });

    // Login Submission
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        try {
            const res = await fetch(`${API_BASE}/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || 'Login failed.');

            localStorage.setItem('jwt_token', data.token);
            token = data.token;
            currentUser = data.user;
            
            showToast('Welcome back!', 'success');
            showScreen('app');
            loadDashboardData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    // Signup Submission
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const username = document.getElementById('signup-username').value;
        const email = document.getElementById('signup-email').value;
        const password = document.getElementById('signup-password').value;

        try {
            const res = await fetch(`${API_BASE}/auth/signup`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, email, password })
            });
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || 'Signup failed.');

            showToast(data.message, 'success');
            signupForm.reset();
            signupForm.classList.add('hidden');
            loginForm.classList.remove('hidden');
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    // Logout Action
    logoutBtn.addEventListener('click', () => {
        localStorage.removeItem('jwt_token');
        token = null;
        currentUser = null;
        selectedQuestionId = null;
        showScreen('auth');
        showToast('Logged out successfully', 'info');
        
        // Reset forms
        loginForm.reset();
        signupForm.reset();
        document.getElementById('add-question-form').reset();
        resetInspector();
    });
}

async function verifySession() {
    try {
        const res = await fetch(`${API_BASE}/auth/me`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        if (!res.ok) {
            localStorage.removeItem('jwt_token');
            token = null;
            showScreen('auth');
            return;
        }

        currentUser = data.user;
        showScreen('app');
        loadDashboardData();
    } catch (err) {
        localStorage.removeItem('jwt_token');
        token = null;
        showScreen('auth');
    }
}

// ==========================================================================
// NAVIGATION & TOAST UTILS
// ==========================================================================
function showScreen(screen) {
    const authScreen = document.getElementById('auth-screen');
    const appScreen = document.getElementById('app-screen');

    if (screen === 'auth') {
        authScreen.classList.remove('hidden');
        appScreen.classList.add('hidden');
    } else {
        authScreen.classList.add('hidden');
        appScreen.classList.remove('hidden');
        document.getElementById('user-display-name').textContent = currentUser.username;
    }
}

function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    const messageSpan = document.getElementById('toast-message');
    const icon = document.getElementById('toast-icon');

    messageSpan.textContent = message;
    
    // Reset classes
    toast.className = 'toast';
    icon.className = 'fas ';

    if (type === 'success') {
        toast.classList.add('toast-success');
        icon.classList.add('fa-check-circle');
    } else if (type === 'error') {
        toast.classList.add('toast-error');
        icon.classList.add('fa-exclamation-triangle');
    } else {
        toast.classList.add('toast-info');
        icon.classList.add('fa-info-circle');
    }

    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 4000);
}

// ==========================================================================
// DASHBOARD & EVENT HANDLERS
// ==========================================================================
function initAppEvents() {
    const questionForm = document.getElementById('add-question-form');
    const questionText = document.getElementById('question-text');
    const searchInput = document.getElementById('search-questions-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const categoryInput = document.getElementById('question-category');
    const tagDropdownBtn = document.getElementById('tag-dropdown-btn');
    const tagSuggestions = document.getElementById('tag-suggestions');

    // Add Question
    questionForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const text = questionText.value;
        const category = categoryInput.value;

        try {
            const res = await fetch(`${API_BASE}/questions`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ text, category })
            });
            const data = await res.json();

            if (!res.ok) throw new Error(data.error || 'Failed to save question.');

            showToast('Question saved successfully!', 'success');
            questionForm.reset();
            document.getElementById('ai-prediction-result').innerHTML = 'Start typing to see AI classification...';
            document.getElementById('ai-prediction-result').className = 'ai-prediction-result empty';
            
            // Reload database state
            await loadDashboardData();
            
            // Select the newly added question for inspection
            selectQuestionCard(data);
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    // Real-Time Auto-Tagging Preview (Debounced)
    questionText.addEventListener('input', () => {
        clearTimeout(debounceTimer);
        const text = questionText.value;

        if (!text || text.trim().length < 10) {
            document.getElementById('ai-prediction-result').innerHTML = 'Start typing to see AI classification...';
            document.getElementById('ai-prediction-result').className = 'ai-prediction-result empty';
            return;
        }

        document.getElementById('ai-prediction-result').innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
        document.getElementById('ai-prediction-result').className = 'ai-prediction-result empty';

        debounceTimer = setTimeout(async () => {
            try {
                const res = await fetch(`${API_BASE}/questions/predict`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ text })
                });
                const data = await res.json();

                if (res.ok && data.category) {
                    const confidencePercent = Math.round(data.confidence * 100);
                    const resultDiv = document.getElementById('ai-prediction-result');
                    resultDiv.className = 'ai-prediction-result';
                    resultDiv.innerHTML = `
                        <div class="ai-tag-suggestion">
                            <span>Suggests:</span>
                            <span class="ai-badge" id="ai-apply-tag-btn" data-tag="${data.category}">
                                <i class="fas fa-magic"></i> ${data.category}
                            </span>
                            <span class="ai-confidence">(${confidencePercent}% match)</span>
                        </div>
                    `;
                    
                    // Click suggestion badge to fill tag field
                    document.getElementById('ai-apply-tag-btn').addEventListener('click', function() {
                        categoryInput.value = this.getAttribute('data-tag');
                        showToast(`Applied category: ${this.getAttribute('data-tag')}`, 'info');
                    });
                } else {
                    document.getElementById('ai-prediction-result').innerHTML = 'Inspections pending further context...';
                }
            } catch (err) {
                console.error(err);
            }
        }, 500);
    });

    // Search bar event
    searchInput.addEventListener('input', () => {
        const query = searchInput.value.trim();
        
        if (query.length > 0) {
            clearSearchBtn.classList.remove('hidden');
        } else {
            clearSearchBtn.classList.add('hidden');
        }

        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
            if (query.length > 1) {
                searchSimilarQuestions(query);
            } else if (query.length === 0) {
                renderQuestions(allQuestions);
            }
        }, 300);
    });

    // Clear search
    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        clearSearchBtn.classList.add('hidden');
        renderQuestions(allQuestions);
    });

    // Toggle Tag Suggestions Dropdown
    tagDropdownBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        renderTagSuggestions();
        tagSuggestions.classList.toggle('hidden');
    });

    // Close dropdown on click outside
    document.addEventListener('click', () => {
        tagSuggestions.classList.add('hidden');
    });

    categoryInput.addEventListener('click', (e) => {
        e.stopPropagation();
    });
}

// Render available categories for auto-complete
function renderTagSuggestions() {
    const list = document.getElementById('tag-suggestions');
    list.innerHTML = '';
    
    if (existingTags.length === 0) {
        list.innerHTML = '<li class="disabled">No tags in database</li>';
        return;
    }

    existingTags.forEach(tag => {
        const li = document.createElement('li');
        li.textContent = tag;
        li.addEventListener('click', () => {
            document.getElementById('question-category').value = tag;
            list.classList.add('hidden');
        });
        list.appendChild(li);
    });
}

// Fetch dashboard data
async function loadDashboardData() {
    document.getElementById('questions-loader').classList.remove('hidden');
    document.getElementById('empty-questions-state').classList.add('hidden');
    document.getElementById('questions-list').innerHTML = '';

    try {
        // Fetch Questions
        const resQ = await fetch(`${API_BASE}/questions`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        allQuestions = await resQ.json();
        
        // Fetch Stats
        const resS = await fetch(`${API_BASE}/stats`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const stats = await resS.json();

        document.getElementById('questions-loader').classList.add('hidden');

        // Render Stats
        document.getElementById('stat-total-questions').textContent = stats.totalQuestions;
        document.getElementById('stat-active-categories').textContent = stats.categoryCounts.length;
        document.getElementById('stat-total-users').textContent = stats.totalUsers;

        existingTags = stats.categoryCounts.map(c => c.category);

        // Render Tag Distribution list in sidebar
        const distList = document.getElementById('category-distribution-list');
        distList.innerHTML = '';
        stats.categoryCounts.forEach(c => {
            const item = document.createElement('div');
            item.className = 'dist-item';
            item.innerHTML = `
                <span class="dist-tag tag-badge">${c.category}</span>
                <span class="dist-count">${c.count}</span>
            `;
            distList.appendChild(item);
        });

        // Render filter buttons
        renderCategoryFilters(stats.categoryCounts);

        // Render Questions list
        renderQuestions(allQuestions);

        // Keep current selection active if database was modified
        if (selectedQuestionId) {
            const currentSelected = allQuestions.find(q => q.id === selectedQuestionId);
            if (currentSelected) {
                selectQuestionCard(currentSelected);
            } else {
                resetInspector();
            }
        }
    } catch (err) {
        document.getElementById('questions-loader').classList.add('hidden');
        showToast('Failed to load dashboard data.', 'error');
        console.error(err);
    }
}

// Dynamic Filter Chips
function renderCategoryFilters(categoryCounts) {
    const filterContainer = document.getElementById('category-filters');
    filterContainer.innerHTML = '';

    // Create 'All' filter chip
    const allChip = document.createElement('button');
    allChip.className = `filter-chip ${activeCategoryFilter === 'all' ? 'active' : ''}`;
    allChip.textContent = 'All';
    allChip.setAttribute('data-category', 'all');
    allChip.addEventListener('click', () => setCategoryFilter('all'));
    filterContainer.appendChild(allChip);

    categoryCounts.forEach(c => {
        const chip = document.createElement('button');
        chip.className = `filter-chip ${activeCategoryFilter === c.category ? 'active' : ''}`;
        chip.textContent = c.category;
        chip.setAttribute('data-category', c.category);
        chip.addEventListener('click', () => setCategoryFilter(c.category));
        filterContainer.appendChild(chip);
    });
}

function setCategoryFilter(category) {
    activeCategoryFilter = category;
    
    // Update active UI classes
    document.querySelectorAll('.filter-chip').forEach(chip => {
        if (chip.getAttribute('data-category') === category) {
            chip.classList.add('active');
        } else {
            chip.classList.remove('active');
        }
    });

    const searchVal = document.getElementById('search-questions-input').value.trim();
    if (searchVal.length > 0) {
        // If there's an active search query, let's filter the search result instead
        searchSimilarQuestions(searchVal);
    } else {
        // Otherwise filter main repository list
        filterAndRenderRepository();
    }
}

function filterAndRenderRepository() {
    if (activeCategoryFilter === 'all') {
        renderQuestions(allQuestions);
    } else {
        const filtered = allQuestions.filter(q => q.category === activeCategoryFilter);
        renderQuestions(filtered);
    }
}

// Render main question cards
function renderQuestions(questions) {
    const container = document.getElementById('questions-list');
    const emptyState = document.getElementById('empty-questions-state');
    container.innerHTML = '';

    if (questions.length === 0) {
        emptyState.classList.remove('hidden');
        return;
    }

    emptyState.classList.add('hidden');

    questions.forEach(q => {
        const card = document.createElement('div');
        card.className = `question-card ${selectedQuestionId === q.id ? 'selected' : ''}`;
        card.setAttribute('data-id', q.id);
        
        // HSL dynamic card highlight depending on category hash
        const hue = getTagHue(q.category);
        card.style.borderLeft = `4px solid hsl(${hue}, 80%, 60%)`;

        card.innerHTML = `
            <p class="q-text">"${escapeHtml(q.text)}"</p>
            <div class="q-footer">
                <span class="tag-badge" style="background: hsla(${hue}, 80%, 60%, 0.15); border-color: hsla(${hue}, 80%, 60%, 0.3); color: hsl(${hue}, 80%, 85%)">${q.category}</span>
                <span class="creator-meta"><i class="fas fa-user"></i> ${escapeHtml(q.creator)}</span>
            </div>
        `;

        card.addEventListener('click', () => {
            selectQuestionCard(q);
        });

        container.appendChild(card);
    });
}

// Select a card and load AI inspect details
function selectQuestionCard(q) {
    selectedQuestionId = q.id;
    
    // Highlight active card
    document.querySelectorAll('.question-card').forEach(card => {
        if (parseInt(card.getAttribute('data-id')) === q.id) {
            card.classList.add('selected');
        } else {
            card.classList.remove('selected');
        }
    });

    // Activate Inspector Panel
    const inspectorCard = document.getElementById('ai-inspector-panel');
    const inactiveState = document.getElementById('ai-inspector-inactive');
    const activeState = document.getElementById('ai-inspector-active');

    inspectorCard.classList.remove('inactive');
    inactiveState.classList.add('hidden');
    activeState.classList.remove('hidden');

    // Populate selected question info
    document.getElementById('inspect-question-text').textContent = `"${q.text}"`;
    document.getElementById('inspect-question-creator').textContent = q.creator;
    
    const hue = getTagHue(q.category);
    const tagBadge = document.getElementById('inspect-question-tag');
    tagBadge.textContent = q.category;
    tagBadge.style.background = `hsla(${hue}, 80%, 60%, 0.15)`;
    tagBadge.style.borderColor = `hsla(${hue}, 80%, 60%, 0.3)`;
    tagBadge.style.color = `hsl(${hue}, 80%, 85%)`;

    // Trigger AI inspect algorithms
    fetchClassificationConfidence(q.text);
    fetchSimilarQuestions(q.text, q.id);
}

function resetInspector() {
    selectedQuestionId = null;
    const inspectorCard = document.getElementById('ai-inspector-panel');
    const inactiveState = document.getElementById('ai-inspector-inactive');
    const activeState = document.getElementById('ai-inspector-active');

    inspectorCard.classList.add('inactive');
    inactiveState.classList.remove('hidden');
    activeState.classList.add('hidden');
}

// ==========================================================================
// LOCAL AI / ML API INTEGRATIONS
// ==========================================================================

// Predict classification details for progress bar stats
async function fetchClassificationConfidence(text) {
    const metricsContainer = document.getElementById('inspect-classification-metrics');
    metricsContainer.innerHTML = '<div class="loader"><i class="fas fa-spinner fa-spin"></i> Processing weights...</div>';

    try {
        const res = await fetch(`${API_BASE}/questions/predict`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ text })
        });
        const data = await res.json();

        metricsContainer.innerHTML = '';
        if (res.ok && data.classifications && data.classifications.length > 0) {
            // Sort to show highest probability first
            data.classifications.sort((a, b) => b.confidence - a.confidence);

            // Display top 3 classifications
            data.classifications.slice(0, 3).forEach(c => {
                const pct = Math.round(c.confidence * 100);
                const hue = getTagHue(c.label);
                
                const row = document.createElement('div');
                row.className = 'metric-row';
                row.innerHTML = `
                    <div class="metric-info">
                        <span>${c.label}</span>
                        <span>${pct}%</span>
                    </div>
                    <div class="metric-bar-bg">
                        <div class="metric-bar-fill" style="width: 0%; background: linear-gradient(135deg, hsl(${hue}, 80%, 60%), hsl(${(hue+40)%360}, 80%, 60%))"></div>
                    </div>
                `;
                metricsContainer.appendChild(row);
                
                // Micro-animation for progress fill
                setTimeout(() => {
                    row.querySelector('.metric-bar-fill').style.width = `${pct}%`;
                }, 50);
            });
        } else {
            metricsContainer.innerHTML = '<p class="stats-desc text-muted">Insufficient model tags to calculate confidence details.</p>';
        }
    } catch (err) {
        console.error(err);
        metricsContainer.innerHTML = '<p class="stats-desc text-muted">Inspection weights unavailable.</p>';
    }
}

// Fetch similar questions for the selected question
async function fetchSimilarQuestions(text, id) {
    const similarContainer = document.getElementById('similar-questions-list');
    const loader = document.getElementById('similar-questions-loader');
    const emptyState = document.getElementById('empty-similar-state');

    similarContainer.innerHTML = '';
    loader.classList.remove('hidden');
    emptyState.classList.add('hidden');

    try {
        const res = await fetch(`${API_BASE}/questions/similar?text=${encodeURIComponent(text)}&excludeId=${id}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        loader.classList.add('hidden');

        if (res.ok && data.length > 0) {
            data.forEach(item => {
                const similarityPct = Math.round(item.score * 100);
                const q = item.question;
                const hue = getTagHue(q.category);

                const card = document.createElement('div');
                card.className = 'similar-card';
                card.innerHTML = `
                    <p class="similar-q-text">"${escapeHtml(q.text)}"</p>
                    <div class="similar-meta">
                        <span class="tag-badge" style="background: hsla(${hue}, 80%, 60%, 0.15); border-color: hsla(${hue}, 80%, 60%, 0.3); color: hsl(${hue}, 80%, 85%)">${q.category}</span>
                        <span class="similarity-score"><i class="fa-solid fa-code-merge"></i> ${similarityPct}% Match</span>
                    </div>
                `;
                
                // Click a similar question to select it
                card.addEventListener('click', () => {
                    const matchedQ = allQuestions.find(orig => orig.id === q.id);
                    if (matchedQ) selectQuestionCard(matchedQ);
                });

                similarContainer.appendChild(card);
            });
        } else {
            emptyState.classList.remove('hidden');
        }
    } catch (err) {
        loader.classList.add('hidden');
        similarContainer.innerHTML = '<p class="stats-desc text-muted">Failed to query similar questions.</p>';
        console.error(err);
    }
}

// Real-Time Query search (TF-IDF Cosine Similarity)
async function searchSimilarQuestions(queryText) {
    const listContainer = document.getElementById('questions-list');
    const emptyState = document.getElementById('empty-questions-state');
    
    listContainer.innerHTML = '<div class="loader"><i class="fas fa-spinner fa-spin"></i> Scoring database models...</div>';
    emptyState.classList.add('hidden');

    try {
        const res = await fetch(`${API_BASE}/questions/similar?text=${encodeURIComponent(queryText)}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await res.json();

        listContainer.innerHTML = '';
        
        let matchedQuestions = data.map(item => {
            // Include score inside the question object for display
            return {
                ...item.question,
                searchScore: item.score
            };
        });

        // Filter by category if a filter chip is active
        if (activeCategoryFilter !== 'all') {
            matchedQuestions = matchedQuestions.filter(q => q.category === activeCategoryFilter);
        }

        if (matchedQuestions.length === 0) {
            emptyState.classList.remove('hidden');
            return;
        }

        matchedQuestions.forEach(q => {
            const card = document.createElement('div');
            card.className = `question-card ${selectedQuestionId === q.id ? 'selected' : ''}`;
            card.setAttribute('data-id', q.id);
            
            const hue = getTagHue(q.category);
            card.style.borderLeft = `4px solid hsl(${hue}, 80%, 60%)`;

            const scorePct = Math.round(q.searchScore * 100);

            card.innerHTML = `
                <p class="q-text">"${escapeHtml(q.text)}"</p>
                <div class="q-footer">
                    <div>
                        <span class="tag-badge" style="background: hsla(${hue}, 80%, 60%, 0.15); border-color: hsla(${hue}, 80%, 60%, 0.3); color: hsl(${hue}, 80%, 85%)">${q.category}</span>
                        <span class="creator-meta ml-10"><i class="fas fa-user"></i> ${escapeHtml(q.creator)}</span>
                    </div>
                    <span class="similarity-score"><i class="fas fa-bolt"></i> ${scorePct}% Match</span>
                </div>
            `;

            card.addEventListener('click', () => {
                selectQuestionCard(q);
            });

            listContainer.appendChild(card);
        });
    } catch (err) {
        listContainer.innerHTML = '';
        showToast('Semantic search failed.', 'error');
        console.error(err);
    }
}

// ==========================================================================
// COLOR HASH UTILS & SECURITY HELPERS
// ==========================================================================
function getTagHue(tag) {
    if (!tag) return 0;
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
        hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    // Return positive hue angle between 0 and 360
    return Math.abs(hash % 360);
}

function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
