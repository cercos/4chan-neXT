(() => {
  const DEV_STAMP = '__XT_DEV_STAMP__';
  const PENDING = 'xtDevReloadTabs';
  const siteTabs = async () => {
    try {
      return await chrome.tabs.query({ url: chrome.runtime.getManifest().host_permissions });
    } catch (e) {
      return [];
    }
  };
  const latestStamp = async () => {
    try {
      const res = await fetch(chrome.runtime.getURL('build-stamp.json') + '?t=' + Date.now(), { cache: 'no-store' });
      return (await res.json()).stamp;
    } catch (e) {
      return null;
    }
  };
  let busy = false;
  const check = async (/** @type {boolean} */ fromPage) => {
    if (busy) return;
    busy = true;
    try {
      const stamp = await latestStamp();
      if (!stamp || stamp === DEV_STAMP) return;
      const tabs = await siteTabs();
      if (tabs.length && !fromPage) return;
      await chrome.storage.local.set({ [PENDING]: tabs.map(t => t.id) });
      chrome.runtime.reload();
    } finally {
      busy = false;
    }
  };
  chrome.storage.local.get(PENDING).then(async (items) => {
    const ids = items[PENDING];
    if (!ids) return;
    await chrome.storage.local.remove(PENDING);
    for (const id of ids) chrome.tabs.reload(id).catch(() => {});
  });
  chrome.alarms.create('xt-dev-reload', { periodInMinutes: 0.5 });
  chrome.alarms.onAlarm.addListener(a => { if (a.name === 'xt-dev-reload') check(false); });
  chrome.runtime.onConnect.addListener(port => { if (port.name === 'xt-dev-check') { port.disconnect(); check(true); } });
})();
