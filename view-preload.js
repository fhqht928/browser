const { ipcRenderer } = require('electron');

// 페이지 내에서 우클릭 이벤트가 발생할 때마다 실행됩니다.
window.addEventListener('contextmenu', (e) => {
  // 기본 브라우저의 컨텍스트 메뉴를 막습니다.
  e.preventDefault();

  // 클릭된 지점의 정보를 수집합니다.
  const target = e.target;
  const link = target.closest('a');
  const selectionText = window.getSelection().toString().trim();

  // 수집한 정보를 메인 프로세스로 보냅니다.
  ipcRenderer.send('show-view-context-menu', {
    isLink: !!link,
    linkURL: link ? link.href : null,
    hasSelection: !!selectionText,
    selectionText: selectionText,
  });
});