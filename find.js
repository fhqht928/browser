// --- 페이지 내 검색(Find) UI 요소 ---
const findBox = document.getElementById('find-box');
const findInput = document.getElementById('find-input');
const findMatches = document.getElementById('find-matches');
const findPrevButton = document.getElementById('find-prev');
const findNextButton = document.getElementById('find-next');
const findCloseButton = document.getElementById('find-close');

let currentFindText = '';

// --- 검색창 열기/닫기 ---
const openFindBox = () => {
    findBox.classList.remove('hidden');
    findInput.focus();
    findInput.select();
};

const closeFindBox = () => {
    findBox.classList.add('hidden');
    window.api.stopFindInPage();
    findInput.value = '';
    findMatches.textContent = '';
    currentFindText = '';
};

// --- 이벤트 리스너 ---

// 검색 입력
findInput.addEventListener('input', () => {
    const text = findInput.value;
    if (text) {
        if (text !== currentFindText) {
            currentFindText = text;
            // findNext: true 옵션을 주어 첫 검색을 시작
            window.api.findInPage(text, { findNext: true });
        }
    } else {
        // 입력이 비면 검색 중지 및 결과 초기화
        window.api.stopFindInPage();
        findMatches.textContent = '';
        currentFindText = '';
    }
});

// Enter 또는 Escape 키 입력 처리
findInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && findInput.value) {
        // Shift 키와 함께 누르면 이전, 아니면 다음 검색
        window.api.findInPage(findInput.value, { findNext: true, forward: !e.shiftKey });
    } else if (e.key === 'Escape') {
        closeFindBox();
    }
});

// 이전/다음 버튼 클릭
findPrevButton.addEventListener('click', () => {
    if (findInput.value) window.api.findInPage(findInput.value, { findNext: true, forward: false });
});

findNextButton.addEventListener('click', () => {
    if (findInput.value) window.api.findInPage(findInput.value, { findNext: true, forward: true });
});

// 닫기 버튼 클릭
findCloseButton.addEventListener('click', closeFindBox);

// --- Main 프로세스로부터 오는 IPC 메시지 처리 ---

// 검색 UI 열기 신호 수신
window.api.onOpenFind(openFindBox);

// 검색 UI 닫기 신호 수신
window.api.onCloseFind(closeFindBox);

// 검색 결과 업데이트 수신
window.api.onFindResult((result) => {
    // finalUpdate는 검색 작업의 최종 결과를 나타냅니다.
    if (result.finalUpdate) {
        if (result.matches > 0) {
            findMatches.textContent = `${result.activeMatchOrdinal} / ${result.matches}`;
        } else {
            findMatches.textContent = '0 / 0';
        }
    }
});