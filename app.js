// CommonGround bulletin board

// state
const STORAGE_KEYS = {
  users: 'commonground_users_v1',
  posts: 'commonground_posts_v1',
  session: 'commonground_session_v1'
};

const CATEGORIES = [
  'Announcements',
  'Events',
  'Help & requests',
  'Recommendations',
  'Lost & found',
  'General'
];

const AVATAR_COLORS = ['#e5d9c9', '#dce8d6', '#d9e2ef', '#efe0df', '#e4dff0', '#e9e5ce'];

let users = [];
let posts = [];
let currentUser = null;
let currentPage = 'home';
let activeCategory = 'All topics';
let activeSort = 'latest';
let searchTerm = '';
let openMenuPostId = null;
let toastTimer = null;

// helpers
function makeId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
}

function readStore(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (error) {
    console.warn(`Could not read ${key}:`, error);
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    showToast('Could not save changes to browser storage.');
    console.error(error);
    return false;
  }
}

function saveUsers() { writeStore(STORAGE_KEYS.users, users); }
function savePosts() { writeStore(STORAGE_KEYS.posts, posts); }

// escape html
function escapeHTML(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function getInitials(name = 'Community Member') {
  const parts = String(name).trim().split(/\s+/);
  let letters = '';
  for (let i = 0; i < parts.length && i < 2; i++) {
    if (parts[i]) letters += parts[i][0];
  }
  return letters.toUpperCase() || 'CM';
}

function getAvatarColor(id = '') {
  let total = 0;
  for (const ch of String(id)) total += ch.charCodeAt(0);
  return AVATAR_COLORS[total % AVATAR_COLORS.length];
}

function timeAgo(dateValue) {
  const date = new Date(dateValue);
  if (isNaN(date.getTime())) return 'Recently';

  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function fullDate(dateValue) {
  const date = new Date(dateValue);
  if (isNaN(date.getTime())) return 'Recently';
  return date.toLocaleString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit'
  });
}

// clean tags
function normalizeTags(rawText) {
  const parts = String(rawText).split(',');
  const result = [];
  for (const part of parts) {
    const cleaned = part.trim().replace(/^#/, '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    if (cleaned && !result.includes(cleaned)) result.push(cleaned);
    if (result.length >= 6) break;
  }
  return result;
}

function isAdmin() { return Boolean(currentUser && currentUser.role === 'admin'); }
function isOwner(post) { return Boolean(currentUser && post.authorId === currentUser.id); }
function canManage(post) { return isAdmin() || isOwner(post); }
function findPost(id) { return posts.find(post => post.id === id); }

// starter data
function ensureStarterData() {
  let storedUsers = readStore(STORAGE_KEYS.users, null);
  const demoModerator = {
    id: 'user_demo_moderator',
    name: 'Community Moderator',
    email: 'moderator@community.demo',
    password: 'demo1234',
    bio: 'Helping keep our community welcoming and useful.',
    role: 'admin',
    joinedAt: new Date().toISOString()
  };

  if (!storedUsers) {
    writeStore(STORAGE_KEYS.users, [demoModerator]);
  } else {
    const existingAdmin = storedUsers.find(u => u.id === demoModerator.id);
    if (existingAdmin) {
      existingAdmin.email = demoModerator.email;
    } else if (!storedUsers.some(u => u.email === demoModerator.email)) {
      storedUsers.push(demoModerator);
    }
    writeStore(STORAGE_KEYS.users, storedUsers);
  }

  if (!readStore(STORAGE_KEYS.posts, null)) {
    const now = Date.now();
    const starterPosts = [
      {
        id: 'post_welcome', authorId: 'seed_ava', authorName: 'Ava Bennett',
        category: 'Announcements', title: 'A warm welcome to our community board',
        body: 'This is our shared space for local updates, questions, recommendations, and community discussions.\n\nPlease be kind, post in the right category, and report anything concerning.',
        tags: ['community', 'welcome'], createdAt: new Date(now - 1000 * 60 * 28).toISOString(),
        likes: ['seed_1', 'seed_2', 'seed_3', 'seed_4'], comments: [], reports: [], status: 'published'
      },
      {
        id: 'post_market', authorId: 'seed_marcus', authorName: 'Marcus Lee',
        category: 'Events', title: 'Saturday morning community market',
        body: 'The community market is back this Saturday from 9 AM to 1 PM at the central garden. There will be homemade snacks, plants, crafts, and a book-exchange table.',
        tags: ['weekend', 'market', 'local'], createdAt: new Date(now - 1000 * 60 * 60 * 2).toISOString(),
        likes: ['seed_1', 'seed_3', 'seed_5'],
        comments: [
          { id: 'comment_market_1', authorId: 'seed_ria', authorName: 'Ria Kapoor', text: 'The book exchange is a great idea. See you there!', createdAt: new Date(now - 1000 * 60 * 60).toISOString() }
        ],
        reports: [], status: 'published'
      },
      {
        id: 'post_plants', authorId: 'seed_ria', authorName: 'Ria Kapoor',
        category: 'Recommendations', title: 'Looking for a good plant nursery nearby',
        body: 'I want to add a few easy-care plants to my balcony. Does anyone have a favourite nursery they would recommend?',
        tags: ['plants', 'recommendations'], createdAt: new Date(now - 1000 * 60 * 60 * 5).toISOString(),
        likes: ['seed_2', 'seed_4'], comments: [], reports: [], status: 'published'
      },
      {
        id: 'post_keys', authorId: 'seed_sam', authorName: 'Sam Wilson',
        category: 'Lost & found', title: 'Found: a set of keys near the garden gate',
        body: 'I found a small set of keys on a blue keyring near the garden gate this afternoon. Describe the keyring in the comments so I can return them.',
        tags: ['found', 'keys'], createdAt: new Date(now - 1000 * 60 * 60 * 9).toISOString(),
        likes: ['seed_1'], comments: [], reports: [], status: 'published'
      },
      {
        id: 'post_help', authorId: 'seed_nora', authorName: 'Nora Patel',
        category: 'Help & requests', title: 'Could someone recommend a bicycle repair shop?',
        body: 'My bicycle needs a quick tune-up before the weekend. Looking for a friendly and reasonably priced shop nearby.',
        tags: ['bicycle', 'help'], createdAt: new Date(now - 1000 * 60 * 60 * 14).toISOString(),
        likes: ['seed_2', 'seed_3', 'seed_5', 'seed_6'], comments: [], reports: [], status: 'published'
      },
      {
        id: 'post_book', authorId: 'seed_jon', authorName: 'Jon Miller',
        category: 'General', title: 'What is everyone reading this month?',
        body: 'I am making a reading list and would love to hear what books you have enjoyed recently!',
        tags: ['books', 'discussion'], createdAt: new Date(now - 1000 * 60 * 60 * 23).toISOString(),
        likes: ['seed_1', 'seed_4'], comments: [], reports: [], status: 'published'
      }
    ];
    writeStore(STORAGE_KEYS.posts, starterPosts);
  }
}

function loadStateFromStorage() {
  users = readStore(STORAGE_KEYS.users, []);
  posts = readStore(STORAGE_KEYS.posts, []);
  const sessionUserId = localStorage.getItem(STORAGE_KEYS.session);
  currentUser = users.find(user => user.id === sessionUserId) || null;
}

// modal and toast
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
}

function openModal(html, isWide = false) {
  const dialog = document.getElementById('appDialog');
  dialog.className = isWide ? 'modal modal-wide' : 'modal';
  dialog.innerHTML = `<div class="modal-box">${html}</div>`;

  const closeButton = dialog.querySelector('[data-close-modal]');
  if (closeButton) closeButton.addEventListener('click', closeModal);

  if (!dialog.open) dialog.showModal();
}

function closeModal() {
  const dialog = document.getElementById('appDialog');
  if (dialog && dialog.open) dialog.close();
}

function setupDialogEvents() {
  const dialog = document.getElementById('appDialog');
  if (!dialog) return;

  dialog.addEventListener('close', () => {
    dialog.innerHTML = '';
  });

  // close on backdrop click
  dialog.addEventListener('click', event => {
    if (event.target === dialog) closeModal();
  });
}

// navigation
function updateHeader() {
  const headerAccount = document.getElementById('headerAccount');
  if (!currentUser) {
    headerAccount.innerHTML = `
      <button type="button" class="text-button" onclick="openAuthModal('login')">Log in</button>
      <button type="button" class="button button-dark" onclick="openAuthModal('signup')">Join free</button>
    `;
  } else {
    const firstName = currentUser.name.split(' ')[0];
    headerAccount.innerHTML = `
      <button type="button" class="text-button" onclick="navigate('profile')">${escapeHTML(firstName)}</button>
      <button type="button" class="account-avatar" style="background:${getAvatarColor(currentUser.id)}" onclick="navigate('profile')" aria-label="Open profile">${escapeHTML(getInitials(currentUser.name))}</button>
    `;
  }

  // show moderation for admin
  const adminBtn = document.getElementById('adminNavBtn');
  if (adminBtn) adminBtn.hidden = !isAdmin();
}

function setActiveNavigation() {
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nav === currentPage);
  });
  document.querySelectorAll('[data-category]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.category === activeCategory);
  });
}

function toggleMobileMenu() {
  const sidebar = document.getElementById('leftSidebar');
  const button = document.getElementById('menuToggleBtn');
  if (!sidebar || !button) return;

  const isOpen = sidebar.classList.toggle('open');
  button.setAttribute('aria-expanded', String(isOpen));
}

function closeMobileMenu() {
  const sidebar = document.getElementById('leftSidebar');
  const button = document.getElementById('menuToggleBtn');
  if (sidebar) sidebar.classList.remove('open');
  if (button) button.setAttribute('aria-expanded', 'false');
}

function navigate(page) {
  closeMobileMenu();
  if ((page === 'my-posts' || page === 'profile') && !currentUser) {
    openAuthModal('login', 'Please log in to view this page.');
    return;
  }

  currentPage = page;
  openMenuPostId = null;
  setActiveNavigation();
  refreshCurrentPage();
  updateHeader();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function refreshCurrentPage() {
  if (currentPage === 'home') renderHomePage();
  else if (currentPage === 'my-posts') renderMyPostsPage();
  else if (currentPage === 'profile') renderProfilePage();
  else if (currentPage === 'admin') renderAdminPage();
}

function chooseCategory(category) {
  closeMobileMenu();
  activeCategory = category;
  currentPage = 'home';
  openMenuPostId = null;
  setActiveNavigation();
  renderHomePage();
}

function chooseSort(sort) {
  activeSort = sort === 'popular' ? 'popular' : 'latest';
  const select = document.getElementById('sortSelect');
  if (select) select.value = activeSort;

  document.querySelectorAll('[data-sort]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.sort === activeSort);
  });
  renderFeed();
}

function searchForTag(tag) {
  const input = document.getElementById('globalSearch');
  if (input) input.value = tag;
  searchTerm = tag;
  currentPage = 'home';
  activeCategory = 'All topics';
  setActiveNavigation();
  renderHomePage();
}

// pages
function renderHomePage() {
  const headingTitle = activeCategory === 'All topics'
    ? 'Around the community'
    : escapeHTML(activeCategory);

  document.getElementById('mainContent').innerHTML = `
    <section class="welcome-strip">
      <div>
        <div class="eyebrow">COMMUNITY BULLETIN BOARD</div>
        <h1>Good things happen <em>when we connect.</em></h1>
        <p>Share local updates, post questions, discover events, and join discussions in one organised place.</p>
      </div>
      <button type="button" class="button button-dark" onclick="openCreateModal()">Create a post</button>
    </section>

    <section class="feed-heading">
      <h2 id="feedTitle">${headingTitle}</h2>
      <p>Browse posts by category, search keywords, or sort by popularity.</p>
    </section>

    <div class="feed-toolbar">
      <div class="feed-tabs" role="tablist" aria-label="Sort posts">
        <button type="button" class="feed-tab ${activeSort === 'latest' ? 'active' : ''}" data-sort="latest" onclick="chooseSort('latest')">Latest</button>
        <button type="button" class="feed-tab ${activeSort === 'popular' ? 'active' : ''}" data-sort="popular" onclick="chooseSort('popular')">Popular</button>
      </div>
      <label class="sort-select-wrap">
        <span>Sort:</span>
        <select id="sortSelect" onchange="chooseSort(this.value)">
          <option value="latest" ${activeSort === 'latest' ? 'selected' : ''}>Most recent</option>
          <option value="popular" ${activeSort === 'popular' ? 'selected' : ''}>Most liked</option>
        </select>
      </label>
    </div>

    <section id="postFeed" class="post-feed" aria-live="polite"></section>
  `;

  renderFeed();
}

function renderMyPostsPage() {
  document.getElementById('mainContent').innerHTML = `
    <section class="page-heading">
      <div class="eyebrow">YOUR CONTRIBUTIONS</div>
      <h1>My posts</h1>
      <p>View, edit, or delete the posts you have shared.</p>
    </section>
    <section id="postFeed" class="post-feed"></section>
  `;

  const myPosts = posts
    .filter(post => post.authorId === currentUser.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  renderPostList(myPosts, 'Nothing posted yet', 'Your posts will appear here after you create one.');
}

function renderProfilePage() {
  const myPosts = posts
    .filter(post => post.authorId === currentUser.id)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const joinedLabel = new Date(currentUser.joinedAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' });

  document.getElementById('mainContent').innerHTML = `
    <section class="page-heading">
      <div class="eyebrow">YOUR ACCOUNT</div>
      <h1>My profile</h1>
      <p>Manage your details and view your activity.</p>
    </section>

    <section class="profile-panel">
      <div class="profile-panel-top">
        <div class="profile-avatar" style="background:${getAvatarColor(currentUser.id)}">${escapeHTML(getInitials(currentUser.name))}</div>
        <div>
          <h2>${escapeHTML(currentUser.name)}</h2>
          <p>${escapeHTML(currentUser.email)}</p>
          <p>${escapeHTML(currentUser.bio || 'No bio added yet.')}</p>
        </div>
      </div>
      <div class="profile-metrics">
        <div><strong>${myPosts.length}</strong><span>Posts</span></div>
        <div><strong>${joinedLabel}</strong><span>Joined</span></div>
      </div>
      <div class="modal-actions" style="justify-content:flex-start">
        <button type="button" class="button button-soft" onclick="openEditProfile()">Edit profile</button>
        <button type="button" class="button button-soft" onclick="logout()">Log out</button>
        ${isAdmin() ? `<button type="button" class="button button-dark" onclick="navigate('admin')">Moderation dashboard</button>` : ''}
      </div>
    </section>

    <section class="page-heading"><h2 style="font-size:18px">Recent posts</h2></section>
    <section id="postFeed" class="post-feed"></section>
  `;

  renderPostList(myPosts, 'No posts yet', 'Your shared posts will appear here.');
}

function renderAdminPage() {
  if (!isAdmin()) {
    document.getElementById('mainContent').innerHTML = `
      <div class="empty-state">
        <h3>Moderator access only</h3>
        <p>Log in with the demo moderator account to view this page.</p>
        <button type="button" class="button button-dark" onclick="openAuthModal('login')">Log in</button>
      </div>
    `;
    return;
  }

  const openReports = [];
  for (const post of posts) {
    for (const report of (post.reports || [])) {
      if (report.status === 'open') {
        openReports.push({
          id: report.id,
          reason: report.reason,
          reporterName: report.reporterName,
          postId: post.id,
          postTitle: post.title
        });
      }
    }
  }

  const publishedCount = posts.filter(post => post.status === 'published').length;
  const sortedPosts = posts.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const reportsHTML = openReports.length
    ? openReports.map(report => `
        <div class="moderation-row">
          <div class="moderation-copy">
            <strong>${escapeHTML(report.postTitle || 'Untitled post')}</strong>
            <small>${escapeHTML(report.reason)} Â· Reported by ${escapeHTML(report.reporterName || 'Member')}</small>
          </div>
          <div class="moderation-actions">
            <button type="button" class="tiny-button" onclick="openPost('${report.postId}')">View</button>
            <button type="button" class="tiny-button" onclick="resolveReport('${report.postId}', '${report.id}')">Dismiss</button>
            <button type="button" class="tiny-button danger" onclick="moderatePost('${report.postId}', 'hidden')">Hide post</button>
          </div>
        </div>
      `).join('')
    : '<p class="modal-note">No open reports.</p>';

  const postsListHTML = sortedPosts.map(post => `
    <div class="moderation-row">
      <div class="moderation-copy">
        <strong>${escapeHTML(post.title)}</strong>
        <small>${escapeHTML(post.authorName)} Â· ${escapeHTML(post.category)} Â· ${escapeHTML(post.status)}</small>
      </div>
      <div class="moderation-actions">
        <button type="button" class="tiny-button" onclick="openPost('${post.id}')">View</button>
        ${post.status === 'published'
          ? `<button type="button" class="tiny-button danger" onclick="moderatePost('${post.id}', 'hidden')">Hide</button>`
          : `<button type="button" class="tiny-button" onclick="moderatePost('${post.id}', 'published')">Restore</button>`}
        <button type="button" class="tiny-button danger" onclick="adminDeletePost('${post.id}')">Delete</button>
      </div>
    </div>
  `).join('');

  document.getElementById('mainContent').innerHTML = `
    <section class="page-heading">
      <div class="eyebrow">MODERATION</div>
      <h1>Moderation dashboard</h1>
      <p>Review reported posts and manage community content.</p>
    </section>

    <section class="stats">
      <div class="stat"><b>${posts.length}</b><span>All posts</span></div>
      <div class="stat"><b>${publishedCount}</b><span>Published</span></div>
      <div class="stat"><b>${openReports.length}</b><span>Open reports</span></div>
      <div class="stat"><b>${users.length}</b><span>Registered users</span></div>
    </section>

    <section class="admin-panel">
      <h3>Reported posts</h3>
      ${reportsHTML}
    </section>

    <section class="admin-panel">
      <h3>All posts</h3>
      ${postsListHTML}
    </section>
  `;
}

// feed
function renderFeed() {
  const feed = document.getElementById('postFeed');
  if (!feed) return;

  let visible = posts.filter(post => post.status === 'published');

  if (activeCategory !== 'All topics') {
    visible = visible.filter(post => post.category === activeCategory);
  }

  if (searchTerm.trim()) {
    const term = searchTerm.toLowerCase();
    visible = visible.filter(post => {
      const text = [post.title, post.body, post.authorName, post.category, ...(post.tags || [])]
        .join(' ')
        .toLowerCase();
      return text.includes(term);
    });
  }

  if (activeSort === 'popular') {
    visible.sort((a, b) => {
      const likeDiff = (b.likes ? b.likes.length : 0) - (a.likes ? a.likes.length : 0);
      if (likeDiff !== 0) return likeDiff;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
  } else {
    visible.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  }

  const emptyText = searchTerm
    ? 'Try a different keyword or clear your search.'
    : 'No posts in this category yet. Create the first one!';

  renderPostList(visible, 'No posts found', emptyText);
}

function renderPostList(list, emptyTitle, emptyText) {
  const feed = document.getElementById('postFeed');
  if (!feed) return;

  if (!list.length) {
    feed.innerHTML = `
      <div class="empty-state">
        <h3>${escapeHTML(emptyTitle)}</h3>
        <p>${escapeHTML(emptyText)}</p>
        <button type="button" class="button button-dark" onclick="openCreateModal()">Create a post</button>
      </div>
    `;
    return;
  }

  feed.innerHTML = list.map(postCardHTML).join('');
}

function postCardHTML(post) {
  const isLiked = Boolean(currentUser && (post.likes || []).includes(currentUser.id));
  const previewBody = post.body.length > 240 ? post.body.slice(0, 240) + 'â€¦' : post.body;
  const tagsHTML = (post.tags || [])
    .map(tag => `<button type="button" class="post-tag" onclick="searchForTag('${escapeHTML(tag)}')">#${escapeHTML(tag)}</button>`)
    .join('');
  const menuOpen = openMenuPostId === post.id;

  const menuItemsHTML = canManage(post)
    ? `
      <button type="button" class="post-menu-item" onclick="editPost('${post.id}')">Edit post</button>
      <button type="button" class="post-menu-item danger" onclick="deletePost('${post.id}')">Delete post</button>
    `
    : `<button type="button" class="post-menu-item" onclick="reportPost('${post.id}')">Report post</button>`;

  return `
    <article class="post-card" id="card-${post.id}">
      <header class="post-topline">
        <div class="post-avatar" style="background:${getAvatarColor(post.authorId)}">${escapeHTML(getInitials(post.authorName))}</div>
        <div class="post-author">
          <strong>${escapeHTML(post.authorName)}</strong>
          <small>${timeAgo(post.createdAt)}${post.updatedAt ? ' Â· edited' : ''}</small>
        </div>
        <span class="post-category">${escapeHTML(post.category)}</span>
        <div class="post-menu">
          <button type="button" class="post-menu-button" aria-label="Post options" aria-expanded="${menuOpen}" onclick="togglePostMenu(event, '${post.id}')">Â·Â·Â·</button>
          ${menuOpen ? `<div class="post-menu-dropdown" role="menu">${menuItemsHTML}</div>` : ''}
        </div>
      </header>

      <div class="post-content" onclick="openPost('${post.id}')">
        <h3 class="post-title">${escapeHTML(post.title)}</h3>
        <p class="post-body">${escapeHTML(previewBody)}</p>
        ${tagsHTML ? `<div class="post-tags">${tagsHTML}</div>` : ''}
      </div>

      <footer class="post-footer">
        <button type="button" class="post-action ${isLiked ? 'active' : ''}" onclick="toggleLike('${post.id}')">
          <span>${isLiked ? 'â™¥' : 'â™¡'}</span> ${(post.likes || []).length} likes
        </button>
        <button type="button" class="post-action" onclick="openPost('${post.id}')">
          <span>â–¢</span> ${(post.comments || []).length} comments
        </button>
      </footer>
    </article>
  `;
}

function togglePostMenu(event, postId) {
  event.stopPropagation();
  openMenuPostId = openMenuPostId === postId ? null : postId;
  refreshCurrentPage();
}

// auth
function openAuthModal(mode = 'login', message = '') {
  const isSignup = mode === 'signup';

  openModal(`
    <div class="modal-header">
      <div>
        <div class="modal-kicker">${isSignup ? 'CREATE ACCOUNT' : 'WELCOME BACK'}</div>
        <h2 id="modalTitle">${isSignup ? 'Join CommonGround' : 'Log in'}</h2>
      </div>
      <button type="button" class="modal-close" data-close-modal aria-label="Close" onclick="closeModal()">Ã—</button>
    </div>

    ${message ? `<p class="modal-note">${escapeHTML(message)}</p>` : ''}

    <form id="authForm" class="form-grid" novalidate>
      ${isSignup ? `
        <div class="form-field full">
          <label for="authName">Your name</label>
          <input id="authName" name="name" required maxlength="40" placeholder="Enter your name" autofocus>
        </div>` : ''}
      <div class="form-field full">
        <label for="authEmail">Email address</label>
        <input id="authEmail" name="email" type="email" required placeholder="you@example.com" ${isSignup ? '' : 'autofocus'}>
      </div>
      <div class="form-field full">
        <label for="authPassword">Password</label>
        <input id="authPassword" name="password" type="password" required minlength="${isSignup ? '6' : '1'}" placeholder="${isSignup ? 'At least 6 characters' : 'Your password'}">
      </div>
      <div class="form-field full">
        <p id="authError" class="form-error" hidden></p>
      </div>
      <div class="form-field full">
        <button class="button button-dark" type="submit">${isSignup ? 'Create account' : 'Log in'}</button>
      </div>
    </form>

    ${!isSignup ? `
      <div class="auth-demo">
        <strong>Demo Moderator Account:</strong><br>
        Email: moderator@community.demo | Password: demo1234<br>
        <button type="button" class="inline-link" onclick="fillDemoLogin()">Fill demo details</button>
      </div>` : ''}

    <p class="auth-switch">
      ${isSignup ? 'Already have an account?' : 'New here?'}
      <button type="button" class="inline-link" onclick="openAuthModal('${isSignup ? 'login' : 'signup'}')">
        ${isSignup ? 'Log in' : 'Create an account'}
      </button>
    </p>
  `);

  document.getElementById('authForm').addEventListener('submit', handleAuthSubmit);
}

function fillDemoLogin() {
  document.getElementById('authEmail').value = 'moderator@community.demo';
  document.getElementById('authPassword').value = 'demo1234';
}

function showAuthError(message) {
  const errorBox = document.getElementById('authError');
  if (errorBox) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }
  showToast(message);
}

function handleAuthSubmit(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const email = String(form.get('email')).trim().toLowerCase();
  const password = String(form.get('password'));
  const isSignup = form.has('name');
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (isSignup) {
    const name = String(form.get('name')).trim();
    if (name.length < 2) {
      showAuthError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!emailPattern.test(email)) {
      showAuthError('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }
    if (password.length < 6) {
      showAuthError('Password must be at least 6 characters long.');
      return;
    }
    if (users.some(user => user.email.toLowerCase() === email)) {
      showAuthError('An account with that email already exists.');
      return;
    }

    const newUser = {
      id: makeId('user'),
      name,
      email,
      password,
      bio: '',
      role: 'member',
      joinedAt: new Date().toISOString()
    };
    users.push(newUser);
    saveUsers();
    currentUser = newUser;
    localStorage.setItem(STORAGE_KEYS.session, newUser.id);
    closeModal();
    showToast(`Welcome, ${name.split(' ')[0]}!`);
    navigate('home');
  } else {
    if (!emailPattern.test(email)) {
      showAuthError('Please enter a valid email address (e.g. name@gmail.com).');
      return;
    }
    if (!password) {
      showAuthError('Please enter your password.');
      return;
    }
    const foundUser = users.find(user => user.email.toLowerCase() === email && user.password === password);
    if (!foundUser) {
      showAuthError('Email or password is incorrect.');
      return;
    }
    currentUser = foundUser;
    localStorage.setItem(STORAGE_KEYS.session, foundUser.id);
    closeModal();
    showToast(`Welcome back, ${foundUser.name.split(' ')[0]}!`);
    navigate('home');
  }
}

function logout() {
  localStorage.removeItem(STORAGE_KEYS.session);
  currentUser = null;
  closeModal();
  showToast('Logged out successfully.');
  navigate('home');
}

// posts
function openCreateModal(defaultCategory = '') {
  if (!currentUser) {
    openAuthModal('login', 'Log in or create an account to publish a post.');
    return;
  }

  const selected = CATEGORIES.includes(defaultCategory) ? defaultCategory : 'General';
  const categoryOptions = CATEGORIES.map(cat =>
    `<option value="${escapeHTML(cat)}" ${cat === selected ? 'selected' : ''}>${escapeHTML(cat)}</option>`
  ).join('');

  openModal(`
    <div class="modal-header">
      <div>
        <div class="modal-kicker">NEW CONTRIBUTION</div>
        <h2 id="modalTitle">Create a post</h2>
      </div>
      <button type="button" class="modal-close" data-close-modal aria-label="Close" onclick="closeModal()">Ã—</button>
    </div>

    <form id="postForm" class="form-grid">
      <div class="form-field full">
        <label for="postTitle">Title</label>
        <input id="postTitle" name="title" required minlength="4" maxlength="100" placeholder="Give your post a clear title" autofocus>
      </div>
      <div class="form-field">
        <label for="postCategory">Category</label>
        <select id="postCategory" name="category">${categoryOptions}</select>
      </div>
      <div class="form-field">
        <label for="postTags">Tags <span class="form-hint">(comma separated)</span></label>
        <input id="postTags" name="tags" maxlength="120" placeholder="e.g. weekend, books">
      </div>
      <div class="form-field full">
        <label for="postBody">Description</label>
        <textarea id="postBody" name="body" required minlength="10" maxlength="3000" placeholder="Share details with the community..."></textarea>
      </div>
      <div class="form-field full">
        <div class="modal-actions">
          <button type="button" class="button button-soft" onclick="closeModal()">Cancel</button>
          <button type="submit" class="button button-dark">Publish post</button>
        </div>
      </div>
    </form>
  `);

  document.getElementById('postForm').addEventListener('submit', handleCreatePostSubmit);
}

function handleCreatePostSubmit(event) {
  event.preventDefault();
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const form = new FormData(event.currentTarget);
  const title = String(form.get('title')).trim();
  const body = String(form.get('body')).trim();
  const category = String(form.get('category'));
  const tags = normalizeTags(form.get('tags'));

  if (title.length < 4 || body.length < 10) {
    showToast('Please enter a longer title and description.');
    return;
  }

  posts.unshift({
    id: makeId('post'),
    authorId: currentUser.id,
    authorName: currentUser.name,
    category,
    title,
    body,
    tags,
    createdAt: new Date().toISOString(),
    likes: [],
    comments: [],
    reports: [],
    status: 'published'
  });

  savePosts();
  closeModal();
  showToast('Post published!');
  activeCategory = 'All topics';
  currentPage = 'home';
  setActiveNavigation();
  renderHomePage();
}

function openPost(id) {
  openMenuPostId = null;
  const post = findPost(id);
  if (!post) {
    showToast('This post is no longer available.');
    return;
  }

  const isLiked = Boolean(currentUser && (post.likes || []).includes(currentUser.id));
  const comments = post.comments || [];

  const commentsHTML = comments.length
    ? comments.map(comment => `
        <div class="comment-row">
          <div class="comment-avatar">${escapeHTML(getInitials(comment.authorName))}</div>
          <div class="comment-bubble">
            <strong>${escapeHTML(comment.authorName)}</strong>
            <small> Â· ${timeAgo(comment.createdAt)}</small>
            <p>${escapeHTML(comment.text)}</p>
            ${currentUser && (currentUser.id === comment.authorId || isAdmin())
              ? `<button type="button" class="inline-link" onclick="deleteComment('${post.id}', '${comment.id}')">Delete</button>`
              : ''}
          </div>
        </div>
      `).join('')
    : '<p class="modal-note">No comments yet. Start the discussion.</p>';

  openModal(`
    <div class="modal-header">
      <div>
        <div class="modal-kicker">${escapeHTML(post.category.toUpperCase())} Â· ${timeAgo(post.createdAt)}</div>
        <h2 id="modalTitle">${escapeHTML(post.title)}</h2>
      </div>
      <button type="button" class="modal-close" data-close-modal aria-label="Close" onclick="closeModal()">Ã—</button>
    </div>

    <div class="post-topline" style="margin-bottom:14px">
      <div class="post-avatar" style="background:${getAvatarColor(post.authorId)}">${escapeHTML(getInitials(post.authorName))}</div>
      <div class="post-author">
        <strong>${escapeHTML(post.authorName)}</strong>
        <small>${fullDate(post.createdAt)}${post.updatedAt ? ' Â· edited' : ''}</small>
      </div>
    </div>

    <p class="modal-post-body">${escapeHTML(post.body)}</p>

    <div class="post-tags" style="margin:12px 0">
      ${(post.tags || []).map(tag => `<span class="post-tag">#${escapeHTML(tag)}</span>`).join('')}
    </div>

    <div class="modal-actions modal-divider-actions">
      <button type="button" class="button button-soft" onclick="toggleLike('${post.id}', true)">${isLiked ? 'â™¥ Liked' : 'â™¡ Like'} Â· ${(post.likes || []).length}</button>
      ${canManage(post)
        ? `<button type="button" class="button button-soft" onclick="editPost('${post.id}')">Edit</button>
           <button type="button" class="button button-danger" onclick="deletePost('${post.id}')">Delete</button>`
        : `<button type="button" class="button button-soft" onclick="reportPost('${post.id}')">âš‘ Report</button>`}
    </div>

    <div class="comment-section">
      <div class="modal-kicker">COMMENTS</div>
      <h3 class="comment-section-title">${comments.length} comments</h3>
      ${currentUser
        ? `<form id="commentForm" class="comment-form">
             <input name="comment" required maxlength="500" placeholder="Write a comment...">
             <button class="button button-dark" type="submit">Reply</button>
           </form>`
        : `<p class="modal-note">Log in to comment. <button type="button" class="inline-link" onclick="openAuthModal('login')">Log in</button></p>`}
      <div class="comment-list">${commentsHTML}</div>
    </div>
  `, true);

  const commentForm = document.getElementById('commentForm');
  if (commentForm) {
    commentForm.addEventListener('submit', event => handleCommentSubmit(event, post.id));
  }
}

function editPost(id) {
  openMenuPostId = null;
  const post = findPost(id);
  if (!post || !canManage(post)) {
    showToast('You cannot edit this post.');
    return;
  }

  const categoryOptions = CATEGORIES.map(cat =>
    `<option value="${escapeHTML(cat)}" ${cat === post.category ? 'selected' : ''}>${escapeHTML(cat)}</option>`
  ).join('');

  openModal(`
    <div class="modal-header">
      <div>
        <div class="modal-kicker">UPDATE POST</div>
        <h2 id="modalTitle">Edit post</h2>
      </div>
      <button type="button" class="modal-close" data-close-modal aria-label="Close" onclick="closeModal()">Ã—</button>
    </div>

    <form id="editPostForm" class="form-grid">
      <div class="form-field full">
        <label for="editTitle">Title</label>
        <input id="editTitle" name="title" value="${escapeHTML(post.title)}" required minlength="4" maxlength="100" autofocus>
      </div>
      <div class="form-field">
        <label for="editCategory">Category</label>
        <select id="editCategory" name="category">${categoryOptions}</select>
      </div>
      <div class="form-field">
        <label for="editTags">Tags</label>
        <input id="editTags" name="tags" value="${escapeHTML((post.tags || []).join(', '))}" maxlength="120">
      </div>
      <div class="form-field full">
        <label for="editBody">Description</label>
        <textarea id="editBody" name="body" required minlength="10" maxlength="3000">${escapeHTML(post.body)}</textarea>
      </div>
      <div class="form-field full">
        <div class="modal-actions">
          <button type="button" class="button button-soft" onclick="openPost('${post.id}')">Cancel</button>
          <button type="submit" class="button button-dark">Save changes</button>
        </div>
      </div>
    </form>
  `);

  document.getElementById('editPostForm').addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    post.title = String(form.get('title')).trim();
    post.category = String(form.get('category'));
    post.body = String(form.get('body')).trim();
    post.tags = normalizeTags(form.get('tags'));
    post.updatedAt = new Date().toISOString();
    savePosts();
    closeModal();
    refreshCurrentPage();
    showToast('Post updated.');
  });
}

function deletePost(id) {
  openMenuPostId = null;
  const post = findPost(id);
  if (!post || !canManage(post)) {
    showToast('You cannot delete this post.');
    return;
  }
  if (!confirm('Delete this post and its comments?')) return;

  posts = posts.filter(item => item.id !== id);
  savePosts();
  closeModal();
  refreshCurrentPage();
  showToast('Post deleted.');
}

function toggleLike(postId, insideModal = false) {
  if (!currentUser) {
    openAuthModal('login', 'Log in to like posts.');
    return;
  }
  const post = findPost(postId);
  if (!post) return;

  if (!post.likes) post.likes = [];
  const index = post.likes.indexOf(currentUser.id);
  if (index >= 0) post.likes.splice(index, 1);
  else post.likes.push(currentUser.id);

  savePosts();
  refreshCurrentPage();
  if (insideModal) openPost(postId);
}

// comments and admin
function handleCommentSubmit(event, postId) {
  event.preventDefault();
  if (!currentUser) {
    openAuthModal('login');
    return;
  }

  const text = String(new FormData(event.currentTarget).get('comment')).trim();
  if (!text) return;

  const post = findPost(postId);
  if (!post) return;

  if (!post.comments) post.comments = [];
  post.comments.push({
    id: makeId('comment'),
    authorId: currentUser.id,
    authorName: currentUser.name,
    text,
    createdAt: new Date().toISOString()
  });

  savePosts();
  refreshCurrentPage();
  openPost(postId);
  showToast('Comment added.');
}

function deleteComment(postId, commentId) {
  const post = findPost(postId);
  if (!post) return;

  const comment = (post.comments || []).find(item => item.id === commentId);
  if (!comment || !(isAdmin() || (currentUser && comment.authorId === currentUser.id))) {
    showToast('You cannot delete this comment.');
    return;
  }
  if (!confirm('Delete this comment?')) return;

  post.comments = post.comments.filter(item => item.id !== commentId);
  savePosts();
  refreshCurrentPage();
  openPost(postId);
}

function reportPost(id) {
  openMenuPostId = null;
  if (!currentUser) {
    openAuthModal('login', 'Log in to report a post.');
    return;
  }

  const post = findPost(id);
  if (!post) return;

  const alreadyReported = (post.reports || []).some(
    report => report.reporterId === currentUser.id && report.status === 'open'
  );
  if (alreadyReported) {
    showToast('You already reported this post.');
    return;
  }

  openModal(`
    <div class="modal-header">
      <div>
        <div class="modal-kicker">REPORT CONTENT</div>
        <h2 id="modalTitle">Report this post</h2>
      </div>
      <button type="button" class="modal-close" data-close-modal aria-label="Close" onclick="closeModal()">Ã—</button>
    </div>
    <p class="modal-note">Your report will be sent to the moderator for review.</p>
    <form id="reportForm" class="form-grid" style="margin-top:12px">
      <div class="form-field full">
        <label for="reportReason">Reason</label>
        <select name="reason" id="reportReason" required autofocus>
          <option value="">Choose a reason</option>
          <option>Spam or misleading content</option>
          <option>Harassment or personal attack</option>
          <option>Inappropriate content</option>
          <option>Incorrect or unsafe information</option>
          <option>Something else</option>
        </select>
      </div>
      <div class="form-field full">
        <label for="reportDetails">Additional details (optional)</label>
        <textarea id="reportDetails" name="details" maxlength="400" placeholder="Add context..."></textarea>
      </div>
      <div class="form-field full">
        <div class="modal-actions">
          <button type="button" class="button button-soft" onclick="closeModal()">Cancel</button>
          <button type="submit" class="button button-danger">Submit report</button>
        </div>
      </div>
    </form>
  `);

  document.getElementById('reportForm').addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const reason = String(form.get('reason'));
    const details = String(form.get('details')).trim();
    if (!reason) return;

    if (!post.reports) post.reports = [];
    post.reports.push({
      id: makeId('report'),
      reporterId: currentUser.id,
      reporterName: currentUser.name,
      reason: details ? `${reason}: ${details}` : reason,
      status: 'open',
      createdAt: new Date().toISOString()
    });

    savePosts();
    closeModal();
    showToast('Report sent to the moderator.');
  });
}

function moderatePost(id, newStatus) {
  if (!isAdmin()) return;
  const post = findPost(id);
  if (!post) return;

  post.status = newStatus;
  savePosts();
  renderAdminPage();
  showToast(newStatus === 'hidden' ? 'Post hidden from feed.' : 'Post restored to feed.');
}

function adminDeletePost(id) {
  if (!isAdmin()) return;
  if (!confirm('Permanently delete this post?')) return;

  posts = posts.filter(post => post.id !== id);
  savePosts();
  renderAdminPage();
  showToast('Post deleted.');
}

function resolveReport(postId, reportId) {
  if (!isAdmin()) return;
  const post = findPost(postId);
  const report = post && post.reports ? post.reports.find(item => item.id === reportId) : null;
  if (!report) return;

  report.status = 'reviewed';
  savePosts();
  renderAdminPage();
  showToast('Report dismissed.');
}

function openEditProfile() {
  if (!currentUser) return;

  openModal(`
    <div class="modal-header">
      <div>
        <div class="modal-kicker">PROFILE</div>
        <h2 id="modalTitle">Edit profile</h2>
      </div>
      <button type="button" class="modal-close" data-close-modal aria-label="Close" onclick="closeModal()">Ã—</button>
    </div>
    <form id="profileForm" class="form-grid">
      <div class="form-field full">
        <label for="profileName">Display name</label>
        <input id="profileName" name="name" required minlength="2" maxlength="40" value="${escapeHTML(currentUser.name)}" autofocus>
      </div>
      <div class="form-field full">
        <label for="profileBio">Short bio</label>
        <textarea id="profileBio" name="bio" maxlength="180" placeholder="Tell neighbours a little about you...">${escapeHTML(currentUser.bio || '')}</textarea>
      </div>
      <div class="form-field full">
        <div class="modal-actions">
          <button type="button" class="button button-soft" onclick="closeModal()">Cancel</button>
          <button type="submit" class="button button-dark">Save profile</button>
        </div>
      </div>
    </form>
  `);

  document.getElementById('profileForm').addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    if (name.length < 2) {
      showToast('Please enter a name with at least 2 characters.');
      return;
    }

    currentUser.name = name;
    currentUser.bio = String(form.get('bio')).trim();

    for (const post of posts) {
      if (post.authorId === currentUser.id) post.authorName = name;
      for (const comment of (post.comments || [])) {
        if (comment.authorId === currentUser.id) comment.authorName = name;
      }
    }

    saveUsers();
    savePosts();
    closeModal();
    loadStateFromStorage();
    updateHeader();
    renderProfilePage();
    showToast('Profile updated.');
  });
}

// init
function bindEvents() {
  const searchInput = document.getElementById('globalSearch');
  searchInput.value = '';

  searchInput.addEventListener('input', () => {
    searchTerm = searchInput.value;
    if (currentPage !== 'home') {
      currentPage = 'home';
      activeCategory = 'All topics';
      setActiveNavigation();
      renderHomePage();
      searchInput.focus();
    } else {
      renderFeed();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && openMenuPostId) {
      openMenuPostId = null;
      refreshCurrentPage();
    }
  });

  document.addEventListener('click', () => {
    if (openMenuPostId) {
      openMenuPostId = null;
      refreshCurrentPage();
    }
  });
}

function initialize() {
  ensureStarterData();
  loadStateFromStorage();
  setupDialogEvents();
  bindEvents();
  updateHeader();
  navigate('home');
}

initialize();

