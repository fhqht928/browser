// --- UI 요소 ---
const suggestionsList = document.getElementById('suggestions-list');

// --- 상태 관리 ---
let selectedIndex = -1;
let currentSuggestions = [];
let originalQuery = ''; // 사용자가 원래 입력했던 값을 저장

// --- 렌더링 함수 ---
const renderSuggestions = (suggestions = []) => {
    suggestionsList.innerHTML = '';
    currentSuggestions = suggestions;
    selectedIndex = -1;

    if (suggestions.length === 0) {
        return;
    }

    // 첫 렌더링 시 사용자의 원래 입력값을 저장
    if (suggestions.length > 0) {
        // 이 로직은 renderer.js에서 처리하므로 여기서는 생략
    }

    suggestions.forEach((item, index) => {
        const div = document.createElement('div');
        div.className = 'suggestion-item';
        div.dataset.index = index;
        div.innerHTML = `
            <span class="suggestion-title">${item.title || '제목 없음'}</span>
            <span class="suggestion-url">${item.url}</span>
        `;
        
        div.addEventListener('mousedown', (e) => {
            e.preventDefault(); 
            window.suggestionsAPI.select(item.url);
        });
        
        suggestionsList.appendChild(div);
    });
};


// --- 선택 상태 업데이트 함수 ---
const updateSelection = (newIndex) => {
    const items = suggestionsList.querySelectorAll('.suggestion-item');
    
    if (selectedIndex >= 0 && items[selectedIndex]) {
        items[selectedIndex].classList.remove('selected');
    }
    
    selectedIndex = newIndex;
    
    if (selectedIndex >= 0 && items[selectedIndex]) {
        const selectedItem = items[selectedIndex];
        selectedItem.classList.add('selected');
        selectedItem.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        
        // **[수정] 선택된 항목의 URL을 주소창에 반영하도록 메인 프로세스에 요청**
        const selectedUrl = currentSuggestions[selectedIndex].url;
        window.suggestionsAPI.updateUrlInput(selectedUrl);

    } else {
        // **[수정] 선택이 해제되면 (예: 위/아래로 순환하다 원래 상태로 돌아올 때) 원래 검색어로 복원**
        window.suggestionsAPI.updateUrlInput(originalQuery);
    }
};


// --- Main 프로세스로부터 오는 IPC 메시지 처리 ---

// 제안 목록 업데이트 요청 수신
window.suggestionsAPI.onUpdateSuggestions((suggestions, query) => {
    originalQuery = query; // 사용자의 현재 입력값을 저장
    renderSuggestions(suggestions);
});

// 키보드 탐색 요청 수신
window.suggestionsAPI.onNavigate((key) => {
    const itemsCount = currentSuggestions.length;
    if (itemsCount === 0) return;

    if (key === 'ArrowDown') {
        const nextIndex = selectedIndex < itemsCount - 1 ? selectedIndex + 1 : -1; // 맨 아래에서 다시 원래 입력으로
        updateSelection(nextIndex);
    } else if (key === 'ArrowUp') {
        const prevIndex = selectedIndex > -1 ? selectedIndex - 1 : itemsCount - 1; // 맨 위에서 다시 마지막 항목으로
        updateSelection(prevIndex);
    }
});

// 키보드 이벤트 리스너 (Enter, Escape 키 처리)
document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        // 엔터 키는 이제 renderer.js에서 처리하므로 여기서는 아무것도 하지 않음.
        // `select` 호출은 마우스 클릭 시에만 사용.
    } else if (e.key === 'Escape') {
        window.suggestionsAPI.close();
    }
});