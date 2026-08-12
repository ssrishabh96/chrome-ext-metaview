/**
 * MetaView — Background Service Worker
 * Handles side panel lifecycle, context menus, keyboard shortcuts,
 * and content script injection for meta data extraction.
 */

/* ─── Side Panel Setup ─── */
chrome.runtime.onInstalled.addListener(async (details) => {
  // Open onboarding on first install
  if (details.reason === 'install') {
    chrome.tabs.create({ url: 'onboarding.html' });
  }

  // Configure side panel behavior
  await chrome.sidePanel.setOptions({
    enabled: true,
    path: 'sidepanel.html'
  });
  await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });

  // Create context menu entries
  chrome.contextMenus.create({
    id: 'metaview-scan',
    title: 'Inspect Page Meta Tags',
    contexts: ['page']
  });

  chrome.contextMenus.create({
    id: 'metaview-check-og',
    title: 'Check Open Graph Tags',
    contexts: ['page']
  });

  chrome.contextMenus.create({
    id: 'metaview-heading-map',
    title: 'View Heading Structure',
    contexts: ['page']
  });
});

/* ─── Context Menu Handler ─── */
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (!tab || !tab.id) return;

  // Open side panel and trigger scan
  await chrome.sidePanel.open({ tabId: tab.id });

  const focusMap = {
    'metaview-scan': 'overview',
    'metaview-check-og': 'opengraph',
    'metaview-heading-map': 'headings'
  };

  setTimeout(() => {
    chrome.runtime.sendMessage({
      action: 'focusSection',
      section: focusMap[info.menuItemId] || 'overview'
    }).catch(() => {});
  }, 500);
});

/* ─── Keyboard Shortcut Handler ─── */
chrome.commands.onCommand.addListener(async (command) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab) return;

  if (command === 'open-metaview') {
    await chrome.sidePanel.open({ tabId: tab.id });
  } else if (command === 'scan-page') {
    await chrome.sidePanel.open({ tabId: tab.id });
    setTimeout(() => {
      chrome.runtime.sendMessage({ action: 'triggerScan' }).catch(() => {});
    }, 300);
  }
});

/* ─── Content Script Injection & Meta Extraction ─── */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'extractMeta') {
    extractMetaFromTab(message.tabId).then(sendResponse).catch(err => {
      sendResponse({ error: err.message });
    });
    return true; // Keep message channel open for async
  }

  if (message.action === 'getActiveTab') {
    chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
      sendResponse({ tab });
    });
    return true;
  }
});

async function extractMetaFromTab(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: extractPageMeta,
      world: 'MAIN'
    });
    return results[0]?.result || { error: 'No data extracted' };
  } catch (err) {
    return { error: `Cannot access page: ${err.message}` };
  }
}

/**
 * Injected function — runs in the page context to extract all meta data.
 * Returns a comprehensive object with all SEO-relevant information.
 */
function extractPageMeta() {
  const doc = document;
  const result = {
    url: location.href,
    timestamp: new Date().toISOString(),
    title: {},
    meta: {},
    openGraph: {},
    twitterCard: {},
    structuredData: [],
    headings: [],
    images: [],
    links: { internal: 0, external: 0, nofollow: 0, broken: [] },
    technical: {},
    performance: {}
  };

  /* ── Title ── */
  const titleEl = doc.querySelector('title');
  result.title = {
    text: titleEl ? titleEl.textContent.trim() : '',
    length: titleEl ? titleEl.textContent.trim().length : 0,
    optimal: titleEl ? (titleEl.textContent.trim().length >= 30 && titleEl.textContent.trim().length <= 60) : false
  };

  /* ── Meta Tags ── */
  const metas = doc.querySelectorAll('meta');
  const metaList = [];
  const metaByName = {};

  metas.forEach(meta => {
    const entry = {};
    for (const attr of meta.attributes) {
      entry[attr.name] = attr.value;
    }

    const name = meta.getAttribute('name') || meta.getAttribute('property') || meta.getAttribute('http-equiv') || '';
    const content = meta.getAttribute('content') || '';

    if (name) {
      metaByName[name.toLowerCase()] = content;
    }

    metaList.push(entry);
  });

  result.meta = {
    all: metaList,
    description: {
      text: metaByName['description'] || '',
      length: (metaByName['description'] || '').length,
      optimal: (metaByName['description'] || '').length >= 120 && (metaByName['description'] || '').length <= 160
    },
    keywords: metaByName['keywords'] || '',
    robots: metaByName['robots'] || '',
    viewport: metaByName['viewport'] || '',
    charset: doc.characterSet || '',
    author: metaByName['author'] || '',
    generator: metaByName['generator'] || '',
    canonical: (() => {
      const link = doc.querySelector('link[rel="canonical"]');
      return link ? link.href : '';
    })(),
    alternate: (() => {
      const links = doc.querySelectorAll('link[rel="alternate"]');
      return Array.from(links).map(l => ({
        href: l.href,
        hreflang: l.getAttribute('hreflang') || '',
        type: l.getAttribute('type') || ''
      }));
    })(),
    favicon: (() => {
      const link = doc.querySelector('link[rel="icon"], link[rel="shortcut icon"]');
      return link ? link.href : '';
    })()
  };

  /* ── Open Graph ── */
  const ogTags = doc.querySelectorAll('meta[property^="og:"]');
  ogTags.forEach(tag => {
    const prop = tag.getAttribute('property').replace('og:', '');
    const content = tag.getAttribute('content') || '';
    if (result.openGraph[prop]) {
      if (!Array.isArray(result.openGraph[prop])) {
        result.openGraph[prop] = [result.openGraph[prop]];
      }
      result.openGraph[prop].push(content);
    } else {
      result.openGraph[prop] = content;
    }
  });

  /* ── Twitter Card ── */
  const twitterTags = doc.querySelectorAll('meta[name^="twitter:"], meta[property^="twitter:"]');
  twitterTags.forEach(tag => {
    const name = (tag.getAttribute('name') || tag.getAttribute('property')).replace('twitter:', '');
    result.twitterCard[name] = tag.getAttribute('content') || '';
  });

  /* ── Structured Data (JSON-LD) ── */
  const jsonLdScripts = doc.querySelectorAll('script[type="application/ld+json"]');
  jsonLdScripts.forEach(script => {
    try {
      const data = JSON.parse(script.textContent);
      result.structuredData.push(data);
    } catch (e) {
      result.structuredData.push({ error: 'Invalid JSON-LD', raw: script.textContent.substring(0, 500) });
    }
  });

  /* ── Headings ── */
  const headingEls = doc.querySelectorAll('h1, h2, h3, h4, h5, h6');
  headingEls.forEach(h => {
    result.headings.push({
      level: parseInt(h.tagName[1]),
      text: h.textContent.trim().substring(0, 200),
      id: h.id || ''
    });
  });

  /* ── Images ── */
  const imgs = doc.querySelectorAll('img');
  let imagesWithAlt = 0;
  let imagesWithoutAlt = 0;
  const imageList = [];

  imgs.forEach((img, i) => {
    if (i >= 100) return; // Cap at 100 for performance
    const alt = img.getAttribute('alt');
    const hasAlt = alt !== null && alt.trim() !== '';
    if (hasAlt) imagesWithAlt++;
    else imagesWithoutAlt++;

    imageList.push({
      src: img.src || img.getAttribute('data-src') || '',
      alt: alt || '',
      hasAlt,
      width: img.naturalWidth || img.width || 0,
      height: img.naturalHeight || img.height || 0,
      loading: img.getAttribute('loading') || 'eager'
    });
  });

  result.images = {
    total: imgs.length,
    withAlt: imagesWithAlt,
    withoutAlt: imagesWithoutAlt,
    altCoverage: imgs.length > 0 ? Math.round((imagesWithAlt / imgs.length) * 100) : 100,
    list: imageList
  };

  /* ── Links ── */
  const links = doc.querySelectorAll('a[href]');
  const hostname = location.hostname;
  let internal = 0, external = 0, nofollow = 0;

  links.forEach(link => {
    try {
      const url = new URL(link.href, location.href);
      if (url.hostname === hostname) internal++;
      else external++;
      if (link.getAttribute('rel')?.includes('nofollow')) nofollow++;
    } catch (e) {}
  });

  result.links = { total: links.length, internal, external, nofollow };

  /* ── Technical ── */
  result.technical = {
    doctype: doc.doctype ? `<!DOCTYPE ${doc.doctype.name}>` : 'Missing',
    lang: doc.documentElement.lang || 'Not set',
    dir: doc.documentElement.dir || 'ltr',
    htmlClasses: doc.documentElement.className || '',
    bodyClasses: doc.body?.className || '',
    scripts: doc.querySelectorAll('script').length,
    stylesheets: doc.querySelectorAll('link[rel="stylesheet"]').length,
    inlineStyles: doc.querySelectorAll('style').length,
    iframes: doc.querySelectorAll('iframe').length,
    forms: doc.querySelectorAll('form').length,
    wordCount: (() => {
      const text = doc.body?.innerText || '';
      return text.split(/\s+/).filter(w => w.length > 0).length;
    })()
  };

  /* ── Performance Hints ── */
  try {
    const perf = performance.getEntriesByType('navigation')[0];
    if (perf) {
      result.performance = {
        domContentLoaded: Math.round(perf.domContentLoadedEventEnd - perf.fetchStart),
        loadComplete: Math.round(perf.loadEventEnd - perf.fetchStart),
        ttfb: Math.round(perf.responseStart - perf.fetchStart),
        domInteractive: Math.round(perf.domInteractive - perf.fetchStart),
        resourceCount: performance.getEntriesByType('resource').length,
        transferSize: Math.round(perf.transferSize / 1024) || 0
      };
    }
  } catch (e) {}

  return result;
}

/* ─── Tab Update Listener ─── */
chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === 'complete') {
    chrome.runtime.sendMessage({
      action: 'pageUpdated',
      tabId
    }).catch(() => {});
  }
});

/* ─── Alarm for periodic checks ─── */
chrome.alarms.create('metaview-cleanup', { periodInMinutes: 60 });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'metaview-cleanup') {
    // Clean up old scan history (keep last 100)
    const data = await chrome.storage.local.get('metaview_history');
    const history = data.metaview_history || [];
    if (history.length > 100) {
      await chrome.storage.local.set({
        metaview_history: history.slice(-100)
      });
    }
  }
});
