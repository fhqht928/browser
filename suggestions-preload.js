const { contextBridge, ipcRenderer } = require('electron');

// contextBridge를 사용하여 suggestions.html의 window 객체에 'suggestionsAPI'를 노출시킵니다.
contextBridge.exposeInMainWorld('suggestionsAPI', {
  // --- UI (suggestions.js) -> Main으로 메시지 보내기 ---

  // 사용자가 제안 항목을 선택(클릭 또는 엔터)했음을 알림
  select: (url) => ipcRenderer.send('suggestion-selected', url),
  
  // 사용자가 Escape 키를 눌러 창을 닫기를 원함을 알림
  close: () => ipcRenderer.send('hide-suggestions'),
  
  // [추가] 키보드 탐색 시, 선택된 URL로 주소창을 업데이트하도록 요청
  updateUrlInput: (url) => ipcRenderer.send('update-url-input-from-suggestion', url),

  // --- Main -> UI (suggestions.js)로 오는 메시지 받기 ---
  
  // 메인 프로세스로부터 제안 목록 데이터를 받아 콜백 함수를 실행
  // [수정] 사용자의 원래 입력값(query)도 함께 받음
  onUpdateSuggestions: (callback) => ipcRenderer.on('update-suggestions', (_evt, { data, query }) => callback(data, query)),

  // 메인 프로세스로부터 키보드 탐색(위/아래) 이벤트를 받아 콜백 함수를 실행
  onNavigate: (callback) => ipcRenderer.on('navigate-suggestions', (_evt, { key }) => callback(key)),
});