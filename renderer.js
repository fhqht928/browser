// --- UI 요소 ---
const topUiContainer = document.getElementById('top-ui-container');
const titleBar = document.getElementById('title-bar');
const tabsList = document.getElementById('tabs-list');
const addTabButton = document.getElementById('add-tab-button');
const backButton = document.getElementById('back-button');
const forwardButton = document.getElementById('forward-button');
const refreshButton = document.getElementById('refresh-button');
const urlContainer = document.getElementById('url-container');
const urlInput = document.getElementById('url-input');
const bookmarkButton = document.getElementById('bookmark-button');
const bookmarksBar = document.getElementById('bookmarks-bar');
const downloadsBar = document.getElementById('downloads-bar');

// 커스텀 창 제어 버튼
const minimizeButton = document.getElementById('minimize-button');
const maximizeButton = document.getElementById('maximize-button');
const closeButton = document.getElementById('close-button');

// 사이드바 버튼
const historyButton = document.getElementById('history-button');
const downloadsButton = document.getElementById('downloads-button'); // [추가]
const settingsButton = document.getElementById('settings-button');


// --- 상태 관리 ---
let activeTabId = null;
let currentUrl = '';
let currentTitle = '';
let draggedTab = null;
let localHistory = []; // 방문 기록 로컬 캐시
let originalUrlBeforeSuggestion = ''; // 제안 탐색 전 원래 URL 저장


// --- SVG 아이콘 정의 ---
const starIconSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
const starSolidIconSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
const audioIconSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><path fill="currentColor" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>`;
const audioMutedIconSVG = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24"><path fill="currentColor" d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z"/></svg>`;


// --- 유틸리티 함수 ---
const formatBytes = (bytes, decimals = 2) => {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

// [수정] 사이드바 활성화 상태 업데이트 함수
const updateSidebarActiveState = (activeTabId) => {
    const tab = document.querySelector(`.tab[data-tab-id='${activeTabId}']`);
    const url = tab ? tab.dataset.url : '';
    document.querySelectorAll('.sidebar-button').forEach(btn => btn.classList.remove('active'));
    if (url === 'my-browser://history') {
        historyButton.classList.add('active');
    } else if (url === 'my-browser://downloads') {
        downloadsButton.classList.add('active');
    } else if (url === 'my-browser://settings') {
        settingsButton.classList.add('active');
    }
};

const setActiveTabUI = (tabId) => {
    activeTabId = tabId;
    document.querySelectorAll('.tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tabId == tabId);
    });
    updateSidebarActiveState(tabId);
};

// --- 자동 완성 UI 관리 ---
const showAutocompleteSuggestions = (suggestions, query) => {
    if (suggestions.length === 0) {
        hideAutocompleteSuggestions();
        return;
    }
    const urlInputRect = urlContainer.getBoundingClientRect();
    const suggestionsHeight = Math.min(suggestions.length * 48, 300);

    const bounds = {
        x: urlInputRect.left,
        y: urlInputRect.bottom,
        width: urlInputRect.width,
        height: suggestionsHeight,
    };
    
    window.api.showSuggestions(bounds, suggestions.slice(0, 6), query);
};

const hideAutocompleteSuggestions = () => {
    window.api.hideSuggestions();
};


// --- 다운로드 UI 관리 ---
const createDownloadItem = ({ downloadId, filename, totalBytes }) => {
    if (downloadsBar.classList.contains('hidden')) {
        downloadsBar.classList.remove('hidden');
    }
    const template = document.getElementById('download-item-template');
    const itemEl = template.content.cloneNode(true).firstElementChild;
    itemEl.dataset.id = downloadId;
    itemEl.querySelector('.download-filename').textContent = filename;
    itemEl.querySelector('.download-status').textContent = `0% - 0 B / ${formatBytes(totalBytes)}`;
    const actionsContainer = itemEl.querySelector('.download-actions');
    const pauseResumeButton = document.createElement('button');
    pauseResumeButton.textContent = '일시정지';
    pauseResumeButton.onclick = () => window.api.downloadAction('pause', downloadId);
    const cancelButton = document.createElement('button');
    cancelButton.textContent = '취소';
    cancelButton.onclick = () => window.api.downloadAction('cancel', downloadId);
    actionsContainer.append(pauseResumeButton, cancelButton);
    downloadsBar.prepend(itemEl);
};

const updateDownloadProgress = ({ downloadId, receivedBytes, totalBytes, state }) => {
    const itemEl = downloadsBar.querySelector(`.download-item[data-id='${downloadId}']`);
    if (!itemEl) return;
    const percent = totalBytes > 0 ? Math.floor((receivedBytes / totalBytes) * 100) : 0;
    itemEl.querySelector('.download-progress').style.width = `${percent}%`;
    itemEl.querySelector('.download-status').textContent = `${percent}% - ${formatBytes(receivedBytes)} / ${formatBytes(totalBytes)}`;
    const pauseResumeButton = itemEl.querySelector('.download-actions button:first-child');
    if (!pauseResumeButton) return;
    if (state === 'progressing') {
        pauseResumeButton.textContent = '일시정지';
        pauseResumeButton.onclick = () => window.api.downloadAction('pause', downloadId);
    } else if (state === 'paused') {
        pauseResumeButton.textContent = '계속';
        pauseResumeButton.onclick = () => window.api.downloadAction('resume', downloadId);
    }
};

const completeDownloadItem = ({ downloadId, state, path }) => {
    const itemEl = downloadsBar.querySelector(`.download-item[data-id='${downloadId}']`);
    if (!itemEl) return;
    const statusEl = itemEl.querySelector('.download-status');
    const actionsContainer = itemEl.querySelector('.download-actions');
    actionsContainer.innerHTML = '';
    if (state === 'completed') {
        statusEl.textContent = '완료';
        itemEl.classList.add('completed');
        const openButton = document.createElement('button');
        openButton.textContent = '파일 열기';
        openButton.onclick = () => window.api.openFile(path);
        const showButton = document.createElement('button');
        showButton.textContent = '폴더 열기';
        showButton.onclick = () => window.api.showFileInFolder(path);
        actionsContainer.append(openButton, showButton);
    } else if (state === 'cancelled') {
        statusEl.textContent = '취소됨';
        itemEl.classList.add('cancelled');
    } else {
        statusEl.textContent = `실패: ${state}`;
        itemEl.classList.add('failed');
    }
    const closeButton = document.createElement('button');
    closeButton.textContent = 'X';
    closeButton.className = 'close-download-item';
    closeButton.onclick = () => {
        itemEl.style.opacity = '0';
        setTimeout(() => itemEl.remove(), 300);
    };
    actionsContainer.append(closeButton);
};

// --- 이벤트 리스너 ---
addTabButton.addEventListener('click', () => window.api.createNewTab());
backButton.addEventListener('click', () => window.api.goBack());
forwardButton.addEventListener('click', () => window.api.goForward());
refreshButton.addEventListener('click', () => window.api.refresh());

urlInput.addEventListener('input', () => {
    const query = urlInput.value.trim();
    if (query.length === 0) {
        hideAutocompleteSuggestions();
        return;
    }
    const suggestions = localHistory.filter(item => {
        return (item.title && item.title.toLowerCase().includes(query)) || item.url.toLowerCase().includes(query);
    });
    showAutocompleteSuggestions(suggestions, query);
});

urlInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        window.api.navigateSuggestions(e.key);
    } else if (e.key === 'Enter') {
        window.api.loadURL(urlInput.value.trim());
        urlInput.blur();
        hideAutocompleteSuggestions();
    } else if (e.key === 'Escape') {
        hideAutocompleteSuggestions();
        urlInput.value = originalUrlBeforeSuggestion || currentUrl;
    }
});

urlInput.addEventListener('focus', () => {
    originalUrlBeforeSuggestion = urlInput.value;
    const query = urlInput.value.trim();
    if (query.length > 0) {
        const suggestions = localHistory.filter(item => {
            return (item.title && item.title.toLowerCase().includes(query)) || item.url.toLowerCase().includes(query);
        });
        showAutocompleteSuggestions(suggestions, query);
    }
});

urlInput.addEventListener('blur', () => {
    setTimeout(() => hideAutocompleteSuggestions(), 150);
});

bookmarkButton.addEventListener('click', () => {
    if (currentUrl) window.api.toggleBookmark(currentUrl, currentTitle);
});

minimizeButton.addEventListener('click', () => window.api.minimizeWindow());
maximizeButton.addEventListener('click', () => window.api.maximizeWindow());
closeButton.addEventListener('click', () => window.api.closeWindow());

// [수정] 사이드바 버튼 이벤트 리스너
historyButton.addEventListener('click', () => window.api.createNewTab('my-browser://history'));
downloadsButton.addEventListener('click', () => window.api.createNewTab('my-browser://downloads'));
settingsButton.addEventListener('click', () => window.api.createNewTab('my-browser://settings'));


// --- 창 드래그 및 더블클릭 최대화 (수정됨) ---
let isDragging = false;
let wasMaximizedOnDragStart = false;
let dragOffset = { x: 0, y: 0 };

titleBar.addEventListener('mousedown', async (e) => {
    if (e.target.closest('.tab, button, input')) {
        return;
    }
    
    wasMaximizedOnDragStart = await window.api.isWindowMaximized();
    isDragging = true;
    
    if (!wasMaximizedOnDragStart) {
        const bounds = await window.api.getWindowBounds();
        dragOffset = {
            x: e.screenX - bounds.x,
            y: e.screenY - bounds.y
        };
    }
});

window.addEventListener('mousemove', async (e) => {
    if (!isDragging) return;

    if (wasMaximizedOnDragStart) {
        await window.api.unmaximizeWindow();

        const bounds = await window.api.getWindowBounds();
        dragOffset = {
            x: e.screenX - bounds.x,
            y: e.screenY - bounds.y,
        };
        
        wasMaximizedOnDragStart = false;
    }

    window.api.setWindowBounds({
        x: e.screenX - dragOffset.x,
        y: e.screenY - dragOffset.y,
    });
});

window.addEventListener('mouseup', () => {
    isDragging = false;
});

titleBar.addEventListener('dblclick', (e) => {
    if (e.target.closest('.tab, button, input')) {
        return;
    }
    window.api.maximizeWindow();
});


// --- 탭 UI 관리 ---
const createTabElement = (tabId, url, title, favicon, isAudioMuted, isAudible, setActive) => {
    const template = document.getElementById('tab-template');
    const newTab = template.content.cloneNode(true).firstElementChild;
    newTab.dataset.tabId = tabId;
    newTab.dataset.url = url;
    newTab.querySelector('.tab-title').textContent = title || '새 탭';
    const faviconEl = newTab.querySelector('.tab-favicon');
    if (favicon) {
        faviconEl.src = favicon;
        faviconEl.style.display = 'block';
    } else {
        faviconEl.style.display = 'none';
    }
    const audioIcon = newTab.querySelector('.tab-audio-icon');
    updateTabAudioIcon(newTab, isAudioMuted, isAudible);
    audioIcon.addEventListener('click', (e) => {
        e.stopPropagation();
        window.api.toggleTabAudio(tabId);
    });
    newTab.addEventListener('click', () => window.api.switchTab(tabId));
    const closeButton = newTab.querySelector('.tab-close-button');
    closeButton.addEventListener('click', (e) => {
        e.stopPropagation();
        newTab.style.cssText = 'opacity: 0; width: 0; margin: 0; padding: 0;';
        setTimeout(() => {
            if (tabsList.contains(newTab)) {
                tabsList.removeChild(newTab);
                window.api.closeTab(tabId);
            }
        }, 200);
    });
    newTab.addEventListener('dragstart', () => {
        draggedTab = newTab;
        setTimeout(() => newTab.classList.add('dragging'), 0);
    });
    newTab.addEventListener('dragend', () => {
        if (!draggedTab) return;
        draggedTab.classList.remove('dragging');
        draggedTab = null;
        const tabOrder = Array.from(tabsList.children).map(t => t.dataset.tabId);
        window.api.reorderTabs(tabOrder);
    });
    tabsList.appendChild(newTab);
    if (setActive) setActiveTabUI(tabId);
};

tabsList.addEventListener('dragover', (e) => {
    e.preventDefault();
    const afterElement = getDragAfterElement(tabsList, e.clientX);
    if (draggedTab) {
        if (afterElement == null) tabsList.appendChild(draggedTab);
        else tabsList.insertBefore(draggedTab, afterElement);
    }
});

function getDragAfterElement(container, x) {
    const draggableElements = [...container.querySelectorAll('.tab:not(.dragging)')];
    return draggableElements.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = x - box.left - box.width / 2;
        if (offset < 0 && offset > closest.offset) return { offset: offset, element: child };
        else return closest;
    }, { offset: Number.NEGATIVE_INFINITY }).element;
}

const updateTabAudioIcon = (tabEl, isAudioMuted, isAudible) => {
    if (!tabEl) return;
    const audioIcon = tabEl.querySelector('.tab-audio-icon');
    if (isAudible) {
        audioIcon.classList.remove('hidden');
        audioIcon.innerHTML = isAudioMuted ? audioMutedIconSVG : audioIconSVG;
    } else {
        audioIcon.classList.add('hidden');
    }
};

// --- 북마크 UI 관리 ---
const renderBookmarks = (bookmarks) => {
    bookmarksBar.innerHTML = '';
    const template = document.getElementById('bookmark-item-template');
    bookmarks.forEach(bm => {
        const item = template.content.cloneNode(true).firstElementChild;
        item.querySelector('.bookmark-title').textContent = bm.title;
        item.title = `${bm.title}\n${bm.url}`;
        item.addEventListener('click', () => window.api.loadURL(bm.url));
        bookmarksBar.appendChild(item);
    });
};

// --- 메인 프로세스로부터 오는 IPC 메시지 처리 ---
window.api.onAddTab((tabId, url, title, favicon, isAudioMuted, isAudible, setActive) => {
    createTabElement(tabId, url, title, favicon, isAudioMuted, isAudible, setActive);
});
window.api.onSetActiveTab((tabId) => {
    setActiveTabUI(tabId);
    hideAutocompleteSuggestions();
});
window.api.onUpdateTabTitle((tabId, title) => {
    const tab = document.querySelector(`.tab[data-tab-id='${tabId}']`);
    if (tab) tab.querySelector('.tab-title').textContent = title;
    if (activeTabId === tabId) currentTitle = title;
});
window.api.onUpdateTabFavicon((tabId, favicon) => {
    const tab = document.querySelector(`.tab[data-tab-id='${tabId}']`);
    if (tab) {
        const tabFavicon = tab.querySelector('.tab-favicon');
        if (favicon) {
            tabFavicon.src = favicon;
            tabFavicon.style.display = 'block';
        } else {
            tabFavicon.style.display = 'none';
        }
    }
});
window.api.onUpdateTabAudio((tabId, isAudioMuted, isAudible) => {
    const tab = document.querySelector(`.tab[data-tab-id='${tabId}']`);
    updateTabAudioIcon(tab, isAudioMuted, isAudible);
});

window.api.onUpdateURL((url) => {
    if (document.activeElement !== urlInput) {
        urlInput.value = url;
    }
    currentUrl = url;
    const tab = document.querySelector(`.tab[data-tab-id='${activeTabId}']`);
    if (tab) tab.dataset.url = url;
    updateSidebarActiveState(activeTabId);
    hideAutocompleteSuggestions();
});

window.api.onUpdateUrlInput((url) => {
    urlInput.value = url;
});

window.api.onUpdateLoadingState((tabId, isLoading) => {
    if (tabId === activeTabId) refreshButton.classList.toggle('loading', isLoading);
});
window.api.onUpdateBookmarksBar((bookmarks) => renderBookmarks(bookmarks));
window.api.onUpdateBookmarkStatus((isBookmarked) => {
    bookmarkButton.innerHTML = isBookmarked ? starSolidIconSVG : starIconSVG;
    bookmarkButton.classList.toggle('bookmarked', isBookmarked);
});

window.api.onDownloadStarted((data) => createDownloadItem(data));
window.api.onDownloadProgress((data) => updateDownloadProgress(data));
window.api.onDownloadComplete((data) => completeDownloadItem(data));
window.api.onHistoryUpdated((history) => { localHistory = history; });
window.api.onHistoryCleared(() => { localHistory = []; });
window.api.onSetPlatform((platform) => { document.body.classList.add(`platform-${platform}`); });
window.api.onWindowStateChanged((isMaximized) => { document.body.classList.toggle('maximized', isMaximized); });
window.api.onToggleFullscreenUI((isFullscreen) => { topUiContainer.classList.toggle('hidden', isFullscreen); });

// --- 초기화 ---
window.api.rendererReady();