// --- UI 요소 ---
const historyListContainer = document.getElementById('history-list-container');
const clearHistoryButton = document.getElementById('clear-history-button');
const noHistoryMessage = document.getElementById('no-history-message');

// --- 유틸리티 함수 ---

// 타임스탬프를 '오전/오후 HH:MM' 형식으로 변환하는 함수
const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('ko-KR', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
};

// 방문 기록 데이터를 날짜별로 그룹화하는 함수
const groupHistoryByDate = (history) => {
    const grouped = {};
    history.forEach(item => {
        const date = new Date(item.timestamp).toLocaleDateString('ko-KR', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
            weekday: 'long'
        });
        if (!grouped[date]) {
            grouped[date] = [];
        }
        grouped[date].push(item);
    });
    return grouped;
};

// --- 렌더링 함수 ---

// 방문 기록 목록을 화면에 그리는 함수
const renderHistory = (history) => {
    historyListContainer.innerHTML = ''; // 기존 목록 초기화

    if (!history || history.length === 0) {
        noHistoryMessage.classList.remove('hidden');
        historyListContainer.classList.add('hidden');
        return;
    }

    noHistoryMessage.classList.add('hidden');
    historyListContainer.classList.remove('hidden');

    const groupedHistory = groupHistoryByDate(history);
    
    // 날짜 최신순으로 정렬하기 위해 키를 정렬
    const sortedDates = Object.keys(groupedHistory).sort((a, b) => new Date(b) - new Date(a));

    for (const date of sortedDates) {
        const items = groupedHistory[date];

        const groupDiv = document.createElement('div');
        groupDiv.className = 'history-group';

        const groupTitle = document.createElement('h2');
        groupTitle.className = 'history-group-title';
        groupTitle.textContent = date;
        groupDiv.appendChild(groupTitle);

        items.forEach(item => {
            const itemDiv = document.createElement('div');
            itemDiv.className = 'history-item';

            const timestampSpan = document.createElement('span');
            timestampSpan.className = 'item-timestamp';
            timestampSpan.textContent = formatTime(item.timestamp);
            
            const detailsDiv = document.createElement('div');
            detailsDiv.className = 'item-details';

            const titleLink = document.createElement('a');
            titleLink.className = 'item-title';
            titleLink.href = item.url;
            titleLink.textContent = item.title || item.url;
            titleLink.target = '_blank'; // 링크를 새 탭에서 열도록 설정 (브라우저 기본 동작에 위임)

            const urlSpan = document.createElement('span');
            urlSpan.className = 'item-url';
            urlSpan.textContent = item.url;

            detailsDiv.appendChild(titleLink);
            detailsDiv.appendChild(urlSpan);
            
            itemDiv.appendChild(timestampSpan);
            itemDiv.appendChild(detailsDiv);

            groupDiv.appendChild(itemDiv);
        });

        historyListContainer.appendChild(groupDiv);
    }
};

// --- 이벤트 리스너 ---

// '인터넷 사용 기록 삭제' 버튼 클릭 이벤트
clearHistoryButton.addEventListener('click', async () => {
    // 사용자에게 정말 삭제할 것인지 확인
    const confirmation = confirm('정말로 모든 방문 기록을 삭제하시겠습니까? 이 작업은 되돌릴 수 없습니다.');
    if (confirmation) {
        await window.api.clearHistory();
        // UI를 즉시 업데이트
        renderHistory([]);
    }
});

// 메인 프로세스에서 기록이 삭제되었다는 신호를 받았을 때 UI 업데이트
// 이 페이지가 열려있는 상태에서 다른 곳(예: 주 메뉴)에서 기록 삭제를 실행했을 경우를 위함
window.api.onHistoryCleared(() => {
    renderHistory([]);
});

// --- 초기화 ---

// 페이지가 로드될 때 방문 기록을 가져와서 화면에 표시
document.addEventListener('DOMContentLoaded', async () => {
    try {
        const history = await window.api.getHistory();
        renderHistory(history);
    } catch (error) {
        console.error('방문 기록을 불러오는 데 실패했습니다:', error);
        noHistoryMessage.textContent = '오류: 방문 기록을 불러올 수 없습니다.';
        noHistoryMessage.classList.remove('hidden');
    }
});