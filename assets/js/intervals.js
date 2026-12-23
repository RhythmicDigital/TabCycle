// Key for a URL: everything except the "#..." fragment, which single-page
// dashboards change while you use them.
function intervalUrlKey(url) {
    if (!url) return null;
    try {
        const u = new URL(url);
        return u.origin + u.pathname + u.search;
    } catch (e) {
        return url.split("#")[0];
    }
}

// Same domain and path, ignoring the query string. Used as a fallback match.
function intervalPathKey(url) {
    if (!url) return null;
    try {
        const u = new URL(url);
        return u.origin + u.pathname;
    } catch (e) {
        return url.split("#")[0].split("?")[0];
    }
}

// Find the URL rule for a tab: exact match first, then same domain and path.
function findUrlInterval(urlIntervals, url) {
    if (!urlIntervals || !url) return null;
    const key = intervalUrlKey(url);
    if (key && urlIntervals[key] > 0) return { key, value: urlIntervals[key] };

    const path = intervalPathKey(url);
    if (!path) return null;
    for (const [savedKey, value] of Object.entries(urlIntervals)) {
        if (value > 0 && intervalPathKey(savedKey) === path) return { key: savedKey, value };
    }
    return null;
}

// The interval (in seconds) a tab should be shown for.
function resolveTabInterval(tab, sessionIntervals, urlIntervals, defaultInterval) {
    const sessionValue = sessionIntervals?.[tab.id]?.value;
    if (sessionValue > 0) return sessionValue;
    const rule = findUrlInterval(urlIntervals, tab.pendingUrl || tab.url);
    if (rule) return rule.value;
    return defaultInterval;
}

// True if the tab has its own interval (not just the default).
function hasCustomInterval(tab, sessionIntervals, urlIntervals) {
    return sessionIntervals?.[tab.id]?.value > 0 ||
        !!findUrlInterval(urlIntervals, tab.pendingUrl || tab.url);
}

// Save a custom interval for a tab's URL. A value <= 0 or NaN removes it.
// Also clears any scheduled-tab override for this tab, prioritizing user's choice.
async function saveCustomInterval(tab, seconds) {
    const { urlIntervals = {} } = await chrome.storage.local.get("urlIntervals");
    const { tabIntervals = {} } = await chrome.storage.session.get("tabIntervals");
    const url = tab.pendingUrl || tab.url;

    // Replace whichever rule currently matches this tab (exact or path fallback).
    const existing = findUrlInterval(urlIntervals, url);
    if (existing) delete urlIntervals[existing.key];
    const key = intervalUrlKey(url);
    if (key && seconds > 0) urlIntervals[key] = seconds;

    delete tabIntervals[tab.id];
    await chrome.storage.local.set({ urlIntervals });
    await chrome.storage.session.set({ tabIntervals });
}

// Remove custom intervals (URL rules and session overrides) for these tabs.
async function clearCustomIntervals(tabs) {
    const { urlIntervals = {} } = await chrome.storage.local.get("urlIntervals");
    const { tabIntervals = {} } = await chrome.storage.session.get("tabIntervals");
    tabs.forEach((tab) => {
        let rule;
        while ((rule = findUrlInterval(urlIntervals, tab.pendingUrl || tab.url))) {
            delete urlIntervals[rule.key];
        }
        delete tabIntervals[tab.id];
    });
    await chrome.storage.local.set({ urlIntervals });
    await chrome.storage.session.set({ tabIntervals });
}

async function getIntervalMaps() {
    const { urlIntervals = {} } = await chrome.storage.local.get("urlIntervals");
    const { tabIntervals = {} } = await chrome.storage.session.get("tabIntervals");
    return { urlIntervals, sessionIntervals: tabIntervals };
}
