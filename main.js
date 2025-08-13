const { app, BrowserWindow, BrowserView, ipcMain, Menu, clipboard, shell, protocol, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

// [수정] SSL/TLS 인증서 오류를 무시하여 특정 사이트 접속 문제를 해결합니다.
// 경고: 이 설정은 보안을 저하시킬 수 있으므로 주의해서 사용해야 합니다.
app.commandLine.appendSwitch('ignore-certificate-errors');


// 동적 import를 위한 변수 선언
let Store;
let store;

// --- 상수 정의 ---
const sidebarWidth = 60; // 사이드바 너비

// --- 기본 설정 값 ---
const defaultSettings = {
    search: {
        defaultEngine: 'https://www.google.com/search?q='
    },
    startup: {
        onStartup: 'new-tab' // 'new-tab' or 'restore-session'
    },
    privacy: {
        clearHistoryOnClose: false
    },
    downloads: {
        path: '', // 앱 시작 시 동적으로 설정
    }
};

let win;
let suggestionsView; // 자동 완성 제안을 위한 BrowserView
const tabs = new Map();
const downloads = new Map(); // 진행중인 다운로드 관리
let activeTabId = null;
let tabOrder = []; // 탭 순서 관리 배열

// --- 특별 페이지 탭 ID 관리 ---
let settingsTabId = null;
let historyTabId = null;
let downloadsTabId = null;

const getActiveTab = () => tabs.get(activeTabId);

// --- 세션 및 데이터 관리 ---
const saveSession = () => {
    if (!store) return;
    const openTabs = tabOrder.map(tabId => {
        const tab = tabs.get(tabId);
        if (tab && tab.view && !tab.view.webContents.isDestroyed()) {
            return {
                id: tabId,
                url: tab.view.webContents.getURL(),
                isActive: tabId === activeTabId
            };
        }
        return null;
    }).filter(t => t && t.url && !t.url.startsWith('my-browser://'));

    store.set('session', { openTabs });
};

const getSettings = () => {
    const settings = store ? store.get('settings', defaultSettings) : defaultSettings;
    if (!settings.downloads || !settings.downloads.path) {
        settings.downloads = {
            ...settings.downloads,
            path: app.getPath('downloads')
        };
    }
    return settings;
};
const getBookmarks = () => store ? store.get('bookmarks', []) : [];
const saveBookmarks = (bookmarks) => store?.set('bookmarks', bookmarks);
const getHistory = () => store ? store.get('history', []) : [];

const getDownloadHistory = () => store ? store.get('downloadHistory', []) : [];
const addToDownloadHistory = (itemInfo) => {
    if (!store) return;
    const history = getDownloadHistory();
    const newHistory = [itemInfo, ...history].slice(0, 1000);
    store.set('downloadHistory', newHistory);

    for (const tab of tabs.values()) {
        const webContents = tab.view.webContents;
        if (!webContents.isDestroyed() && webContents.getURL().startsWith('my-browser://downloads')) {
            webContents.send('download-history-updated', newHistory);
        }
    }
};
const clearDownloadHistory = () => {
    store.set('downloadHistory', []);
    const updatedHistory = [];
    for (const tab of tabs.values()) {
        const webContents = tab.view.webContents;
        if (!webContents.isDestroyed() && webContents.getURL().startsWith('my-browser://downloads')) {
            webContents.send('download-history-updated', updatedHistory);
        }
    }
    return updatedHistory;
};


const toggleBookmark = (url, title) => {
    if (!store) return [];
    const bookmarks = getBookmarks();
    const index = bookmarks.findIndex(bm => bm.url === url);
    if (index >= 0) {
        bookmarks.splice(index, 1);
    } else {
        bookmarks.push({ url, title });
    }
    saveBookmarks(bookmarks);
    return getBookmarks();
};

const isBookmarked = (url) => getBookmarks().some(bm => bm.url === url);

const addToHistory = (url, title) => {
    if (!store || !url || url.startsWith('about:blank') || url.startsWith('my-browser://')) return;
    const history = getHistory();
    const newEntry = { url, title, timestamp: Date.now() };
    const filteredHistory = history.filter(item => item.url !== url);
    const updatedHistory = [newEntry, ...filteredHistory].slice(0, 1000);
    store.set('history', updatedHistory);
    if (win && !win.isDestroyed()) {
        win.webContents.send('history-updated', updatedHistory);
    }
};

const clearHistory = () => {
    store.set('history', []);
    const updatedHistory = [];
    for (const tab of tabs.values()) {
        const webContents = tab.view.webContents;
        if (!webContents.isDestroyed() && webContents.getURL().startsWith('my-browser://history')) {
            webContents.reload();
        }
    }
    if (win && !win.isDestroyed()) {
        win.webContents.send('history-cleared');
        win.webContents.send('history-updated', updatedHistory);
    }
};

// --- 다운로드 관리 ---
const setupDownloadHandling = (webContents) => {
  webContents.session.on('will-download', (event, item) => {
    const downloadId = uuidv4();
    const filename = item.getFilename();
    const totalBytes = item.getTotalBytes();
    const downloadPath = getSettings().downloads.path;

    let savePath = path.join(downloadPath, filename);
    let count = 1;
    while (fs.existsSync(savePath)) {
        const extension = path.extname(filename);
        const name = path.basename(filename, extension);
        savePath = path.join(downloadPath, `${name} (${count})${extension}`);
        count++;
    }
    item.setSavePath(savePath);

    if (win && !win.isDestroyed()) win.webContents.send('download-started', { downloadId, filename: path.basename(savePath), totalBytes });

    downloads.set(downloadId, item);

    item.on('updated', (evt, state) => {
      if (win && !win.isDestroyed()) {
        win.webContents.send('download-progress', { downloadId, receivedBytes: item.getReceivedBytes(), totalBytes: item.getTotalBytes(), state });
      }
    });

    item.on('done', (evt, state) => {
      const finalPath = item.getSavePath();
      if (state === 'completed') {
          addToDownloadHistory({
              filename: path.basename(finalPath),
              path: finalPath,
              url: item.getURL(),
              totalBytes: item.getTotalBytes(),
              timestamp: Date.now(),
              state: 'completed'
          });
      }
      if (win && !win.isDestroyed()) {
        win.webContents.send('download-complete', { downloadId, state, path: finalPath });
      }
      downloads.delete(downloadId);
    });
  });
};

// --- 탭 관리 함수 ---
const createTab = (url, options = { setActive: true }) => {
  if (url === 'my-browser://settings' && settingsTabId && tabs.has(settingsTabId)) {
    setActiveTab(settingsTabId);
    return settingsTabId;
  }
  if (url === 'my-browser://history' && historyTabId && tabs.has(historyTabId)) {
    setActiveTab(historyTabId);
    return historyTabId;
  }
  if (url === 'my-browser://downloads' && downloadsTabId && tabs.has(downloadsTabId)) {
      setActiveTab(downloadsTabId);
      return downloadsTabId;
  }

  const defaultUrl = 'https://www.google.com';
  const finalUrl = url || defaultUrl;

  const view = new BrowserView({
    webPreferences: {
      preload: path.join(__dirname, finalUrl.startsWith('my-browser://') ? 'preload.js' : 'view-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    }
  });

  const tabId = view.webContents.id;
  tabs.set(tabId, { view, title: '새 탭', favicon: null, isAudioMuted: false, isAudible: false });

  const activeIndex = tabOrder.indexOf(activeTabId);
  tabOrder.splice(activeIndex + 1, 0, tabId);

  setupDownloadHandling(view.webContents);
  const { webContents } = view;

  webContents.on('before-input-event', (event, input) => {
    if ((input.control || input.meta) && input.key.toLowerCase() === 'f') {
      event.preventDefault();
      if (win && !win.isDestroyed()) {
        win.webContents.send('open-find');
      }
    }
    if (input.key === 'Escape') {
      if (win && !win.isDestroyed()) {
        win.webContents.send('close-find');
      }
    }
  });

  webContents.on('did-finish-load', () => {
    const currentURL = webContents.getURL();
    const currentTitle = webContents.getTitle();
    addToHistory(currentURL, currentTitle);
    if (tabId === activeTabId && win && !win.isDestroyed()) {
        win.webContents.send('update-bookmark-status', isBookmarked(currentURL));
    }
  });

  webContents.on('did-start-loading', () => {
      if (win && !win.isDestroyed()) win.webContents.send('update-loading-state', tabId, true);
  });

  webContents.on('did-stop-loading', () => {
      if (win && !win.isDestroyed()) win.webContents.send('update-loading-state', tabId, false);
      saveSession();
  });

  webContents.on('page-title-updated', (evt, title) => {
    const tab = tabs.get(tabId);
    if(tab) tab.title = title;
    if (win && !win.isDestroyed()) win.webContents.send('update-tab-title', tabId, title);
  });

  webContents.on('page-favicon-updated', (evt, favicons) => {
    const tab = tabs.get(tabId);
    if(tab) tab.favicon = favicons[0];
    if (win && !win.isDestroyed()) win.webContents.send('update-tab-favicon', tabId, favicons[0]);
  });

  webContents.on('did-start-navigation', (evt, navUrl, isInPlace, isMainFrame) => {
    if (isMainFrame && tabId === activeTabId && win && !win.isDestroyed()) {
      win.webContents.send('update-url', navUrl);
      win.webContents.send('update-bookmark-status', isBookmarked(navUrl));
    }
  });

  webContents.on('media-started-playing', () => {
      const tab = tabs.get(tabId);
      if (tab) tab.isAudible = true;
      if (win && !win.isDestroyed()) win.webContents.send('update-tab-audio', tabId, tab.isAudioMuted, tab.isAudible);
  });
  webContents.on('media-paused', () => {
      const tab = tabs.get(tabId);
      if (tab) tab.isAudible = false;
      if (win && !win.isDestroyed()) win.webContents.send('update-tab-audio', tabId, tab.isAudioMuted, tab.isAudible);
  });

  webContents.on('found-in-page', (event, result) => {
      if (win && !win.isDestroyed()) win.webContents.send('find-result', result);
  });

  webContents.on('enter-html-full-screen', () => {
    if (win && !win.isDestroyed() && webContents.id === getActiveTab()?.view.webContents.id) {
        win.setFullScreen(true);
        win.webContents.send('toggle-fullscreen-ui', true);
        const { width, height } = win.getBounds();
        getActiveTab()?.view.setBounds({ x: 0, y: 0, width, height });
    }
  });

  webContents.on('leave-html-full-screen', () => {
      if (win && !win.isDestroyed()) {
          win.setFullScreen(false);
          win.webContents.send('toggle-fullscreen-ui', false);
          const { width, height } = win.getContentBounds();
          const toolbarHeight = 120;
          getActiveTab()?.view.setBounds({ x: sidebarWidth, y: toolbarHeight, width: width - sidebarWidth, height: height - toolbarHeight });
      }
  });

  if (finalUrl === 'my-browser://settings') settingsTabId = tabId;
  if (finalUrl === 'my-browser://history') historyTabId = tabId;
  if (finalUrl === 'my-browser://downloads') downloadsTabId = tabId;

  if (win && !win.isDestroyed()) {
      const tabData = tabs.get(tabId);
      win.webContents.send('add-tab', tabId, finalUrl, tabData.title, tabData.favicon, tabData.isAudioMuted, tabData.isAudible, options.setActive);
  }

  webContents.loadURL(finalUrl);

  if (options.setActive) {
    setActiveTab(tabId);
  }
  return tabId;
};

const setActiveTab = (tabId) => {
  if (!tabs.has(tabId) || !win) return;

  if (win && !win.isDestroyed() && suggestionsView && win.getBrowserViews().includes(suggestionsView)) {
    win.removeBrowserView(suggestionsView);
  }

  const oldActiveView = getActiveTab()?.view;
  if(oldActiveView) win.removeBrowserView(oldActiveView);

  activeTabId = tabId;
  const newActiveTab = getActiveTab();
  win.addBrowserView(newActiveTab.view);

  if (!win.isFullScreen()) {
    const { width, height } = win.getContentBounds();
    const toolbarHeight = 120;
    newActiveTab.view.setBounds({ x: sidebarWidth, y: toolbarHeight, width: width - sidebarWidth, height: height - toolbarHeight });
    newActiveTab.view.setAutoResize({ width: true, height: true });
  }

  const url = newActiveTab.view.webContents.getURL();
  if (win && !win.isDestroyed()) {
    win.webContents.send('set-active-tab', tabId);
    win.webContents.send('update-url', url);
    win.webContents.send('update-bookmark-status', isBookmarked(url));
  }
  saveSession();
};

const closeTab = (tabId) => {
    const tabToClose = tabs.get(tabId);
    if (!tabToClose) return;

    const closedTabIndex = tabOrder.indexOf(tabId);
    tabOrder = tabOrder.filter(id => id !== tabId);

    if (activeTabId === tabId) {
        if (tabOrder.length > 0) {
            const newActiveIndex = Math.max(0, closedTabIndex - 1);
            setActiveTab(tabOrder[newActiveIndex]);
        } else {
            activeTabId = null;
        }
    }

    const browserViews = win.getBrowserViews();
    if (browserViews.includes(tabToClose.view)) {
        win.removeBrowserView(tabToClose.view);
    }

    if (tabToClose.view && !tabToClose.view.webContents.isDestroyed()) {
        tabToClose.view.webContents.destroy();
    }
    tabs.delete(tabId);

    if (tabId === settingsTabId) settingsTabId = null;
    if (tabId === historyTabId) historyTabId = null;
    if (tabId === downloadsTabId) downloadsTabId = null;

    saveSession();
    if (tabs.size === 0) win.close();
};

const restoreSession = () => {
    const session = store.get('session');
    if (getSettings().startup.onStartup === 'restore-session' && session?.openTabs?.length > 0) {
        let activeRestoredId = null;
        session.openTabs.forEach((tabInfo, index) => {
            const newTabId = createTab(tabInfo.url, { setActive: false });
            if (tabInfo.isActive) {
                activeRestoredId = newTabId;
            }
        });

        tabOrder = session.openTabs.map(t => tabs.get(t.id)?.view.webContents.id).filter(Boolean);

        if (activeRestoredId) {
             setActiveTab(activeRestoredId);
        } else if(tabOrder.length > 0) {
             setActiveTab(tabOrder[0]);
        }
    } else {
        createTab('https://www.google.com', { setActive: true });
    }
    win.webContents.send('update-bookmarks-bar', getBookmarks());
};

// --- 창 생성 및 생명주기 관리 ---
const createWindow = async () => {
    Store = (await import('electron-store')).default;

    const initialSettings = defaultSettings;
    initialSettings.downloads.path = app.getPath('downloads');
    store = new Store({ defaults: { settings: initialSettings, downloadHistory: [], history: [], bookmarks: [] } });

    protocol.registerFileProtocol('my-browser', (request, callback) => {
        try {
            const urlPath = request.url.substring('my-browser://'.length);
            const [pageName, ...assetParts] = urlPath.split('/');
            const assetPath = assetParts.join('/');

            let finalPath;
            if (!assetPath) {
                finalPath = path.join(__dirname, 'pages', pageName, `${pageName}.html`);
            } else {
                finalPath = path.join(__dirname, 'pages', pageName, assetPath);
            }
            callback({ path: finalPath });
        } catch (error) {
            console.error(`Failed to handle 'my-browser' protocol: ${error}`);
            callback({ error: -6 }); // net::ERR_FILE_NOT_FOUND
        }
    });

    win = new BrowserWindow({
        width: 1280, height: 800, minWidth: 800, minHeight: 600,
        frame: false,
        titleBarStyle: 'hidden',
        backgroundColor: '#e8eaed',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        }
    });

    suggestionsView = new BrowserView({
        webPreferences: {
            preload: path.join(__dirname, 'suggestions-preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
        },
        transparent: true,
    });
    suggestionsView.webContents.loadFile(path.join(__dirname, 'suggestions.html'));

    Menu.setApplicationMenu(null);
    win.loadFile('index.html');

    const hideSuggestionsOnEvent = () => {
        if (win && !win.isDestroyed() && suggestionsView && win.getBrowserViews().includes(suggestionsView)) {
            win.removeBrowserView(suggestionsView);
        }
    };
    win.on('resize', hideSuggestionsOnEvent);
    win.on('move', hideSuggestionsOnEvent);
    win.on('blur', hideSuggestionsOnEvent);

    win.on('maximize', () => win.webContents.send('window-state-changed', true));
    win.on('unmaximize', () => win.webContents.send('window-state-changed', false));

    ipcMain.once('renderer-ready', () => {
        win.webContents.send('set-platform', process.platform);
        restoreSession();
        win.webContents.send('history-updated', getHistory());
    });

    app.on('before-quit', () => {
        saveSession();
        if (getSettings().privacy.clearHistoryOnClose) {
            clearHistory();
        }
    });
};

// --- IPC 리스너 ---

ipcMain.on('minimize-window', () => win.minimize());
ipcMain.on('maximize-window', () => {
    if (win.isMaximized()) {
        win.unmaximize();
    } else {
        win.maximize();
    }
});
ipcMain.on('close-window', () => win.close());

ipcMain.handle('is-window-maximized', () => win ? win.isMaximized() : false);
ipcMain.on('unmaximize-window', () => win?.unmaximize());
ipcMain.handle('get-window-bounds', () => win?.getBounds());
ipcMain.on('set-window-bounds', (e, bounds) => win?.setBounds(bounds));

ipcMain.handle('get-settings', () => getSettings());
ipcMain.on('set-setting', (event, { key, value }) => store.set(`settings.${key}`, value));
ipcMain.handle('get-history', () => getHistory());
ipcMain.handle('clear-history', () => clearHistory());
ipcMain.handle('get-download-history', () => getDownloadHistory());
ipcMain.handle('clear-download-history', () => clearDownloadHistory());

ipcMain.handle('select-download-path', async () => {
    if (!win) return null;
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
        title: '다운로드 폴더 선택',
        properties: ['openDirectory']
    });
    if (!canceled && filePaths.length > 0) {
        const newPath = filePaths[0];
        store.set('settings.downloads.path', newPath);
        for(const tab of tabs.values()) {
            const wc = tab.view.webContents;
            if(!wc.isDestroyed() && wc.getURL().startsWith('my-browser://settings')) {
                wc.send('download-path-changed', newPath);
            }
        }
        return newPath;
    }
    return store.get('settings.downloads.path');
});


ipcMain.on('download-action', (event, { action, downloadId }) => {
    const item = downloads.get(downloadId);
    if (!item) return;
    if (action === 'pause') item.isPaused() ? item.resume() : item.pause();
    else if (action === 'resume') item.resume();
    else if (action === 'cancel') item.cancel();
});
ipcMain.on('open-file', (event, path) => { if(path) shell.openPath(path).catch(console.error); });
ipcMain.on('show-file-in-folder', (event, path) => { if(path) shell.showItemInFolder(path); });

ipcMain.on('show-view-context-menu', (event, params) => {
  const webContents = getActiveTab()?.view.webContents;
  if (!webContents) return;
  const menuTemplate = [
    ...(params.isLink ? [{ label: '새 탭에서 링크 열기', click: () => createTab(params.linkURL, { setActive: false }) }, { label: '링크 주소 복사', click: () => clipboard.writeText(params.linkURL) }, { type: 'separator' }] : []),
    ...(params.hasSelection ? [{ label: '복사', role: 'copy' }, { label: `'${params.selectionText.slice(0, 10)}...' 검색`, click: () => createTab(`${getSettings().search.defaultEngine}${encodeURIComponent(params.selectionText)}`) }, { type: 'separator' }] : []),
    { label: '뒤로', enabled: webContents.canGoBack(), click: () => webContents.goBack() },
    { label: '앞으로', enabled: webContents.canGoForward(), click: () => webContents.goForward() },
    { label: '새로고침', role: 'reload' }, { type: 'separator' },
    { label: '인쇄', click: () => webContents.print() }, { type: 'separator' },
    { label: '페이지 내 검색', accelerator: 'CmdOrCtrl+F', click: () => { if (win && !win.isDestroyed()) win.webContents.send('open-find'); } },
    { label: '개발자 도구', accelerator: 'CmdOrCtrl+Shift+I', click: () => getActiveTab()?.view.webContents.toggleDevTools() }
  ];
  Menu.buildFromTemplate(menuTemplate).popup({ window: win });
});

ipcMain.on('toggle-bookmark', (event, url, title) => {
    const updatedBookmarks = toggleBookmark(url, title);
    if (win && !win.isDestroyed()) {
        win.webContents.send('update-bookmarks-bar', updatedBookmarks);
        win.webContents.send('update-bookmark-status', isBookmarked(url));
    }
});

ipcMain.on('create-new-tab', (e, url) => createTab(url, { setActive: true }));
ipcMain.on('switch-tab', (evt, tabId) => setActiveTab(tabId));
ipcMain.on('close-tab', (evt, tabId) => closeTab(tabId));

ipcMain.on('load-url', (evt, url) => {
    const activeTab = getActiveTab();
    if(activeTab) {
        let finalUrl = url;
        const urlRegex = /^(https?:\/\/)?([\da-z\.-]+)\.([a-z\.]{2,6})([\/\w \.-]*)*\/?$/i;
        const localhostRegex = /^(https?:\/\/)?localhost(:\d+)?(\/.*)?$/i;

        if (!url.startsWith('my-browser://') && !urlRegex.test(url) && !localhostRegex.test(url) && url !== 'about:blank') {
            finalUrl = `${getSettings().search.defaultEngine}${encodeURIComponent(url)}`;
        } else if (!/^(https?|my-browser|about):/.test(url)) {
            finalUrl = 'https://' + url;
        }
        activeTab.view.webContents.loadURL(finalUrl);
    }
});

ipcMain.on('nav-back', () => getActiveTab()?.view.webContents.goBack());
ipcMain.on('nav-forward', () => getActiveTab()?.view.webContents.goForward());
ipcMain.on('nav-refresh', () => getActiveTab()?.view.webContents.reload());

ipcMain.on('find-in-page', (evt, { text, options }) => {
    getActiveTab()?.view.webContents.findInPage(text, options);
});
ipcMain.on('stop-find-in-page', () => {
    getActiveTab()?.view.webContents.stopFindInPage('clearSelection');
});
ipcMain.on('reorder-tabs', (evt, newOrder) => {
    tabOrder = newOrder;
    saveSession();
});
ipcMain.on('toggle-tab-audio', (evt, tabId) => {
    const tab = tabs.get(tabId);
    if (tab && tab.view) {
        const muted = !tab.view.webContents.isAudioMuted();
        tab.view.webContents.setAudioMuted(muted);
        tab.isAudioMuted = muted;
        if(win && !win.isDestroyed()) win.webContents.send('update-tab-audio', tabId, tab.isAudioMuted, tab.isAudible);
    }
});

// --- 자동 완성 제안 관련 IPC 핸들러 ---
ipcMain.on('show-suggestions', (event, { bounds, data, query }) => {
    if (!win || win.isDestroyed() || !suggestionsView) return;

    if (!win.getBrowserViews().includes(suggestionsView)) {
        win.addBrowserView(suggestionsView);
    }

    const finalBounds = {
        x: Math.round(bounds.x) + sidebarWidth,
        y: Math.round(bounds.y),
        width: Math.round(bounds.width),
        height: Math.round(bounds.height),
    };

    suggestionsView.setBounds(finalBounds);

    if (!suggestionsView.webContents.isDestroyed()) {
        suggestionsView.webContents.send('update-suggestions', { data, query });
    }
});

ipcMain.on('hide-suggestions', () => {
    if (win && !win.isDestroyed() && suggestionsView && win.getBrowserViews().includes(suggestionsView)) {
        win.removeBrowserView(suggestionsView);
    }
});

ipcMain.on('navigate-suggestions', (event, eventData) => {
    if (suggestionsView && !suggestionsView.webContents.isDestroyed() && win.getBrowserViews().includes(suggestionsView)) {
        suggestionsView.webContents.send('navigate-suggestions', eventData);
    }
});

ipcMain.on('update-url-input-from-suggestion', (event, url) => {
    if (win && !win.isDestroyed()) {
        win.webContents.send('update-url-input', url);
    }
});

ipcMain.on('suggestion-selected', (event, url) => {
    if (win && !win.isDestroyed() && suggestionsView && win.getBrowserViews().includes(suggestionsView)) {
        win.removeBrowserView(suggestionsView);
    }
    if (url) {
        const activeTab = getActiveTab();
        if(activeTab) {
            activeTab.view.webContents.loadURL(url);
        }
    }
});


// --- 앱 생명주기 ---
app.whenReady().then(createWindow);
app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
});
app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
});