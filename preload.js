const { contextBridge, ipcRenderer } = require('electron');

// contextBridge를 사용하여 렌더러 프로세스의 window 객체에 'api'라는 이름으로 안전하게 함수들을 노출시킵니다.
contextBridge.exposeInMainWorld('api', {
  // --- UI(렌더러) -> Main으로 메시지 보내기 ---
  
  // 앱 초기화 신호
  rendererReady: () => ipcRenderer.send('renderer-ready'),

  // 창 제어 API
  minimizeWindow: () => ipcRenderer.send('minimize-window'),
  maximizeWindow: () => ipcRenderer.send('maximize-window'),
  closeWindow: () => ipcRenderer.send('close-window'),

  // 커스텀 드래그 및 창 상태 관련 API
  isWindowMaximized: () => ipcRenderer.invoke('is-window-maximized'),
  unmaximizeWindow: () => ipcRenderer.send('unmaximize-window'),
  getWindowBounds: () => ipcRenderer.invoke('get-window-bounds'),
  setWindowBounds: (bounds) => ipcRenderer.send('set-window-bounds', bounds),
  
  // 탭 관련 API
  createNewTab: (url) => ipcRenderer.send('create-new-tab', url),
  switchTab: (tabId) => ipcRenderer.send('switch-tab', tabId),
  closeTab: (tabId) => ipcRenderer.send('close-tab', tabId),
  reorderTabs: (tabOrder) => ipcRenderer.send('reorder-tabs', tabOrder),
  toggleTabAudio: (tabId) => ipcRenderer.send('toggle-tab-audio', tabId),

  // 탐색 관련 API
  loadURL: (url) => ipcRenderer.send('load-url', url),
  goBack: () => ipcRenderer.send('nav-back'),
  goForward: () => ipcRenderer.send('nav-forward'),
  refresh: () => ipcRenderer.send('nav-refresh'),
  
  // 북마크 관련 API
  toggleBookmark: (url, title) => ipcRenderer.send('toggle-bookmark', url, title),
  
  // 컨텍스트 메뉴 요청 API
  showViewContextMenu: (params) => ipcRenderer.send('show-view-context-menu', params),

  // 다운로드 제어 관련 API
  downloadAction: (action, downloadId) => ipcRenderer.send('download-action', { action, downloadId }),
  openFile: (path) => ipcRenderer.send('open-file', path),
  showFileInFolder: (path) => ipcRenderer.send('show-file-in-folder', path),
  // [추가] 다운로드 경로 선택 다이얼로그 열기
  selectDownloadPath: () => ipcRenderer.invoke('select-download-path'),

  // 방문 기록 관련 API (invoke 사용)
  getHistory: () => ipcRenderer.invoke('get-history'),
  clearHistory: () => ipcRenderer.invoke('clear-history'),
  // [추가] 다운로드 기록 관련 API
  getDownloadHistory: () => ipcRenderer.invoke('get-download-history'),
  clearDownloadHistory: () => ipcRenderer.invoke('clear-download-history'),

  // 설정 관련 API (invoke/send 사용)
  getSettings: () => ipcRenderer.invoke('get-settings'),
  setSetting: (key, value) => ipcRenderer.send('set-setting', { key, value }),

  // 페이지 내 검색(Find) API
  findInPage: (text, options) => ipcRenderer.send('find-in-page', { text, options }),
  stopFindInPage: () => ipcRenderer.send('stop-find-in-page'),

  // 자동 완성 제안 관련 API
  showSuggestions: (bounds, data, query) => ipcRenderer.send('show-suggestions', { bounds, data, query }),
  hideSuggestions: () => ipcRenderer.send('hide-suggestions'),
  navigateSuggestions: (key) => ipcRenderer.send('navigate-suggestions', { key }),

  // --- Main -> UI(렌더러)로 오는 메시지 받기 ---
  
  // 탭 관련 이벤트 수신
  onAddTab: (callback) => ipcRenderer.on('add-tab', (_evt, tabId, url, title, favicon, isAudioMuted, isAudible, setActive) => callback(tabId, url, title, favicon, isAudioMuted, isAudible, setActive)),
  onSetActiveTab: (callback) => ipcRenderer.on('set-active-tab', (_evt, tabId) => callback(tabId)),
  onUpdateTabTitle: (callback) => ipcRenderer.on('update-tab-title', (_evt, tabId, title) => callback(tabId, title)),
  onUpdateTabFavicon: (callback) => ipcRenderer.on('update-tab-favicon', (_evt, tabId, favicon) => callback(tabId, favicon)),
  onUpdateTabAudio: (callback) => ipcRenderer.on('update-tab-audio', (_evt, tabId, isAudioMuted, isAudible) => callback(tabId, isAudioMuted, isAudible)),
  
  // 탐색 관련 이벤트 수신
  onUpdateURL: (callback) => ipcRenderer.on('update-url', (_evt, url) => callback(url)),
  onUpdateUrlInput: (callback) => ipcRenderer.on('update-url-input', (_evt, url) => callback(url)),
  onUpdateLoadingState: (callback) => ipcRenderer.on('update-loading-state', (_evt, tabId, isLoading) => callback(tabId, isLoading)),
  
  // 북마크 관련 이벤트 수신
  onUpdateBookmarksBar: (callback) => ipcRenderer.on('update-bookmarks-bar', (_evt, bookmarks) => callback(bookmarks)),
  onUpdateBookmarkStatus: (callback) => ipcRenderer.on('update-bookmark-status', (_evt, isBookmarked) => callback(isBookmarked)),
  
  // 다운로드 관련 이벤트 수신
  onDownloadStarted: (callback) => ipcRenderer.on('download-started', (_evt, data) => callback(data)),
  onDownloadProgress: (callback) => ipcRenderer.on('download-progress', (_evt, data) => callback(data)),
  onDownloadComplete: (callback) => ipcRenderer.on('download-complete', (_evt, data) => callback(data)),
  // [추가] 다운로드 경로 변경 이벤트 수신 (설정 페이지용)
  onDownloadPathChanged: (callback) => ipcRenderer.on('download-path-changed', (_evt, newPath) => callback(newPath)),

  // 방문 기록 관련 이벤트 수신
  onHistoryCleared: (callback) => ipcRenderer.on('history-cleared', () => callback()),
  onHistoryUpdated: (callback) => ipcRenderer.on('history-updated', (_evt, history) => callback(history)),
  // [추가] 다운로드 기록 업데이트 이벤트 수신 (다운로드 페이지용)
  onDownloadHistoryUpdated: (callback) => ipcRenderer.on('download-history-updated', (_evt, history) => callback(history)),

  // 페이지 내 검색(Find) 결과 수신
  onFindResult: (callback) => ipcRenderer.on('find-result', (_evt, result) => callback(result)),
  
  // 페이지 내 검색(Find) UI 제어 이벤트 수신
  onOpenFind: (callback) => ipcRenderer.on('open-find', () => callback()),
  onCloseFind: (callback) => ipcRenderer.on('close-find', () => callback()),

  // 플랫폼 및 창 상태 관련 이벤트 수신
  onSetPlatform: (callback) => ipcRenderer.on('set-platform', (_evt, platform) => callback(platform)),
  onWindowStateChanged: (callback) => ipcRenderer.on('window-state-changed', (_evt, isMaximized) => callback(isMaximized)),
  onToggleFullscreenUI: (callback) => ipcRenderer.on('toggle-fullscreen-ui', (_evt, isFullscreen) => callback(isFullscreen)),
});