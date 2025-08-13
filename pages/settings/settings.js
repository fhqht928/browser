// --- UI 요소 ---
const searchEngineSelect = document.getElementById('search-engine-select');
const startupNewTabRadio = document.getElementById('startup-new-tab');
const startupRestoreSessionRadio = document.getElementById('startup-restore-session');
const clearHistoryOnCloseCheckbox = document.getElementById('clear-history-on-close');
// [추가] 다운로드 경로 관련 UI 요소
const downloadPathDisplay = document.getElementById('download-path-display');
const changeDownloadPathButton = document.getElementById('change-download-path-button');


// --- 설정 변경 이벤트 리스너 ---

// 검색 엔진 변경 시
searchEngineSelect.addEventListener('change', () => {
    window.api.setSetting('search.defaultEngine', searchEngineSelect.value);
});

// 시작 옵션 변경 시
startupNewTabRadio.addEventListener('change', () => {
    if (startupNewTabRadio.checked) {
        window.api.setSetting('startup.onStartup', 'new-tab');
    }
});

startupRestoreSessionRadio.addEventListener('change', () => {
    if (startupRestoreSessionRadio.checked) {
        window.api.setSetting('startup.onStartup', 'restore-session');
    }
});

// 종료 시 기록 삭제 옵션 변경 시
clearHistoryOnCloseCheckbox.addEventListener('change', () => {
    window.api.setSetting('privacy.clearHistoryOnClose', clearHistoryOnCloseCheckbox.checked);
});

// [추가] 다운로드 경로 변경 버튼 클릭 시
changeDownloadPathButton.addEventListener('click', async () => {
    try {
        const newPath = await window.api.selectDownloadPath();
        if (newPath) {
            downloadPathDisplay.textContent = newPath;
            downloadPathDisplay.title = newPath; // 전체 경로를 툴팁으로 보여줌
        }
    } catch (error) {
        console.error('다운로드 경로를 선택하는 데 실패했습니다:', error);
    }
});


// --- 초기화 함수 ---

// 메인 프로세스에서 설정 값을 받아와 UI에 적용하는 함수
const loadSettings = async () => {
    try {
        const settings = await window.api.getSettings();

        // 검색 엔진 설정 적용
        if (settings.search?.defaultEngine) {
            searchEngineSelect.value = settings.search.defaultEngine;
        }

        // 시작 옵션 설정 적용
        if (settings.startup?.onStartup === 'restore-session') {
            startupRestoreSessionRadio.checked = true;
        } else {
            startupNewTabRadio.checked = true; // 기본값
        }
        
        // 종료 시 기록 삭제 옵션 적용
        if (settings.privacy?.clearHistoryOnClose) {
            clearHistoryOnCloseCheckbox.checked = true;
        }

        // [추가] 다운로드 경로 설정 적용
        if (settings.downloads?.path) {
            downloadPathDisplay.textContent = settings.downloads.path;
            downloadPathDisplay.title = settings.downloads.path;
        }

    } catch (error) {
        console.error('설정을 불러오는 데 실패했습니다:', error);
    }
};

// --- Main 프로세스로부터 오는 이벤트 처리 ---
// [추가] 다른 곳에서 다운로드 경로가 변경되었을 때 UI 업데이트
window.api.onDownloadPathChanged((newPath) => {
    downloadPathDisplay.textContent = newPath;
    downloadPathDisplay.title = newPath;
});


// 페이지 로드 시 설정 불러오기 실행
document.addEventListener('DOMContentLoaded', loadSettings);