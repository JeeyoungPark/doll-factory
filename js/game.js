/**
 * Rhythm Factory - 인형공장 게임 메인 로직
 * Canvas 기반 리듬게임 구현
 */

var RhythmGame = (function() {
    // Canvas 관련
    var canvas, ctx;
    var canvasWidth = 500;
    var canvasHeight = 600;

    // 게임 상태
    var gameState = 'menu'; // menu, playing, result
    var score = 0;
    var combo = 0;
    var maxCombo = 0;
    var result = {
        perfect: 0,
        good: 0,
        miss: 0
    };

    // 노트 시스템
    var notes = [];
    var activeNotes = [];
    var noteSpeed = 400; // px/sec
    var laneCount = 4;
    var laneWidth = 100;
    var laneGap = 10;
    var judgmentLineY = canvasHeight - 80;
    var noteHeight = 30;
    var noteWidth = 80;
    var NOTE_START_DELAY = 2000; // 첫 노트가 나오기까지 대기 시간 (ms)

    // 판정 기준 (ms)
    var PERFECT_THRESHOLD = 80;
    var GOOD_THRESHOLD = 150;

    // 키 매핑
    var keyMap = {
        'a': 0, 'A': 0,
        's': 1, 'S': 1,
        'd': 2, 'D': 2,
        'f': 3, 'F': 3
    };
    var keyPressed = [false, false, false, false];

    // 레인별 아이템 설정 (인형공장 테마)
    var laneItems = [
        { type: 'thread', color: '#e8a0b0', glow: 'rgba(232, 160, 176, 0.5)', name: '실' },    // 핑크 실
        { type: 'button', color: '#a67c52', glow: 'rgba(166, 124, 82, 0.5)', name: '단추' },  // 브라운 단추
        { type: 'needle', color: '#c0c0c0', glow: 'rgba(192, 192, 192, 0.5)', name: '바늘' }, // 은색 바늘
        { type: 'cotton', color: '#f5f5dc', glow: 'rgba(245, 245, 220, 0.5)', name: '솜' }    // 크림색 솜
    ];

    // 총 노트 수 추적
    var totalNotes = 0;

    // 애니메이션 관련
    var animationId = null;
    var lastTime = 0;

    // DOM 요소
    var screens = {};
    var elements = {};

    /**
     * 초기화
     */
    function init() {
        // DOM 요소 캐싱
        screens.main = document.getElementById('main-screen');
        screens.play = document.getElementById('play-screen');
        screens.result = document.getElementById('result-screen');

        elements.startBtn = document.getElementById('start-btn');
        elements.retryBtn = document.getElementById('retry-btn');
        elements.scoreDisplay = document.getElementById('score');
        elements.comboDisplay = document.getElementById('combo');
        elements.progressFill = document.getElementById('progress-fill');
        elements.judgmentText = document.getElementById('judgment-text');
        elements.laneKeys = document.querySelectorAll('.lane-key');

        // Canvas 설정
        canvas = document.getElementById('game-canvas');
        ctx = canvas.getContext('2d');
        
        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);

        // 이벤트 리스너
        elements.startBtn.addEventListener('click', startGame);
        elements.retryBtn.addEventListener('click', function() {
            showScreen('main');
        });

        // 키보드 이벤트
        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('keyup', handleKeyUp);

        // 오디오 초기화
        AudioSystem.init();
    }

    /**
     * Canvas 크기 조절
     */
    function resizeCanvas() {
        var container = canvas.parentElement;
        var maxWidth = Math.min(window.innerWidth - 40, 500);
        var maxHeight = Math.min(window.innerHeight - 200, 600);

        var scale = Math.min(maxWidth / canvasWidth, maxHeight / canvasHeight);
        
        canvas.width = canvasWidth;
        canvas.height = canvasHeight;
        canvas.style.width = (canvasWidth * scale) + 'px';
        canvas.style.height = (canvasHeight * scale) + 'px';
    }

    /**
     * 화면 전환
     */
    function showScreen(screenName) {
        Object.keys(screens).forEach(function(key) {
            screens[key].classList.remove('active');
        });
        screens[screenName].classList.add('active');
        gameState = screenName === 'play' ? 'playing' : screenName;
    }

    /**
     * 노트 패턴 생성
     */
    function generateNotes() {
        notes = [];
        totalNotes = 0;
        var tempo = 120;
        var beatInterval = 60000 / tempo; // ms
        var totalBeats = 64;

        // 기본 리듬 패턴 정의 (단일 노트 위주로 시작)
        var patterns = [
            [0],           // 실
            [1],           // 단추
            [2],           // 바늘
            [3],           // 솜
            [0, 2],        // 실 + 바늘
            [1, 3]         // 단추 + 솜
        ];

        for (var beat = 0; beat < totalBeats; beat++) {
            // 다양한 박자에 노트 배치
            if (beat % 2 === 0) { // 2박자마다 기본 노트
                var patternIndex = Math.floor(Math.random() * patterns.length);
                var pattern = patterns[patternIndex];
                // NOTE_START_DELAY를 추가하여 첫 노트가 나오기까지 대기 시간 확보
                var time = NOTE_START_DELAY + (beat * beatInterval);

                pattern.forEach(function(lane) {
                    notes.push({
                        time: time,
                        lane: lane,
                        itemType: laneItems[lane].type,
                        hit: false,
                        missed: false,
                        active: false
                    });
                    totalNotes++;
                });
            }

            // 일부 박자에 추가 노트 (8분음표)
            if (beat % 4 === 1 && Math.random() > 0.6) {
                var extraLane = Math.floor(Math.random() * 4);
                notes.push({
                    time: NOTE_START_DELAY + (beat * beatInterval),
                    lane: extraLane,
                    itemType: laneItems[extraLane].type,
                    hit: false,
                    missed: false,
                    active: false
                });
                totalNotes++;
            }
        }

        // 시간순 정렬
        notes.sort(function(a, b) {
            return a.time - b.time;
        });
    }

    /**
     * 게임 시작
     */
    function startGame() {
        // 초기화
        score = 0;
        combo = 0;
        maxCombo = 0;
        result = { perfect: 0, good: 0, miss: 0 };
        activeNotes = [];

        // 노트 생성
        generateNotes();

        // 화면 전환
        showScreen('play');
        updateUI();

        // 오디오 시작
        AudioSystem.startMusic().then(function() {
            // 게임 루프 시작
            lastTime = performance.now();
            gameLoop();
        });
    }

    /**
     * 게임 루프
     */
    function gameLoop() {
        if (gameState !== 'playing') return;

        var currentTime = performance.now();
        var deltaTime = currentTime - lastTime;
        lastTime = currentTime;

        update(deltaTime);
        render();

        // 게임 종료 체크 (노트 딜레이를 포함한 총 게임 시간)
        var musicTime = AudioSystem.getCurrentTime();
        var totalGameDuration = AudioSystem.getMusicDuration() + NOTE_START_DELAY;

        if (musicTime >= totalGameDuration) {
            endGame();
            return;
        }

        // 진행률 업데이트
        var progress = (musicTime / totalGameDuration) * 100;
        elements.progressFill.style.width = progress + '%';

        animationId = requestAnimationFrame(gameLoop);
    }

    /**
     * 게임 업데이트
     */
    function update(deltaTime) {
        var musicTime = AudioSystem.getCurrentTime();
        
        // 노트를 활성 목록에 추가
        var lookAheadTime = (canvasHeight / noteSpeed) * 1000; // 화면 위에서 내려오는 시간

        notes.forEach(function(note) {
            if (!note.hit && !note.missed && !note.active) {
                if (note.time <= musicTime + lookAheadTime) {
                    note.active = true;
                    activeNotes.push(note);
                }
            }
        });

        // 활성 노트 업데이트
        activeNotes.forEach(function(note) {
            // 노트 Y 위치 계산
            var timeUntilJudgment = note.time - musicTime;
            note.y = judgmentLineY - (timeUntilJudgment / 1000) * noteSpeed;

            // 미스 판정 (판정선을 지나친 경우)
            if (!note.hit && !note.missed && musicTime > note.time + GOOD_THRESHOLD) {
                note.missed = true;
                onMiss();
            }
        });

        // 처리된 노트 제거
        activeNotes = activeNotes.filter(function(note) {
            return !note.missed || note.y < canvasHeight + noteHeight;
        });
    }

    /**
     * 화면 렌더링
     */
    function render() {
        // 배경 클리어
        ctx.fillStyle = '#2d251e';
        ctx.fillRect(0, 0, canvasWidth, canvasHeight);

        // 레인 그리기
        var totalLaneWidth = (laneWidth * laneCount) + (laneGap * (laneCount - 1));
        var startX = (canvasWidth - totalLaneWidth) / 2;

        for (var i = 0; i < laneCount; i++) {
            var x = startX + i * (laneWidth + laneGap);

            // 레인 배경
            var gradient = ctx.createLinearGradient(x, 0, x, canvasHeight);
            gradient.addColorStop(0, 'rgba(60, 48, 36, 0.3)');
            gradient.addColorStop(1, 'rgba(60, 48, 36, 0.8)');
            ctx.fillStyle = gradient;
            ctx.fillRect(x, 0, laneWidth, canvasHeight);

            // 레인 테두리
            ctx.strokeStyle = 'rgba(139, 105, 20, 0.5)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, 0, laneWidth, canvasHeight);

            // 키 눌림 효과
            if (keyPressed[i]) {
                ctx.fillStyle = laneItems[i].glow;
                ctx.fillRect(x, 0, laneWidth, canvasHeight);
            }
        }

        // 판정선 그리기
        ctx.strokeStyle = '#c4a574';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(startX - 10, judgmentLineY);
        ctx.lineTo(startX + totalLaneWidth + 10, judgmentLineY);
        ctx.stroke();

        // 판정 영역 표시
        ctx.fillStyle = 'rgba(196, 165, 116, 0.2)';
        ctx.fillRect(startX - 10, judgmentLineY - 20, totalLaneWidth + 20, 40);

        // 노트 그리기 (아이템별 다른 형태)
        activeNotes.forEach(function(note) {
            if (note.hit) return;

            var centerX = startX + note.lane * (laneWidth + laneGap) + laneWidth / 2;
            var centerY = note.y;
            var item = laneItems[note.lane];

            // 미스된 노트는 투명도 적용
            var alpha = note.missed ? 0.4 : 1.0;

            drawItem(item.type, centerX, centerY, item.color, alpha);
        });

        // 컨베이어 벨트 장식 (하단)
        drawConveyorBelt(startX, totalLaneWidth);
    }

    /**
     * 아이템 그리기 (인형 제작 재료)
     */
    function drawItem(type, x, y, color, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha;

        switch (type) {
            case 'thread':
                drawThread(x, y, color);
                break;
            case 'button':
                drawButton(x, y, color);
                break;
            case 'needle':
                drawNeedle(x, y, color);
                break;
            case 'cotton':
                drawCotton(x, y, color);
                break;
            default:
                drawDefaultNote(x, y, color);
        }

        ctx.restore();
    }

    /**
     * 실타래 그리기
     */
    function drawThread(x, y, color) {
        var size = 35;

        // 실타래 본체 (원형)
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(x, y, size, size * 0.7, 0, 0, Math.PI * 2);
        ctx.fill();

        // 실타래 중심 구멍
        ctx.fillStyle = '#5c4033';
        ctx.beginPath();
        ctx.ellipse(x, y, size * 0.3, size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();

        // 실 감긴 패턴
        ctx.strokeStyle = darkenColor(color, 15);
        ctx.lineWidth = 2;
        for (var i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.moveTo(x - size * 0.8, y + i * 6);
            ctx.quadraticCurveTo(x, y + i * 6 - 5, x + size * 0.8, y + i * 6);
            ctx.stroke();
        }

        // 늘어진 실
        ctx.strokeStyle = color;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x + size * 0.5, y - size * 0.3);
        ctx.quadraticCurveTo(x + size + 10, y - 10, x + size * 0.7, y + size * 0.5);
        ctx.stroke();

        // 하이라이트
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.beginPath();
        ctx.ellipse(x - size * 0.3, y - size * 0.3, size * 0.25, size * 0.15, -0.5, 0, Math.PI * 2);
        ctx.fill();
    }

    /**
     * 단추 그리기
     */
    function drawButton(x, y, color) {
        var radius = 30;

        // 단추 그림자
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.arc(x + 3, y + 3, radius, 0, Math.PI * 2);
        ctx.fill();

        // 단추 본체
        var gradient = ctx.createRadialGradient(x - radius * 0.3, y - radius * 0.3, 0, x, y, radius);
        gradient.addColorStop(0, lightenColor(color, 30));
        gradient.addColorStop(0.7, color);
        gradient.addColorStop(1, darkenColor(color, 20));
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();

        // 단추 테두리
        ctx.strokeStyle = darkenColor(color, 30);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(x, y, radius - 5, 0, Math.PI * 2);
        ctx.stroke();

        // 단추 구멍 (4개)
        ctx.fillStyle = '#3d2b1f';
        var holeOffset = 8;
        var holeRadius = 4;
        ctx.beginPath();
        ctx.arc(x - holeOffset, y - holeOffset, holeRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + holeOffset, y - holeOffset, holeRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - holeOffset, y + holeOffset, holeRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + holeOffset, y + holeOffset, holeRadius, 0, Math.PI * 2);
        ctx.fill();

        // 실 통과 표현
        ctx.strokeStyle = '#e8a0b0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x - holeOffset, y - holeOffset);
        ctx.lineTo(x + holeOffset, y + holeOffset);
        ctx.moveTo(x + holeOffset, y - holeOffset);
        ctx.lineTo(x - holeOffset, y + holeOffset);
        ctx.stroke();
    }

    /**
     * 바늘 그리기
     */
    function drawNeedle(x, y, color) {
        var length = 60;
        var width = 6;

        // 바늘 그림자
        ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
        ctx.beginPath();
        ctx.moveTo(x + 3, y - length / 2 + 3);
        ctx.lineTo(x + width / 2 + 3, y + 3);
        ctx.lineTo(x + 3, y + length / 2 + 3);
        ctx.lineTo(x - width / 2 + 3, y + 3);
        ctx.closePath();
        ctx.fill();

        // 바늘 본체 (메탈릭)
        var gradient = ctx.createLinearGradient(x - width, y, x + width, y);
        gradient.addColorStop(0, '#888888');
        gradient.addColorStop(0.3, '#e8e8e8');
        gradient.addColorStop(0.5, '#ffffff');
        gradient.addColorStop(0.7, '#e8e8e8');
        gradient.addColorStop(1, '#888888');
        
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(x, y - length / 2);  // 뾰족한 끝
        ctx.lineTo(x + width / 2, y);
        ctx.lineTo(x + width / 2, y + length / 2 - 10);
        ctx.lineTo(x - width / 2, y + length / 2 - 10);
        ctx.lineTo(x - width / 2, y);
        ctx.closePath();
        ctx.fill();

        // 바늘귀 (실 꿰는 구멍)
        ctx.fillStyle = '#3d3128';
        ctx.beginPath();
        ctx.ellipse(x, y + length / 2 - 15, 3, 8, 0, 0, Math.PI * 2);
        ctx.fill();

        // 바늘 끝 하이라이트
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.moveTo(x, y - length / 2);
        ctx.lineTo(x + 2, y - length / 4);
        ctx.lineTo(x, y - length / 4 + 5);
        ctx.closePath();
        ctx.fill();

        // 실이 꿰어진 모습
        ctx.strokeStyle = '#e8a0b0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y + length / 2 - 15);
        ctx.quadraticCurveTo(x + 20, y + length / 2, x + 15, y + length / 2 + 10);
        ctx.stroke();
    }

    /**
     * 솜 그리기
     */
    function drawCotton(x, y, color) {
        // 구름 같은 솜 형태
        var baseRadius = 18;

        // 그림자
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.arc(x + 3, y + 3, baseRadius, 0, Math.PI * 2);
        ctx.arc(x - 15 + 3, y + 5 + 3, baseRadius * 0.8, 0, Math.PI * 2);
        ctx.arc(x + 15 + 3, y + 5 + 3, baseRadius * 0.8, 0, Math.PI * 2);
        ctx.arc(x - 8 + 3, y - 12 + 3, baseRadius * 0.7, 0, Math.PI * 2);
        ctx.arc(x + 8 + 3, y - 12 + 3, baseRadius * 0.7, 0, Math.PI * 2);
        ctx.fill();

        // 솜 본체 (여러 원의 조합)
        var gradient = ctx.createRadialGradient(x, y - 10, 0, x, y, baseRadius * 2);
        gradient.addColorStop(0, '#ffffff');
        gradient.addColorStop(0.5, color);
        gradient.addColorStop(1, darkenColor(color, 10));

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(x, y, baseRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - 15, y + 5, baseRadius * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + 15, y + 5, baseRadius * 0.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - 8, y - 12, baseRadius * 0.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + 8, y - 12, baseRadius * 0.7, 0, Math.PI * 2);
        ctx.fill();

        // 솜 질감 표현 (작은 원들)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.arc(x - 5, y - 5, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + 8, y - 3, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x - 10, y + 8, 4, 0, Math.PI * 2);
        ctx.fill();
    }

    /**
     * 기본 노트 그리기 (폴백)
     */
    function drawDefaultNote(x, y, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(x - noteWidth / 2, y - noteHeight / 2, noteWidth, noteHeight, 8);
        ctx.fill();
    }

    /**
     * 컨베이어 벨트 장식 그리기
     */
    function drawConveyorBelt(startX, width) {
        var beltY = judgmentLineY + 20;
        var beltHeight = 30;

        // 벨트 배경
        ctx.fillStyle = '#5c4a38';
        ctx.fillRect(startX - 20, beltY, width + 40, beltHeight);

        // 벨트 패턴
        var patternOffset = (performance.now() / 50) % 20;
        ctx.strokeStyle = '#4a3c30';
        ctx.lineWidth = 2;
        
        for (var px = startX - 20 - patternOffset; px < startX + width + 40; px += 20) {
            ctx.beginPath();
            ctx.moveTo(px, beltY);
            ctx.lineTo(px + 10, beltY + beltHeight);
            ctx.stroke();
        }

        // 벨트 테두리
        ctx.strokeStyle = '#3d3128';
        ctx.lineWidth = 3;
        ctx.strokeRect(startX - 20, beltY, width + 40, beltHeight);
    }

    /**
     * 키 입력 처리
     */
    function handleKeyDown(e) {
        if (gameState !== 'playing') return;

        var lane = keyMap[e.key];
        if (lane !== undefined && !keyPressed[lane]) {
            keyPressed[lane] = true;
            elements.laneKeys[lane].classList.add('pressed');
            checkHit(lane);
        }
    }

    function handleKeyUp(e) {
        var lane = keyMap[e.key];
        if (lane !== undefined) {
            keyPressed[lane] = false;
            elements.laneKeys[lane].classList.remove('pressed');
        }
    }

    /**
     * 노트 히트 체크
     */
    function checkHit(lane) {
        var musicTime = AudioSystem.getCurrentTime();
        var closestNote = null;
        var closestDiff = Infinity;

        // 해당 레인에서 가장 가까운 노트 찾기
        activeNotes.forEach(function(note) {
            if (note.lane === lane && !note.hit && !note.missed) {
                var diff = Math.abs(note.time - musicTime);
                if (diff < closestDiff) {
                    closestDiff = diff;
                    closestNote = note;
                }
            }
        });

        if (closestNote && closestDiff <= GOOD_THRESHOLD) {
            closestNote.hit = true;

            if (closestDiff <= PERFECT_THRESHOLD) {
                onPerfect();
            } else {
                onGood();
            }
        }
    }

    /**
     * Perfect 판정
     */
    function onPerfect() {
        result.perfect++;
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        score += 100 * (1 + Math.floor(combo / 10) * 0.1);
        
        showJudgment('PERFECT!', 'perfect');
        AudioSystem.playHit('perfect');
        updateUI();
    }

    /**
     * Good 판정
     */
    function onGood() {
        result.good++;
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        score += 50 * (1 + Math.floor(combo / 10) * 0.1);
        
        showJudgment('GOOD', 'good');
        AudioSystem.playHit('good');
        updateUI();
    }

    /**
     * Miss 판정
     */
    function onMiss() {
        result.miss++;
        combo = 0;
        
        showJudgment('MISS', 'miss');
        AudioSystem.playHit('miss');
        updateUI();
    }

    /**
     * 판정 텍스트 표시
     */
    function showJudgment(text, type) {
        var el = elements.judgmentText;
        el.textContent = text;
        el.className = 'judgment-text ' + type;
        
        // 애니메이션 리셋
        el.style.animation = 'none';
        el.offsetHeight; // reflow
        el.style.animation = '';
    }

    /**
     * UI 업데이트
     */
    function updateUI() {
        elements.scoreDisplay.textContent = Math.floor(score);
        elements.comboDisplay.textContent = combo;
    }

    /**
     * 게임 종료
     */
    function endGame() {
        gameState = 'result';
        AudioSystem.stopMusic();

        if (animationId) {
            cancelAnimationFrame(animationId);
        }

        // 등급 계산
        var grade = calculateGrade();

        // 결과 화면 표시
        showResult(grade);
    }

    /**
     * 등급 계산 (정확도 기반)
     */
    function calculateGrade() {
        var totalHits = result.perfect + result.good;
        var accuracy = totalNotes > 0 ? (totalHits / totalNotes) * 100 : 0;
        var perfectRate = totalNotes > 0 ? (result.perfect / totalNotes) * 100 : 0;

        // S등급: 정확도 95% 이상이고 Perfect 비율 70% 이상
        if (accuracy >= 95 && perfectRate >= 70) {
            return 'S';
        }
        // A등급: 정확도 80% 이상
        else if (accuracy >= 80) {
            return 'A';
        }
        // B등급: 그 외
        else {
            return 'B';
        }
    }

    /**
     * 결과 화면 표시
     */
    function showResult(grade) {
        showScreen('result');

        // 정확도 계산
        var totalHits = result.perfect + result.good;
        var accuracy = totalNotes > 0 ? Math.round((totalHits / totalNotes) * 100) : 0;

        // 결과 수치 표시
        document.getElementById('result-perfect').textContent = result.perfect;
        document.getElementById('result-good').textContent = result.good;
        document.getElementById('result-miss').textContent = result.miss;
        document.getElementById('result-score').textContent = Math.floor(score);

        // 인형 등급 표시
        var dollEl = document.getElementById('result-doll');
        var badgeEl = document.getElementById('grade-badge');
        var messageEl = document.getElementById('result-message');

        dollEl.className = 'result-doll grade-' + grade.toLowerCase();
        badgeEl.className = 'grade-badge grade-' + grade.toLowerCase();
        badgeEl.textContent = grade;

        // 등급별 메시지 (정확도 포함)
        var messages = {
            'S': '완벽한 인형이 탄생했습니다! 장인의 솜씨! (정확도 ' + accuracy + '%)',
            'A': '좋은 인형이 완성되었어요! (정확도 ' + accuracy + '%)',
            'B': '인형이 만들어졌어요. 다시 도전해볼까요? (정확도 ' + accuracy + '%)'
        };
        messageEl.textContent = messages[grade];

        // 효과음
        if (grade === 'S') {
            AudioSystem.playSuccess();
        } else if (grade === 'A') {
            AudioSystem.playSuccess();
        } else if (grade === 'B') {
            AudioSystem.playFail();
        }
    }

    /**
     * 색상 유틸리티 함수
     */
    function lightenColor(color, percent) {
        var num = parseInt(color.replace('#', ''), 16);
        var amt = Math.round(2.55 * percent);
        var R = (num >> 16) + amt;
        var G = (num >> 8 & 0x00FF) + amt;
        var B = (num & 0x0000FF) + amt;
        return '#' + (0x1000000 + 
            (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 + 
            (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 + 
            (B < 255 ? (B < 1 ? 0 : B) : 255)
        ).toString(16).slice(1);
    }

    function darkenColor(color, percent) {
        var num = parseInt(color.replace('#', ''), 16);
        var amt = Math.round(2.55 * percent);
        var R = (num >> 16) - amt;
        var G = (num >> 8 & 0x00FF) - amt;
        var B = (num & 0x0000FF) - amt;
        return '#' + (0x1000000 + 
            (R < 255 ? (R < 1 ? 0 : R) : 255) * 0x10000 + 
            (G < 255 ? (G < 1 ? 0 : G) : 255) * 0x100 + 
            (B < 255 ? (B < 1 ? 0 : B) : 255)
        ).toString(16).slice(1);
    }

    // roundRect 폴리필 (구형 브라우저 지원)
    if (!CanvasRenderingContext2D.prototype.roundRect) {
        CanvasRenderingContext2D.prototype.roundRect = function(x, y, width, height, radius) {
            if (typeof radius === 'number') {
                radius = { tl: radius, tr: radius, br: radius, bl: radius };
            }
            this.moveTo(x + radius.tl, y);
            this.lineTo(x + width - radius.tr, y);
            this.quadraticCurveTo(x + width, y, x + width, y + radius.tr);
            this.lineTo(x + width, y + height - radius.br);
            this.quadraticCurveTo(x + width, y + height, x + width - radius.br, y + height);
            this.lineTo(x + radius.bl, y + height);
            this.quadraticCurveTo(x, y + height, x, y + height - radius.bl);
            this.lineTo(x, y + radius.tl);
            this.quadraticCurveTo(x, y, x + radius.tl, y);
            return this;
        };
    }

    // DOM 로드 후 초기화
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

    return {
        start: startGame
    };
})();

