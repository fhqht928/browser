// --- UI 요소 ---
const downloadsListContainer = document.getElementById('downloads-list-container');
const clearDownloadsButton = document.getElementById('clear-downloads-button');
const noDownloadsMessage = document.getElementById('no-downloads-message');

// --- 유틸리티 함수 ---
const formatBytes = (bytes, decimals = 2) => {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
};

const formatDate = (timestamp) => {
    return new Date(timestamp).toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    });
};

// --- 렌더링 함수 ---
const renderDownloadHistory = (history) => {
    downloadsListContainer.innerHTML = ''; // 기존 목록 초기화

    if (!history || history.length === 0) {
        noDownloadsMessage.classList.remove('hidden');
        downloadsListContainer.classList.add('hidden');
        return;
    }

    noDownloadsMessage.classList.add('hidden');
    downloadsListContainer.classList.remove('hidden');

    history.forEach(item => {
        const itemDiv = document.createElement('div');
        itemDiv.className = 'download-history-item';
        
        // 아이콘은 나중에 파일 타입에 따라 설정할 수 있도록 일단 플레이스홀더로 둡니다.
        const iconImg = document.createElement('img');
        iconImg.className = 'item-icon';
        // iconImg.src = 'path/to/default/icon.png'; // 기본 아이콘 경로

        const detailsDiv = document.createElement('div');
        detailsDiv.className = 'item-details';

        const filenameSpan = document.createElement('span');
        filenameSpan.className = 'item-filename';
        filenameSpan.textContent = item.filename;

        const metadataSpan = document.createElement('span');
        metadataSpan.className = 'item-metadata';
        metadataSpan.textContent = `${formatDate(item.timestamp)} - ${formatBytes(item.totalBytes)}`;
        
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'item-actions';

        const openButton = document.createElement('button');
        openButton.className = 'action-button';
        openButton.textContent = '파일 열기';
        openButton.addEventListener('click', () => {
            window.api.openFile(item.path);
        });

        const showButton = document.createElement('button');
        showButton.className = 'action-button';
        showButton.textContent = '폴더 열기';
        showButton.addEventListener('click', () => {
            window.api.showFileInFolder(item.path);
        });

        actionsDiv.appendChild(openButton);
        actionsDiv.appendChild(showButton);
        
        detailsDiv.appendChild(filenameSpan);
        detailsDiv.appendChild(metadataSpan);

        itemDiv.appendChild(iconImg); // 아이콘 추가
        itemDiv.appendChild(detailsDiv);
        itemDiv.appendChild(actionsDiv);

        downloadsListContainer.appendChild(itemDiv);
    });
};


// --- 이벤트 리스너 ---
clearDownloadsButton.addEventListener('click', async () => {
    const confirmation = confirm('정말로 모든 다운로드 기록을 삭제하시겠습니까?');
    if (confirmation) {
        await window.api.clearDownloadHistory();
        renderDownloadHistory([]); // UI 즉시 업데이트
    }
});

// --- Main 프로세스로부터 오는 IPC 메시지 처리 ---
window.api.onDownloadHistoryUpdated((history) => {
    renderDownloadHistory(history);
});

// --- 초기화 ---
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const history = await window.api.getDownloadHistory();
        renderDownloadHistory(history);
    } catch (error) {
        console.error('다운로드 기록을 불러오는 데 실패했습니다:', error);
        noDownloadsMessage.textContent = '오류: 다운로드 기록을 불러올 수 없습니다.';
        noDownloadsMessage.classList.remove('hidden');
    }
});