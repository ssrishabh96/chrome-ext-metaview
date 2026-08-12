/**
 * MetaView — Side Panel Controller
 * Orchestrates scanning, rendering, history, export, and settings.
 * 100% local — no data leaves the browser.
 */

/* ═══════════════════════════════════════════════════════════════
   STATE & INITIALIZATION
   ═══════════════════════════════════════════════════════════════ */

let currentData = null;
let settings = {
  autoScan: false,
  saveHistory: true,
  darkMode: false,
  exportFormat: 'json'
};

document.addEventListener('DOMContentLoaded', async () => {
  await loadSettings();
  applyTheme();
  setupTabNavigation();
  setupButtons();
  setupSettingsModal();
  setupMessageListeners();

  // Track open
  if (typeof EngagementTracker !== 'undefined') {
    EngagementTracker.trackOpen();
  }

  // Auto-scan if enabled
  if (settings.autoScan) {
    scanPage();
  }
});

/* ═══════════════════════════════════════════════════════════════
   SETTINGS
   ═══════════════════════════════════════════════════════════════ */

async function loadSettings() {
  const stored = await chrome.storage.local.get('metaview_settings');
  if (stored.metaview_settings) {
    settings = { ...settings, ...stored.metaview_settings };
  }
}

async function saveSettings() {
  await chrome.storage.local.set({ metaview_settings: settings });
}

function applyTheme() {
  if (settings.darkMode) {
    document.documentElement.setAttribute('data-theme', 'dark');
  } else {
    document.documentElement.removeAttribute('data-theme');
  }
}

function setupSettingsModal() {
  const modal = document.getElementById('settingsModal');
  const btnOpen = document.getElementById('btnSettings');
  const btnClose = document.getElementById('btnCloseSettings');

  btnOpen.addEventListener('click', () => {
    document.getElementById('settingAutoScan').checked = settings.autoScan;
    document.getElementById('settingSaveHistory').checked = settings.saveHistory;
    document.getElementById('settingDarkMode').checked = settings.darkMode;
    document.getElementById('settingExportFormat').value = settings.exportFormat;
    modal.classList.remove('mv-hidden');
    trackFeature('settings_open');
  });

  btnClose.addEventListener('click', () => modal.classList.add('mv-hidden'));
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.classList.add('mv-hidden');
  });

  document.getElementById('settingAutoScan').addEventListener('change', (e) => {
    settings.autoScan = e.target.checked;
    saveSettings();
  });

  document.getElementById('settingSaveHistory').addEventListener('change', (e) => {
    settings.saveHistory = e.target.checked;
    saveSettings();
  });

  document.getElementById('settingDarkMode').addEventListener('change', (e) => {
    settings.darkMode = e.target.checked;
    saveSettings();
    applyTheme();
  });

  document.getElementById('settingExportFormat').addEventListener('change', (e) => {
    settings.exportFormat = e.target.value;
    saveSettings();
  });
}

/* ═══════════════════════════════════════════════════════════════
   TAB NAVIGATION
   ═══════════════════════════════════════════════════════════════ */

function setupTabNavigation() {
  const tabs = document.querySelectorAll('.mv-tab');
  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const tabName = tab.dataset.tab;
      activateTab(tabName);
      trackFeature(`tab_${tabName}`);
    });
  });
}

function activateTab(tabName) {
  // Update tab buttons
  document.querySelectorAll('.mv-tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === tabName);
    t.setAttribute('aria-selected', t.dataset.tab === tabName);
  });

  // Update panels
  document.querySelectorAll('.mv-panel').forEach(p => {
    p.classList.toggle('mv-hidden', p.dataset.panel !== tabName);
  });

  // Show panel only if we have data
  if (!currentData && tabName !== 'history') return;

  // Render panel content on demand
  if (tabName === 'history') {
    renderHistory();
  }
}

/* ═══════════════════════════════════════════════════════════════
   SCANNING
   ═══════════════════════════════════════════════════════════════ */

function setupButtons() {
  document.getElementById('btnScan').addEventListener('click', scanPage);
  document.getElementById('btnExport').addEventListener('click', exportReport);
}

async function scanPage() {
  showState('loading');

  try {
    const { tab } = await chrome.runtime.sendMessage({ action: 'getActiveTab' });
    if (!tab || !tab.id) throw new Error('No active tab found');

    // Check for restricted pages
    if (tab.url?.startsWith('chrome://') || tab.url?.startsWith('chrome-extension://') ||
        tab.url?.startsWith('devtools://') || tab.url?.startsWith('about:')) {
      throw new Error('Cannot scan browser internal pages. Navigate to a regular webpage.');
    }

    const data = await chrome.runtime.sendMessage({
      action: 'extractMeta',
      tabId: tab.id
    });

    if (data.error) throw new Error(data.error);

    currentData = data;

    // Calculate SEO score
    currentData.seoScore = calculateSeoScore(currentData);

    // Save to history
    if (settings.saveHistory) {
      await saveToHistory(currentData);
    }

    // Render all panels
    renderOverview(currentData);
    renderSocial(currentData);
    renderHeadings(currentData);
    renderImages(currentData);
    renderTechnical(currentData);
    renderStructuredData(currentData);
    renderScoreBanner(currentData);

    showState('data');
    activateTab('overview');

    trackFeature('scan');

  } catch (err) {
    showError(err.message);
  }
}

function showState(state) {
  const empty = document.getElementById('emptyState');
  const loading = document.getElementById('loadingState');
  const error = document.getElementById('errorState');
  const banner = document.getElementById('scoreBanner');

  empty.classList.toggle('mv-hidden', state !== 'empty');
  loading.classList.toggle('mv-hidden', state !== 'loading');
  error.classList.toggle('mv-hidden', state !== 'error');
  banner.classList.toggle('mv-hidden', state !== 'data');

  // Hide/show all panels
  document.querySelectorAll('.mv-panel').forEach(p => {
    p.classList.add('mv-hidden');
  });
}

function showError(message) {
  showState('error');
  document.getElementById('errorMessage').textContent = message;
}

/* ═══════════════════════════════════════════════════════════════
   SEO SCORE CALCULATION
   ═══════════════════════════════════════════════════════════════ */

function calculateSeoScore(data) {
  let score = 0;
  let maxScore = 0;
  const checks = [];

  // Title (20 points)
  maxScore += 20;
  if (data.title.text) {
    if (data.title.optimal) {
      score += 20;
      checks.push({ name: 'Title length', status: 'pass', detail: `${data.title.length} chars (optimal)` });
    } else if (data.title.length > 0 && data.title.length < 70) {
      score += 12;
      checks.push({ name: 'Title length', status: 'warn', detail: `${data.title.length} chars` });
    } else {
      score += 5;
      checks.push({ name: 'Title length', status: 'fail', detail: `${data.title.length} chars (too ${data.title.length > 60 ? 'long' : 'short'})` });
    }
  } else {
    checks.push({ name: 'Title', status: 'fail', detail: 'Missing' });
  }

  // Description (15 points)
  maxScore += 15;
  if (data.meta.description.text) {
    if (data.meta.description.optimal) {
      score += 15;
      checks.push({ name: 'Meta description', status: 'pass', detail: `${data.meta.description.length} chars (optimal)` });
    } else if (data.meta.description.length > 0 && data.meta.description.length < 200) {
      score += 8;
      checks.push({ name: 'Meta description', status: 'warn', detail: `${data.meta.description.length} chars` });
    } else {
      score += 3;
      checks.push({ name: 'Meta description', status: 'fail', detail: `${data.meta.description.length} chars` });
    }
  } else {
    checks.push({ name: 'Meta description', status: 'fail', detail: 'Missing' });
  }

  // Open Graph (15 points)
  maxScore += 15;
  const ogFields = ['title', 'description', 'image', 'url'];
  const ogPresent = ogFields.filter(f => data.openGraph[f]).length;
  score += Math.round((ogPresent / ogFields.length) * 15);
  checks.push({
    name: 'Open Graph',
    status: ogPresent === ogFields.length ? 'pass' : ogPresent >= 2 ? 'warn' : 'fail',
    detail: `${ogPresent}/${ogFields.length} tags`
  });

  // Twitter Card (10 points)
  maxScore += 10;
  const twFields = ['card', 'title', 'description'];
  const twPresent = twFields.filter(f => data.twitterCard[f]).length;
  score += Math.round((twPresent / twFields.length) * 10);
  checks.push({
    name: 'Twitter Card',
    status: twPresent === twFields.length ? 'pass' : twPresent >= 1 ? 'warn' : 'fail',
    detail: `${twPresent}/${twFields.length} tags`
  });

  // Headings (10 points)
  maxScore += 10;
  const h1Count = data.headings.filter(h => h.level === 1).length;
  if (h1Count === 1) {
    score += 10;
    checks.push({ name: 'H1 tag', status: 'pass', detail: 'Single H1 found' });
  } else if (h1Count > 1) {
    score += 5;
    checks.push({ name: 'H1 tag', status: 'warn', detail: `${h1Count} H1s found (use one)` });
  } else {
    checks.push({ name: 'H1 tag', status: 'fail', detail: 'No H1 found' });
  }

  // Image alt text (10 points)
  maxScore += 10;
  if (data.images.total === 0) {
    score += 10;
    checks.push({ name: 'Image alts', status: 'pass', detail: 'No images' });
  } else {
    const altScore = Math.round((data.images.altCoverage / 100) * 10);
    score += altScore;
    checks.push({
      name: 'Image alts',
      status: data.images.altCoverage >= 90 ? 'pass' : data.images.altCoverage >= 50 ? 'warn' : 'fail',
      detail: `${data.images.altCoverage}% coverage`
    });
  }

  // Canonical URL (5 points)
  maxScore += 5;
  if (data.meta.canonical) {
    score += 5;
    checks.push({ name: 'Canonical URL', status: 'pass', detail: 'Set' });
  } else {
    checks.push({ name: 'Canonical URL', status: 'warn', detail: 'Not set' });
  }

  // Language (5 points)
  maxScore += 5;
  if (data.technical.lang && data.technical.lang !== 'Not set') {
    score += 5;
    checks.push({ name: 'Language', status: 'pass', detail: data.technical.lang });
  } else {
    checks.push({ name: 'Language', status: 'warn', detail: 'Not set' });
  }

  // Structured Data (5 points)
  maxScore += 5;
  if (data.structuredData.length > 0 && !data.structuredData[0]?.error) {
    score += 5;
    checks.push({ name: 'Structured data', status: 'pass', detail: `${data.structuredData.length} blocks` });
  } else {
    checks.push({ name: 'Structured data', status: 'warn', detail: 'None found' });
  }

  // Viewport (5 points)
  maxScore += 5;
  if (data.meta.viewport) {
    score += 5;
    checks.push({ name: 'Viewport meta', status: 'pass', detail: 'Set' });
  } else {
    checks.push({ name: 'Viewport meta', status: 'fail', detail: 'Missing' });
  }

  return {
    score: Math.round((score / maxScore) * 100),
    maxScore: 100,
    checks
  };
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — SCORE BANNER
   ═══════════════════════════════════════════════════════════════ */

function renderScoreBanner(data) {
  const scoreValue = document.getElementById('scoreValue');
  const scoreArc = document.getElementById('scoreArc');
  const scoreUrl = document.getElementById('scoreUrl');
  const scoreBadges = document.getElementById('scoreBadges');

  const score = data.seoScore.score;
  scoreValue.textContent = score;

  // Animate arc
  const circumference = 2 * Math.PI * 26; // r=26
  const offset = circumference - (score / 100) * circumference;
  scoreArc.style.strokeDasharray = circumference;
  scoreArc.style.strokeDashoffset = offset;

  // Color based on score
  let color;
  if (score >= 80) color = 'var(--color-success)';
  else if (score >= 50) color = 'var(--color-warning)';
  else color = 'var(--color-error)';
  scoreArc.style.stroke = color;
  scoreValue.style.color = color;

  // URL
  try {
    const url = new URL(data.url);
    scoreUrl.textContent = url.hostname + url.pathname;
  } catch {
    scoreUrl.textContent = data.url;
  }

  // Badges
  const badges = [];
  if (Object.keys(data.openGraph).length > 0) badges.push({ text: 'OG', class: 'mv-badge-success' });
  if (Object.keys(data.twitterCard).length > 0) badges.push({ text: 'TC', class: 'mv-badge-success' });
  if (data.structuredData.length > 0) badges.push({ text: 'Schema', class: 'mv-badge-success' });
  if (!data.meta.canonical) badges.push({ text: 'No Canonical', class: 'mv-badge-warning' });

  scoreBadges.innerHTML = badges.map(b =>
    `<span class="mv-badge ${b.class}">${b.text}</span>`
  ).join('');
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — OVERVIEW
   ═══════════════════════════════════════════════════════════════ */

function renderOverview(data) {
  // Title card
  const titleCard = document.getElementById('titleCard');
  const titleText = data.title.text || '(no title)';
  const titleLen = data.title.length;
  const titleOptimal = titleLen >= 30 && titleLen <= 60;
  const titleColor = titleOptimal ? 'var(--color-success)' : titleLen > 60 ? 'var(--color-warning)' : 'var(--color-error)';
  const titlePercent = Math.min(titleLen / 60 * 100, 100);

  titleCard.innerHTML = `
    <div class="mv-meta-value">${escapeHtml(titleText)}</div>
    <div class="mv-meta-length">
      <div class="mv-length-bar">
        <div class="mv-length-fill" style="width: ${titlePercent}%; background: ${titleColor}"></div>
      </div>
      <span class="mv-length-text">${titleLen}/60</span>
    </div>
    <span class="mv-meta-status ${titleOptimal ? 'mv-status-good' : titleLen > 0 ? 'mv-status-warn' : 'mv-status-bad'}">
      ${titleOptimal ? '✓ Optimal' : titleLen === 0 ? '✗ Missing' : titleLen > 60 ? '⚠ Too long' : '⚠ Too short'}
    </span>
  `;

  // Description card
  const descCard = document.getElementById('descriptionCard');
  const descText = data.meta.description.text || '(no description)';
  const descLen = data.meta.description.length;
  const descOptimal = descLen >= 120 && descLen <= 160;
  const descColor = descOptimal ? 'var(--color-success)' : descLen > 160 ? 'var(--color-warning)' : descLen > 0 ? 'var(--color-warning)' : 'var(--color-error)';
  const descPercent = Math.min(descLen / 160 * 100, 100);

  descCard.innerHTML = `
    <div class="mv-meta-value">${escapeHtml(descText)}</div>
    <div class="mv-meta-length">
      <div class="mv-length-bar">
        <div class="mv-length-fill" style="width: ${descPercent}%; background: ${descColor}"></div>
      </div>
      <span class="mv-length-text">${descLen}/160</span>
    </div>
    <span class="mv-meta-status ${descOptimal ? 'mv-status-good' : descLen === 0 ? 'mv-status-bad' : 'mv-status-warn'}">
      ${descOptimal ? '✓ Optimal' : descLen === 0 ? '✗ Missing' : descLen > 160 ? '⚠ Too long' : '⚠ Too short'}
    </span>
  `;

  // URL / Canonical card
  const urlCard = document.getElementById('urlCard');
  urlCard.innerHTML = `
    <div style="display: flex; flex-direction: column; gap: 8px;">
      <div>
        <span class="mv-tag-key">Current URL</span>
        <div class="mv-meta-value" style="font-size: 11px; font-family: var(--font-mono); word-break: break-all; margin-top: 2px;">
          ${escapeHtml(data.url)}
        </div>
      </div>
      <div>
        <span class="mv-tag-key">Canonical</span>
        <div class="mv-meta-value" style="font-size: 11px; font-family: var(--font-mono); word-break: break-all; margin-top: 2px;">
          ${data.meta.canonical ? escapeHtml(data.meta.canonical) : '<span style="color: var(--color-warning)">Not set</span>'}
        </div>
        ${data.meta.canonical && data.meta.canonical !== data.url ?
          '<span class="mv-meta-status mv-status-info">ℹ Canonical differs from current URL</span>' : ''}
      </div>
      ${data.meta.favicon ? `
      <div>
        <span class="mv-tag-key">Favicon</span>
        <div style="display: flex; align-items: center; gap: 8px; margin-top: 2px;">
          <img src="${escapeHtml(data.meta.favicon)}" width="16" height="16" style="border-radius: 2px;" onerror="this.style.display='none'">
          <span style="font-size: 11px; color: var(--text-secondary); font-family: var(--font-mono);">${escapeHtml(data.meta.favicon.split('/').pop())}</span>
        </div>
      </div>` : ''}
    </div>
  `;

  // Quick stats
  const quickStats = document.getElementById('quickStats');
  quickStats.innerHTML = `
    <div class="mv-stat-card">
      <div class="mv-stat-label">Words</div>
      <div class="mv-stat-value">${formatNumber(data.technical.wordCount)}</div>
    </div>
    <div class="mv-stat-card">
      <div class="mv-stat-label">Headings</div>
      <div class="mv-stat-value">${data.headings.length}</div>
    </div>
    <div class="mv-stat-card">
      <div class="mv-stat-label">Images</div>
      <div class="mv-stat-value">${data.images.total}</div>
      <div class="mv-stat-sub">${data.images.altCoverage}% with alt</div>
    </div>
    <div class="mv-stat-card">
      <div class="mv-stat-label">Links</div>
      <div class="mv-stat-value">${data.links.total}</div>
      <div class="mv-stat-sub">${data.links.internal} int / ${data.links.external} ext</div>
    </div>
  `;

  // All meta tags
  const metaList = document.getElementById('metaTagList');
  const metaCount = document.getElementById('metaCount');
  metaCount.textContent = data.meta.all.length;

  metaList.innerHTML = data.meta.all.map(meta => {
    const key = meta.name || meta.property || meta['http-equiv'] || meta.charset || 'unknown';
    const value = meta.content || meta.charset || '';
    return `
      <div class="mv-meta-item" onclick="this.classList.toggle('expanded')">
        <span class="mv-meta-item-key">${escapeHtml(key)}</span>
        <span class="mv-meta-item-value">${escapeHtml(value)}</span>
      </div>
    `;
  }).join('');
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — SOCIAL (OPEN GRAPH + TWITTER)
   ═══════════════════════════════════════════════════════════════ */

function renderSocial(data) {
  // OG Preview
  const ogPreview = document.getElementById('ogPreview');
  const ogImage = data.openGraph.image;
  const ogImageUrl = Array.isArray(ogImage) ? ogImage[0] : ogImage;
  const ogTitle = data.openGraph.title || data.title.text || '';
  const ogDesc = data.openGraph.description || data.meta.description.text || '';
  const ogSite = data.openGraph.site_name || '';

  ogPreview.innerHTML = `
    <div class="mv-preview-image">
      ${ogImageUrl ?
        `<img src="${escapeHtml(ogImageUrl)}" alt="OG Preview" onerror="this.outerHTML='<div class=mv-no-image>Image failed to load</div>'">` :
        '<div class="mv-no-image">No OG image set</div>'}
    </div>
    <div class="mv-preview-body">
      ${ogSite ? `<div class="mv-preview-site">${escapeHtml(ogSite)}</div>` : ''}
      <div class="mv-preview-title">${escapeHtml(ogTitle) || '<em>No title</em>'}</div>
      <div class="mv-preview-desc">${escapeHtml(ogDesc) || '<em>No description</em>'}</div>
    </div>
  `;

  // OG Tags list
  const ogTags = document.getElementById('ogTags');
  const ogEntries = Object.entries(data.openGraph);
  ogTags.innerHTML = ogEntries.length > 0 ? ogEntries.map(([key, val]) => `
    <div class="mv-tag-item">
      <span class="mv-tag-key">og:${escapeHtml(key)}</span>
      <span class="mv-tag-value">${escapeHtml(Array.isArray(val) ? val.join(', ') : val)}</span>
    </div>
  `).join('') : '<div class="mv-schema-empty">No Open Graph tags found</div>';

  // Twitter Preview
  const twitterPreview = document.getElementById('twitterPreview');
  const twCard = data.twitterCard.card || 'summary';
  const twImage = data.twitterCard.image || ogImageUrl || '';
  const twTitle = data.twitterCard.title || ogTitle;
  const twDesc = data.twitterCard.description || ogDesc;
  const isLarge = twCard === 'summary_large_image';

  twitterPreview.innerHTML = `
    <div class="mv-preview-card ${isLarge ? 'summary-large' : 'summary'}">
      <div class="mv-preview-image">
        ${twImage ?
          `<img src="${escapeHtml(twImage)}" alt="Twitter Preview" onerror="this.outerHTML='<div class=mv-no-image>No image</div>'">` :
          '<div class="mv-no-image">No image</div>'}
      </div>
      <div class="mv-preview-body" style="padding: 12px;">
        <div class="mv-preview-title">${escapeHtml(twTitle) || '<em>No title</em>'}</div>
        <div class="mv-preview-desc">${escapeHtml(twDesc) || '<em>No description</em>'}</div>
      </div>
    </div>
  `;

  // Twitter Tags list
  const twitterTags = document.getElementById('twitterTags');
  const twEntries = Object.entries(data.twitterCard);
  twitterTags.innerHTML = twEntries.length > 0 ? twEntries.map(([key, val]) => `
    <div class="mv-tag-item">
      <span class="mv-tag-key">twitter:${escapeHtml(key)}</span>
      <span class="mv-tag-value">${escapeHtml(val)}</span>
    </div>
  `).join('') : '<div class="mv-schema-empty">No Twitter Card tags found</div>';

  // Social checklist
  const checklist = document.getElementById('socialChecklist');
  const socialChecks = [
    { name: 'og:title', present: !!data.openGraph.title },
    { name: 'og:description', present: !!data.openGraph.description },
    { name: 'og:image', present: !!data.openGraph.image },
    { name: 'og:url', present: !!data.openGraph.url },
    { name: 'og:type', present: !!data.openGraph.type },
    { name: 'og:site_name', present: !!data.openGraph.site_name },
    { name: 'twitter:card', present: !!data.twitterCard.card },
    { name: 'twitter:title', present: !!data.twitterCard.title },
    { name: 'twitter:description', present: !!data.twitterCard.description },
    { name: 'twitter:image', present: !!data.twitterCard.image },
  ];

  checklist.innerHTML = socialChecks.map(c => `
    <div class="mv-check-item">
      <span class="mv-check-icon ${c.present ? 'mv-check-pass' : 'mv-check-fail'}">
        ${c.present ? '✓' : '✗'}
      </span>
      <span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-secondary);">${c.name}</span>
      <span class="mv-badge ${c.present ? 'mv-badge-success' : 'mv-badge-error'}" style="margin-left: auto;">
        ${c.present ? 'Set' : 'Missing'}
      </span>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — HEADINGS
   ═══════════════════════════════════════════════════════════════ */

function renderHeadings(data) {
  // Summary
  const summary = document.getElementById('headingSummary');
  const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  data.headings.forEach(h => counts[h.level]++);

  summary.innerHTML = Object.entries(counts).map(([level, count]) => `
    <div class="mv-heading-count">
      <span class="mv-heading-tag">H${level}</span>
      <span>${count}</span>
    </div>
  `).join('');

  // Tree view
  const tree = document.getElementById('headingTree');
  if (data.headings.length === 0) {
    tree.innerHTML = '<div class="mv-schema-empty">No headings found on this page</div>';
  } else {
    tree.innerHTML = data.headings.map(h => `
      <div class="mv-heading-node" style="padding-left: ${8 + (h.level - 1) * 16}px;">
        <span class="mv-heading-level h${h.level}">H${h.level}</span>
        <span class="mv-heading-text">${escapeHtml(h.text)}</span>
      </div>
    `).join('');
  }

  // Issues
  const issues = document.getElementById('headingIssues');
  const issueList = [];

  const h1Count = counts[1];
  if (h1Count === 0) {
    issueList.push({ type: 'error', text: 'No H1 tag found. Every page should have exactly one H1.' });
  } else if (h1Count > 1) {
    issueList.push({ type: 'warning', text: `${h1Count} H1 tags found. Best practice is to have exactly one H1 per page.` });
  } else {
    issueList.push({ type: 'success', text: 'Single H1 tag — good heading structure.' });
  }

  // Check for skipped levels
  let prevLevel = 0;
  for (const h of data.headings) {
    if (h.level > prevLevel + 1 && prevLevel > 0) {
      issueList.push({
        type: 'warning',
        text: `Heading level skipped: H${prevLevel} → H${h.level}. Consider using H${prevLevel + 1} instead.`
      });
      break;
    }
    prevLevel = h.level;
  }

  // Check for empty headings
  const emptyHeadings = data.headings.filter(h => !h.text.trim());
  if (emptyHeadings.length > 0) {
    issueList.push({ type: 'warning', text: `${emptyHeadings.length} empty heading(s) found.` });
  }

  if (data.headings.length === 0) {
    issueList.push({ type: 'error', text: 'No headings found at all. Add semantic heading structure.' });
  }

  if (issueList.length === 0) {
    issueList.push({ type: 'success', text: 'No heading issues detected.' });
  }

  issues.innerHTML = issueList.map(i => `
    <div class="mv-issue-item mv-issue-${i.type}">
      <span>${i.type === 'error' ? '✗' : i.type === 'warning' ? '⚠' : i.type === 'success' ? '✓' : 'ℹ'}</span>
      <span>${i.text}</span>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — IMAGES
   ═══════════════════════════════════════════════════════════════ */

function renderImages(data) {
  const summary = document.getElementById('imageSummary');
  summary.innerHTML = `
    <div class="mv-image-stat">
      <div class="mv-image-stat-value">${data.images.total}</div>
      <div class="mv-image-stat-label">Total</div>
    </div>
    <div class="mv-image-stat">
      <div class="mv-image-stat-value" style="color: var(--color-success)">${data.images.withAlt}</div>
      <div class="mv-image-stat-label">With Alt</div>
    </div>
    <div class="mv-image-stat">
      <div class="mv-image-stat-value" style="color: ${data.images.withoutAlt > 0 ? 'var(--color-error)' : 'var(--color-success)'}">${data.images.withoutAlt}</div>
      <div class="mv-image-stat-label">Missing Alt</div>
    </div>
  `;

  const grid = document.getElementById('imageGrid');
  if (data.images.list.length === 0) {
    grid.innerHTML = '<div class="mv-schema-empty">No images found on this page</div>';
    return;
  }

  grid.innerHTML = data.images.list.slice(0, 50).map(img => {
    const filename = img.src ? img.src.split('/').pop().split('?')[0].substring(0, 30) : 'unknown';
    return `
      <div class="mv-image-item">
        <img class="mv-image-thumb" src="${escapeHtml(img.src)}" alt="" loading="lazy" onerror="this.style.background='var(--color-error-bg)'; this.style.display='flex'">
        <div class="mv-image-info">
          <div class="mv-image-src" title="${escapeHtml(img.src)}">${escapeHtml(filename)}</div>
          ${img.hasAlt ?
            `<div class="mv-image-alt-text">${escapeHtml(img.alt.substring(0, 80))}${img.alt.length > 80 ? '…' : ''}</div>` :
            '<div class="mv-image-alt-missing">⚠ Missing alt text</div>'}
        </div>
        <div class="mv-image-dims">${img.width}×${img.height}</div>
      </div>
    `;
  }).join('');

  if (data.images.total > 50) {
    grid.innerHTML += `<div class="mv-schema-empty">Showing 50 of ${data.images.total} images</div>`;
  }
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — TECHNICAL
   ═══════════════════════════════════════════════════════════════ */

function renderTechnical(data) {
  const tech = document.getElementById('techDetails');
  tech.innerHTML = [
    ['DOCTYPE', data.technical.doctype],
    ['Language', data.technical.lang || 'Not set'],
    ['Direction', data.technical.dir],
    ['Charset', data.meta.charset],
    ['Viewport', data.meta.viewport || 'Not set'],
    ['Robots', data.meta.robots || 'Default (index, follow)'],
    ['Author', data.meta.author || 'Not set'],
    ['Generator', data.meta.generator || 'Not detected'],
    ['Word Count', formatNumber(data.technical.wordCount)],
    ['Scripts', data.technical.scripts],
    ['Stylesheets', data.technical.stylesheets],
    ['Inline Styles', data.technical.inlineStyles],
    ['iFrames', data.technical.iframes],
    ['Forms', data.technical.forms]
  ].map(([label, value]) => `
    <div class="mv-tech-row">
      <span class="mv-tech-label">${label}</span>
      <span class="mv-tech-value">${escapeHtml(String(value))}</span>
    </div>
  `).join('');

  // Performance
  const perf = document.getElementById('perfDetails');
  if (data.performance && data.performance.ttfb !== undefined) {
    perf.innerHTML = [
      ['Time to First Byte', `${data.performance.ttfb}ms`, data.performance.ttfb < 200],
      ['DOM Interactive', `${data.performance.domInteractive}ms`, data.performance.domInteractive < 2000],
      ['DOM Content Loaded', `${data.performance.domContentLoaded}ms`, data.performance.domContentLoaded < 3000],
      ['Full Load', `${data.performance.loadComplete}ms`, data.performance.loadComplete < 5000],
      ['Resources Loaded', data.performance.resourceCount, true],
      ['Transfer Size', `${data.performance.transferSize} KB`, data.performance.transferSize < 2000]
    ].map(([label, value, good]) => `
      <div class="mv-tech-row">
        <span class="mv-tech-label">${label}</span>
        <span class="mv-tech-value" style="color: ${good ? 'var(--color-success)' : 'var(--color-warning)'}">${value}</span>
      </div>
    `).join('');
  } else {
    perf.innerHTML = '<div class="mv-schema-empty">Performance data not available</div>';
  }

  // Links
  const links = document.getElementById('linkDetails');
  links.innerHTML = [
    ['Total Links', data.links.total],
    ['Internal Links', data.links.internal],
    ['External Links', data.links.external],
    ['Nofollow Links', data.links.nofollow]
  ].map(([label, value]) => `
    <div class="mv-tech-row">
      <span class="mv-tech-label">${label}</span>
      <span class="mv-tech-value">${value}</span>
    </div>
  `).join('');
}

/* ═══════════════════════════════════════════════════════════════
   RENDER — STRUCTURED DATA
   ═══════════════════════════════════════════════════════════════ */

function renderStructuredData(data) {
  const container = document.getElementById('schemaContent');
  const countBadge = document.getElementById('schemaCount');
  countBadge.textContent = data.structuredData.length;

  if (data.structuredData.length === 0) {
    container.innerHTML = '<div class="mv-schema-empty">No JSON-LD structured data found on this page.</div>';
    return;
  }

  container.innerHTML = data.structuredData.map((schema, i) => {
    const type = schema['@type'] || schema.error || 'Unknown';
    const json = JSON.stringify(schema, null, 2);
    return `
      <div class="mv-schema-block" data-index="${i}">
        <div class="mv-schema-header" onclick="this.parentElement.classList.toggle('expanded')">
          <span class="mv-schema-type">${escapeHtml(Array.isArray(type) ? type.join(', ') : type)}</span>
          <span class="mv-schema-toggle">▼</span>
        </div>
        <div class="mv-schema-body">
          <pre class="mv-schema-code">${escapeHtml(json)}</pre>
        </div>
      </div>
    `;
  }).join('');
}

/* ═══════════════════════════════════════════════════════════════
   HISTORY
   ═══════════════════════════════════════════════════════════════ */

async function saveToHistory(data) {
  const stored = await chrome.storage.local.get('metaview_history');
  const history = stored.metaview_history || [];

  history.push({
    url: data.url,
    score: data.seoScore.score,
    title: data.title.text,
    timestamp: data.timestamp
  });

  // Keep last 100
  if (history.length > 100) history.splice(0, history.length - 100);

  await chrome.storage.local.set({ metaview_history: history });
}

async function renderHistory() {
  const container = document.getElementById('historyList');
  const stored = await chrome.storage.local.get('metaview_history');
  const history = (stored.metaview_history || []).reverse();

  if (history.length === 0) {
    container.innerHTML = '<div class="mv-history-empty">No scan history yet. Scan a page to get started.</div>';
    return;
  }

  container.innerHTML = history.map(entry => {
    const scoreColor = entry.score >= 80 ? 'var(--color-success)' : entry.score >= 50 ? 'var(--color-warning)' : 'var(--color-error)';
    const time = new Date(entry.timestamp);
    const timeStr = time.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

    return `
      <div class="mv-history-item" title="${escapeHtml(entry.url)}">
        <span class="mv-history-score" style="color: ${scoreColor}">${entry.score}</span>
        <div class="mv-history-info">
          <div class="mv-history-url">${escapeHtml(entry.title || entry.url)}</div>
          <div class="mv-history-time">${timeStr}</div>
        </div>
      </div>
    `;
  }).join('');

  // Clear history button
  document.getElementById('btnClearHistory').addEventListener('click', async () => {
    await chrome.storage.local.set({ metaview_history: [] });
    renderHistory();
    trackFeature('clear_history');
  });
}

/* ═══════════════════════════════════════════════════════════════
   EXPORT
   ═══════════════════════════════════════════════════════════════ */

async function exportReport() {
  if (!currentData) {
    showToast('No data to export. Scan a page first.');
    return;
  }

  let content, filename, mimeType;
  const format = settings.exportFormat;

  switch (format) {
    case 'json':
      content = JSON.stringify(currentData, null, 2);
      filename = `metaview-report-${Date.now()}.json`;
      mimeType = 'application/json';
      break;

    case 'markdown':
      content = generateMarkdownReport(currentData);
      filename = `metaview-report-${Date.now()}.md`;
      mimeType = 'text/markdown';
      break;

    case 'csv':
      content = generateCsvReport(currentData);
      filename = `metaview-report-${Date.now()}.csv`;
      mimeType = 'text/csv';
      break;

    case 'html':
      content = generateHtmlReport(currentData);
      filename = `metaview-report-${Date.now()}.html`;
      mimeType = 'text/html';
      break;

    default:
      content = JSON.stringify(currentData, null, 2);
      filename = `metaview-report-${Date.now()}.json`;
      mimeType = 'application/json';
  }

  // Download via blob
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);

  showToast(`Exported as ${format.toUpperCase()}`);
  trackFeature('export_' + format);
}

function generateMarkdownReport(data) {
  let md = `# MetaView SEO Report\n\n`;
  md += `**URL:** ${data.url}\n`;
  md += `**Scanned:** ${new Date(data.timestamp).toLocaleString()}\n`;
  md += `**SEO Score:** ${data.seoScore.score}/100\n\n`;

  md += `## Title\n${data.title.text || '(missing)'} (${data.title.length} chars)\n\n`;
  md += `## Description\n${data.meta.description.text || '(missing)'} (${data.meta.description.length} chars)\n\n`;

  md += `## Open Graph\n`;
  Object.entries(data.openGraph).forEach(([k, v]) => {
    md += `- **og:${k}:** ${Array.isArray(v) ? v.join(', ') : v}\n`;
  });
  md += '\n';

  md += `## Twitter Card\n`;
  Object.entries(data.twitterCard).forEach(([k, v]) => {
    md += `- **twitter:${k}:** ${v}\n`;
  });
  md += '\n';

  md += `## Headings\n`;
  data.headings.forEach(h => {
    md += `${'  '.repeat(h.level - 1)}- H${h.level}: ${h.text}\n`;
  });
  md += '\n';

  md += `## Images\nTotal: ${data.images.total} | With Alt: ${data.images.withAlt} | Missing Alt: ${data.images.withoutAlt}\n\n`;

  md += `## SEO Checks\n`;
  data.seoScore.checks.forEach(c => {
    md += `- [${c.status === 'pass' ? 'x' : ' '}] ${c.name}: ${c.detail}\n`;
  });

  return md;
}

function generateCsvReport(data) {
  let csv = 'Category,Property,Value,Status\n';
  csv += `Title,Text,"${data.title.text}",${data.title.optimal ? 'Optimal' : 'Review'}\n`;
  csv += `Title,Length,${data.title.length},\n`;
  csv += `Description,Text,"${data.meta.description.text}",${data.meta.description.optimal ? 'Optimal' : 'Review'}\n`;
  csv += `Description,Length,${data.meta.description.length},\n`;

  Object.entries(data.openGraph).forEach(([k, v]) => {
    csv += `OpenGraph,og:${k},"${Array.isArray(v) ? v.join('; ') : v}",Set\n`;
  });

  Object.entries(data.twitterCard).forEach(([k, v]) => {
    csv += `TwitterCard,twitter:${k},"${v}",Set\n`;
  });

  data.seoScore.checks.forEach(c => {
    csv += `SEO Check,${c.name},"${c.detail}",${c.status}\n`;
  });

  return csv;
}

function generateHtmlReport(data) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>MetaView Report — ${escapeHtml(data.title.text)}</title>
  <style>
    body { font-family: Inter, system-ui, sans-serif; max-width: 800px; margin: 40px auto; padding: 0 20px; color: #1a1a2e; line-height: 1.6; }
    h1 { color: #6366f1; }
    .score { font-size: 48px; font-weight: 900; }
    .pass { color: #22c55e; } .warn { color: #f59e0b; } .fail { color: #ef4444; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid #e2e8f0; }
    th { font-weight: 600; background: #f8fafc; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
  </style>
</head>
<body>
  <h1>MetaView SEO Report</h1>
  <p><strong>URL:</strong> <code>${escapeHtml(data.url)}</code></p>
  <p><strong>Scanned:</strong> ${new Date(data.timestamp).toLocaleString()}</p>
  <p class="score ${data.seoScore.score >= 80 ? 'pass' : data.seoScore.score >= 50 ? 'warn' : 'fail'}">${data.seoScore.score}/100</p>

  <h2>SEO Checks</h2>
  <table>
    <tr><th>Check</th><th>Status</th><th>Detail</th></tr>
    ${data.seoScore.checks.map(c => `<tr><td>${c.name}</td><td class="${c.status === 'pass' ? 'pass' : c.status === 'warn' ? 'warn' : 'fail'}">${c.status.toUpperCase()}</td><td>${c.detail}</td></tr>`).join('')}
  </table>

  <h2>Title</h2>
  <p>${escapeHtml(data.title.text || '(missing)')} <em>(${data.title.length} chars)</em></p>

  <h2>Meta Description</h2>
  <p>${escapeHtml(data.meta.description.text || '(missing)')} <em>(${data.meta.description.length} chars)</em></p>

  <h2>Open Graph Tags</h2>
  <table>
    <tr><th>Property</th><th>Value</th></tr>
    ${Object.entries(data.openGraph).map(([k, v]) => `<tr><td><code>og:${k}</code></td><td>${escapeHtml(Array.isArray(v) ? v.join(', ') : v)}</td></tr>`).join('')}
  </table>

  <h2>Twitter Card Tags</h2>
  <table>
    <tr><th>Property</th><th>Value</th></tr>
    ${Object.entries(data.twitterCard).map(([k, v]) => `<tr><td><code>twitter:${k}</code></td><td>${escapeHtml(v)}</td></tr>`).join('')}
  </table>

  <h2>Headings (${data.headings.length})</h2>
  <table>
    <tr><th>Level</th><th>Text</th></tr>
    ${data.headings.map(h => `<tr><td>H${h.level}</td><td>${escapeHtml(h.text)}</td></tr>`).join('')}
  </table>

  <h2>Images (${data.images.total})</h2>
  <p>With Alt: ${data.images.withAlt} | Missing Alt: ${data.images.withoutAlt} | Coverage: ${data.images.altCoverage}%</p>

  <p style="margin-top: 40px; color: #94a3b8; font-size: 12px;">Generated by MetaView — SEO Meta Inspector</p>
</body>
</html>`;
}

/* ═══════════════════════════════════════════════════════════════
   MESSAGE LISTENERS
   ═══════════════════════════════════════════════════════════════ */

function setupMessageListeners() {
  chrome.runtime.onMessage.addListener((message) => {
    if (message.action === 'focusSection') {
      activateTab(message.section);
      if (!currentData) scanPage();
    }
    if (message.action === 'triggerScan') {
      scanPage();
    }
    if (message.action === 'pageUpdated') {
      if (settings.autoScan && currentData) {
        scanPage();
      }
    }
  });
}

/* ═══════════════════════════════════════════════════════════════
   UTILITIES
   ═══════════════════════════════════════════════════════════════ */

function escapeHtml(str) {
  if (!str) return '';
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function formatNumber(num) {
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return String(num);
}

function showToast(message) {
  const existing = document.querySelector('.mv-copied');
  if (existing) existing.remove();

  const toast = document.createElement('div');
  toast.className = 'mv-copied';
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => toast.remove(), 2000);
}

function trackFeature(feature) {
  if (typeof EngagementTracker !== 'undefined') {
    EngagementTracker.trackFeature(feature);
  }
}
