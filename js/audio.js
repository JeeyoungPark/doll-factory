/**
 * Audio System for Rhythm Factory
 * Web Audio API를 사용하여 게임 음악과 효과음을 생성
 */

var AudioSystem = (function() {
    var audioContext = null;
    var masterGain = null;
    var isInitialized = false;
    var currentTime = 0;
    var startTime = 0;
    var isPlaying = false;
    var scheduledNotes = [];
    var tempo = 120; // BPM
    var beatInterval = 60 / tempo; // 초 단위

    // 음악 구성 요소
    var musicSequence = [];
    var sequenceIndex = 0;
    var scheduleAheadTime = 0.1; // 100ms 앞서 스케줄링
    var lookahead = 25; // ms 단위로 체크

    /**
     * 오디오 컨텍스트 초기화
     */
    function init() {
        if (isInitialized) return true;

        try {
            var AudioContext = window.AudioContext || window.webkitAudioContext;
            audioContext = new AudioContext();
            
            // 마스터 볼륨
            masterGain = audioContext.createGain();
            masterGain.gain.value = 0.5;
            masterGain.connect(audioContext.destination);
            
            isInitialized = true;
            return true;
        } catch (e) {
            console.error('Web Audio API not supported:', e);
            return false;
        }
    }

    /**
     * 오디오 컨텍스트 resume (사용자 상호작용 필요)
     */
    function resume() {
        if (audioContext && audioContext.state === 'suspended') {
            return audioContext.resume();
        }
        return Promise.resolve();
    }

    /**
     * 간단한 사인파 비프음 생성
     */
    function playBeep(frequency, duration, time, type) {
        if (!audioContext) return;

        type = type || 'sine';
        var osc = audioContext.createOscillator();
        var gainNode = audioContext.createGain();

        osc.type = type;
        osc.frequency.value = frequency;

        gainNode.gain.setValueAtTime(0, time);
        gainNode.gain.linearRampToValueAtTime(0.3, time + 0.01);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(gainNode);
        gainNode.connect(masterGain);

        osc.start(time);
        osc.stop(time + duration);
    }

    /**
     * 드럼 킥 사운드
     */
    function playKick(time) {
        if (!audioContext) return;

        var osc = audioContext.createOscillator();
        var gainNode = audioContext.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(150, time);
        osc.frequency.exponentialRampToValueAtTime(40, time + 0.1);

        gainNode.gain.setValueAtTime(1, time);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.3);

        osc.connect(gainNode);
        gainNode.connect(masterGain);

        osc.start(time);
        osc.stop(time + 0.3);
    }

    /**
     * 하이햇 사운드
     */
    function playHihat(time) {
        if (!audioContext) return;

        var bufferSize = audioContext.sampleRate * 0.05;
        var buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
        var data = buffer.getChannelData(0);

        for (var i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        var noise = audioContext.createBufferSource();
        noise.buffer = buffer;

        var highpass = audioContext.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.value = 8000;

        var gainNode = audioContext.createGain();
        gainNode.gain.setValueAtTime(0.3, time);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

        noise.connect(highpass);
        highpass.connect(gainNode);
        gainNode.connect(masterGain);

        noise.start(time);
        noise.stop(time + 0.05);
    }

    /**
     * 스네어 사운드
     */
    function playSnare(time) {
        if (!audioContext) return;

        // 노이즈 부분
        var bufferSize = audioContext.sampleRate * 0.1;
        var buffer = audioContext.createBuffer(1, bufferSize, audioContext.sampleRate);
        var data = buffer.getChannelData(0);

        for (var i = 0; i < bufferSize; i++) {
            data[i] = Math.random() * 2 - 1;
        }

        var noise = audioContext.createBufferSource();
        noise.buffer = buffer;

        var noiseFilter = audioContext.createBiquadFilter();
        noiseFilter.type = 'bandpass';
        noiseFilter.frequency.value = 3000;

        var noiseGain = audioContext.createGain();
        noiseGain.gain.setValueAtTime(0.5, time);
        noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.1);

        noise.connect(noiseFilter);
        noiseFilter.connect(noiseGain);
        noiseGain.connect(masterGain);

        noise.start(time);
        noise.stop(time + 0.1);

        // 톤 부분
        var osc = audioContext.createOscillator();
        var oscGain = audioContext.createGain();

        osc.type = 'triangle';
        osc.frequency.value = 180;

        oscGain.gain.setValueAtTime(0.5, time);
        oscGain.gain.exponentialRampToValueAtTime(0.001, time + 0.05);

        osc.connect(oscGain);
        oscGain.connect(masterGain);

        osc.start(time);
        osc.stop(time + 0.05);
    }

    /**
     * 멜로디 노트 재생
     */
    function playNote(frequency, time, duration) {
        if (!audioContext) return;

        var osc = audioContext.createOscillator();
        var gainNode = audioContext.createGain();

        osc.type = 'square';
        osc.frequency.value = frequency;

        gainNode.gain.setValueAtTime(0, time);
        gainNode.gain.linearRampToValueAtTime(0.15, time + 0.02);
        gainNode.gain.setValueAtTime(0.15, time + duration - 0.05);
        gainNode.gain.exponentialRampToValueAtTime(0.001, time + duration);

        osc.connect(gainNode);
        gainNode.connect(masterGain);

        osc.start(time);
        osc.stop(time + duration);
    }

    /**
     * 성공 효과음
     */
    function playSuccess() {
        if (!audioContext) return;

        var now = audioContext.currentTime;
        playBeep(523.25, 0.1, now, 'square');       // C5
        playBeep(659.25, 0.1, now + 0.1, 'square'); // E5
        playBeep(783.99, 0.2, now + 0.2, 'square'); // G5
    }

    /**
     * 실패 효과음
     */
    function playFail() {
        if (!audioContext) return;

        var now = audioContext.currentTime;
        playBeep(200, 0.15, now, 'sawtooth');
        playBeep(150, 0.2, now + 0.15, 'sawtooth');
    }

    /**
     * 노트 히트 효과음
     */
    function playHit(type) {
        if (!audioContext) return;

        var now = audioContext.currentTime;
        
        if (type === 'perfect') {
            playBeep(880, 0.05, now, 'sine');
            playBeep(1108.73, 0.08, now + 0.03, 'sine');
        } else if (type === 'good') {
            playBeep(660, 0.06, now, 'sine');
        } else {
            playBeep(150, 0.1, now, 'sawtooth');
        }
    }

    /**
     * 게임 음악 시퀀스 생성
     * 약 30초 분량의 간단한 리듬 패턴
     */
    function generateMusicSequence() {
        musicSequence = [];
        var beatTime = 60 / tempo; // 한 비트 시간 (초)
        var totalBeats = 64; // 64비트 = 약 32초

        // 멜로디 음계 (C 메이저 펜타토닉)
        var melodyNotes = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25];
        
        for (var beat = 0; beat < totalBeats; beat++) {
            var time = beat * beatTime * 1000; // ms 단위

            // 킥 드럼: 1, 3 박자
            if (beat % 4 === 0) {
                musicSequence.push({ time: time, type: 'kick' });
            }

            // 스네어: 2, 4 박자
            if (beat % 4 === 2) {
                musicSequence.push({ time: time, type: 'snare' });
            }

            // 하이햇: 매 박자
            if (beat % 2 === 0) {
                musicSequence.push({ time: time, type: 'hihat' });
            }

            // 멜로디: 일부 박자에 추가
            if (beat % 8 === 0 || beat % 8 === 3 || beat % 8 === 5) {
                var noteIndex = Math.floor(Math.random() * melodyNotes.length);
                musicSequence.push({ 
                    time: time, 
                    type: 'melody', 
                    frequency: melodyNotes[noteIndex]
                });
            }
        }

        return musicSequence;
    }

    /**
     * 음악 재생 시작
     */
    function startMusic() {
        if (!isInitialized) {
            if (!init()) return;
        }

        return resume().then(function() {
            isPlaying = true;
            startTime = audioContext.currentTime;
            sequenceIndex = 0;
            generateMusicSequence();
            scheduleSounds();
        });
    }

    /**
     * 사운드 스케줄링
     */
    function scheduleSounds() {
        if (!isPlaying) return;

        var currentPlayTime = (audioContext.currentTime - startTime) * 1000;

        while (sequenceIndex < musicSequence.length) {
            var note = musicSequence[sequenceIndex];
            
            if (note.time <= currentPlayTime + scheduleAheadTime * 1000) {
                var playTime = startTime + note.time / 1000;

                switch (note.type) {
                    case 'kick':
                        playKick(playTime);
                        break;
                    case 'snare':
                        playSnare(playTime);
                        break;
                    case 'hihat':
                        playHihat(playTime);
                        break;
                    case 'melody':
                        playNote(note.frequency, playTime, beatInterval * 0.8);
                        break;
                }

                sequenceIndex++;
            } else {
                break;
            }
        }

        if (isPlaying) {
            setTimeout(scheduleSounds, lookahead);
        }
    }

    /**
     * 음악 정지
     */
    function stopMusic() {
        isPlaying = false;
    }

    /**
     * 현재 재생 시간 반환 (ms)
     */
    function getCurrentTime() {
        if (!isPlaying || !audioContext) return 0;
        return (audioContext.currentTime - startTime) * 1000;
    }

    /**
     * 음악 총 길이 반환 (ms)
     */
    function getMusicDuration() {
        return (64 * 60 / tempo) * 1000; // 64비트 기준
    }

    return {
        init: init,
        resume: resume,
        startMusic: startMusic,
        stopMusic: stopMusic,
        getCurrentTime: getCurrentTime,
        getMusicDuration: getMusicDuration,
        playHit: playHit,
        playSuccess: playSuccess,
        playFail: playFail
    };
})();

