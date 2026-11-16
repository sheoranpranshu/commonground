// state
const CATEGORIES = ['Announcements', 'Events', 'Help & requests', 'Recommendations', 'Lost & found', 'General'];
let posts = [
  { id: 'post_1', authorName: 'Ava Bennett', category: 'Announcements', title: 'Welcome to our community board', body: 'Share local updates, questions, and recommendations.', tags: ['community', 'welcome'] }
];
let activeCategory = 'All topics';

// mobile menu
function toggleMobileMenu() {
  document.getElementById('leftSidebar').classList.toggle('open');
}

function chooseCategory(cat) {
  activeCategory = cat;
  renderFeed();
}

// feed
function renderFeed() {
  const feed = document.getElementById('postFeed');
  if (!feed) return;
  const visible = posts.filter(p => activeCategory === 'All topics' || p.category === activeCategory);
  feed.innerHTML = visible.map(p => `<article class="post-card"><h3>${p.title}</h3><p>${p.body}</p></article>`).join('');
}
