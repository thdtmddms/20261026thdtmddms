/* =========================================================
   AFPK FinPlan 앱 셸
   1) 하단 탭바 ↔ 단계 전환 동기화
   2) 입력값 자동 저장 · 다음 실행 때 복원 (이 기기 안에만 저장)
   3) 앱 설치 안내 (안드로이드 설치 버튼 / 아이폰 홈 화면 추가 안내)
   4) 오프라인 실행용 서비스워커 등록
   ========================================================= */
(function () {
    'use strict';

    var STORAGE_KEY = 'afpk-finplan:state:v1';
    var IOS_HINT_KEY = 'afpk-finplan:ios-hint-closed';
    var isNativeApp = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    var restoring = true; // 첫 화면 구성 중에는 저장하지 않음
    var saveTimer = null;

    // ---------- 안전한 localStorage ----------
    function storageGet(key) {
        try { return window.localStorage.getItem(key); } catch (e) { return null; }
    }
    function storageSet(key, value) {
        try { window.localStorage.setItem(key, value); } catch (e) { /* 저장 불가 환경은 무시 */ }
    }

    // ---------- 1) 탭바 동기화 ----------
    function syncTabbar(stepIndex) {
        for (var i = 0; i < 6; i++) {
            var btn = document.getElementById('tab-btn-' + i);
            if (!btn) continue;
            if (i === stepIndex) {
                btn.classList.add('active');
                btn.setAttribute('aria-current', 'page');
            } else {
                btn.classList.remove('active');
                btn.removeAttribute('aria-current');
            }
        }
    }

    function isMobileLayout() {
        return window.matchMedia && window.matchMedia('(max-width: 1023.98px)').matches;
    }

    var originalGoStep = window.goStep;
    if (typeof originalGoStep === 'function') {
        window.goStep = function (stepIndex) {
            var changed = window.currentStep !== stepIndex;
            originalGoStep(stepIndex);
            syncTabbar(stepIndex);
            // 모바일에서 다른 단계로 이동하면 화면 맨 위부터 보여주기
            if (isMobileLayout() && (changed || window.scrollY > 0)) {
                window.scrollTo(0, 0);
            }
            scheduleSave();
        };
    }

    // ---------- 2) 입력값 자동 저장 ----------
    function getFields() {
        return document.querySelectorAll('main input[id], main select[id], main textarea[id]');
    }

    function collectState() {
        var values = {};
        Array.prototype.forEach.call(getFields(), function (el) {
            if (el.type === 'checkbox' || el.type === 'radio') values[el.id] = !!el.checked;
            else values[el.id] = el.value;
        });
        var activePreset = document.querySelector('.preset-btn.active');
        var profile = document.getElementById('active-profile-name');
        return {
            savedAt: Date.now(),
            step: typeof window.currentStep === 'number' ? window.currentStep : 0,
            preset: activePreset ? activePreset.id : 'btn-preset-custom',
            profileName: profile ? profile.innerText : '',
            values: values
        };
    }

    function saveNow() {
        if (restoring) return;
        storageSet(STORAGE_KEY, JSON.stringify(collectState()));
    }

    function scheduleSave() {
        if (restoring) return;
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(saveNow, 300);
    }

    document.addEventListener('input', scheduleSave, true);
    document.addEventListener('change', scheduleSave, true);
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') saveNow();
    });

    // 앱을 켤 때마다 '초기값으로 재설정' 알림이 뜨지 않도록, 첫 화면 구성 중에는 알림을 숨김
    var originalToast = window.showActionToast;
    if (typeof originalToast === 'function') {
        window.showActionToast = function (msg, targetBoxId) {
            if (restoring) return;
            originalToast(msg, targetBoxId);
        };
    }

    // 프리셋(직접 입력 초기화 / 공모전 케이스)을 불러오면 그 상태를 바로 저장
    var originalLoadPreset = window.loadPreset;
    if (typeof originalLoadPreset === 'function') {
        window.loadPreset = function (type) {
            originalLoadPreset(type);
            scheduleSave();
        };
    }

    function call(fnName) {
        var args = Array.prototype.slice.call(arguments, 1);
        try {
            if (typeof window[fnName] === 'function') window[fnName].apply(window, args);
        } catch (err) {
            console.error('[FinPlan] ' + fnName + ' 실행 오류', err);
        }
    }

    function restoreState() {
        var raw = storageGet(STORAGE_KEY);
        if (!raw) return false;
        var state;
        try { state = JSON.parse(raw); } catch (e) { return false; }
        if (!state || !state.values) return false;

        var values = state.values;
        Object.keys(values).forEach(function (id) {
            var el = document.getElementById(id);
            if (!el) return;
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = !!values[id];
            else el.value = values[id];
        });

        // 입력값에 따라 보였다/숨겨지는 영역 맞추기
        var hh = document.getElementById('t1-household-type');
        var customBox = document.getElementById('t1-custom-hh-box');
        if (hh && customBox) customBox.style.display = hh.value === 'custom_hh' ? 'block' : 'none';

        call('toggleSpouseInput');

        // 포트폴리오 설명 갱신 (사용자가 직접 바꾼 수익률은 그대로 유지)
        var rateInput = document.getElementById('t3-inv-rate');
        var savedRate = rateInput ? rateInput.value : null;
        call('applyPortfolioPreset', true);
        if (rateInput && savedRate !== null && savedRate !== '') rateInput.value = savedRate;

        var cut = document.getElementById('t2-expense-cut');
        var cutLabel = document.getElementById('t2-cut-label');
        if (cut && cutLabel) cutLabel.innerText = '월 ' + cut.value + '만 원 절감';

        if (state.preset) call('highlightPresetButton', state.preset);
        var profile = document.getElementById('active-profile-name');
        if (profile && state.profileName) profile.innerText = state.profileName;

        call('calculateHealth', false);
        call('calculateStress', false);
        call('calculateBEP', false);
        call('calculateTax', false);

        var step = parseInt(state.step, 10);
        window.goStep(step >= 0 && step <= 5 ? step : 0);
        return true;
    }

    // 원본 스크립트는 window에 DOMContentLoaded(초기값 세팅)를 걸어 둠.
    // 같은 window에 나중에 등록해야 초기값 세팅이 끝난 뒤 복원이 실행됨.
    function onReady() {
        var restored = false;
        try {
            restored = restoreState();
        } catch (err) {
            console.error('[FinPlan] 저장된 입력값 복원 실패', err);
        }
        // 홈 화면 바로가기(#step-1 ~ #step-6)로 열면 해당 단계로 이동
        var hashMatch = /^#step-([1-6])$/.exec(window.location.hash || '');
        if (hashMatch) window.goStep(parseInt(hashMatch[1], 10) - 1);

        restoring = false;
        if (!restored) syncTabbar(window.currentStep || 0);

        var startOpen = setupStartScreen(restored);
        if (restored && !startOpen) {
            call('showActionToast', '이전에 입력한 재무 데이터를 불러왔어요.', null);
        }
        setupInstallUI();
        setupNativeBars();
    }

    // ---------- 시작 화면 ----------
    var STARTED_KEY = 'afpk-finplan:started';

    function setupStartScreen(hasSavedData) {
        var screen = document.getElementById('start-screen');
        var root = document.documentElement;
        if (!screen || !root.classList.contains('start-open')) return false;

        if (hasSavedData) {
            var label = document.getElementById('start-btn-main-label');
            var note = document.getElementById('start-saved-note');
            if (label) label.textContent = '이어서 진단하기';
            if (note) note.style.display = 'block';
        }

        function closeStart(afterClose) {
            if (screen.classList.contains('is-leaving')) return;
            try { window.sessionStorage.setItem(STARTED_KEY, '1'); } catch (e) { /* 무시 */ }
            screen.classList.add('is-leaving');
            setTimeout(function () {
                root.classList.remove('start-open');
                root.classList.add('skip-start');
                screen.classList.remove('is-leaving');
                if (afterClose) afterClose();
            }, 400);
        }

        var mainBtn = document.getElementById('start-btn-main');
        if (mainBtn) {
            mainBtn.addEventListener('click', function () {
                closeStart(function () {
                    if (hasSavedData) call('showActionToast', '지난번 입력한 데이터로 이어서 진단해요.', null);
                });
            });
        }

        // 가상 케이스(30대 맞벌이 신혼부부) 데이터를 전체 단계에 채우고 STEP 01부터 시작
        var caseBtn = document.getElementById('start-btn-case');
        if (caseBtn) {
            caseBtn.addEventListener('click', function () {
                closeStart(function () {
                    call('loadPreset', 'case2');
                    window.goStep(0);
                });
            });
        }
        return true;
    }

    if (document.readyState === 'loading') {
        window.addEventListener('DOMContentLoaded', onReady);
    } else {
        onReady();
    }

    // ---------- 3) 설치 안내 ----------
    var deferredInstallPrompt = null;

    function isStandalone() {
        return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
            window.navigator.standalone === true;
    }

    window.addEventListener('beforeinstallprompt', function (e) {
        if (isNativeApp) return;
        e.preventDefault();
        deferredInstallPrompt = e;
        var btn = document.getElementById('app-install-btn');
        if (btn) btn.style.display = 'inline-flex';
    });

    window.addEventListener('appinstalled', function () {
        deferredInstallPrompt = null;
        var btn = document.getElementById('app-install-btn');
        if (btn) btn.style.display = 'none';
        call('showActionToast', '홈 화면에 FinPlan 앱이 설치되었어요.', null);
    });

    function setupInstallUI() {
        var btn = document.getElementById('app-install-btn');
        if (btn) {
            btn.addEventListener('click', function () {
                if (!deferredInstallPrompt) return;
                deferredInstallPrompt.prompt();
                deferredInstallPrompt.userChoice.then(function () {
                    deferredInstallPrompt = null;
                    btn.style.display = 'none';
                });
            });
        }

        // 아이폰·아이패드 사파리에서는 설치 버튼이 없으므로 안내 카드 표시
        var ua = window.navigator.userAgent || '';
        var isIOS = /iPad|iPhone|iPod/.test(ua) || (ua.indexOf('Macintosh') > -1 && 'ontouchend' in document);
        var hint = document.getElementById('ios-install-hint');
        if (hint && isIOS && !isStandalone() && !isNativeApp && !storageGet(IOS_HINT_KEY)) {
            setTimeout(function () { hint.style.display = 'block'; }, 1200);
            var close = document.getElementById('ios-install-close');
            if (close) {
                close.addEventListener('click', function () {
                    hint.style.display = 'none';
                    storageSet(IOS_HINT_KEY, '1');
                });
            }
        }
    }

    // 안드로이드 앱: 상단(네이비)은 밝은 아이콘, 하단(흰 탭바)은 어두운 아이콘
    function setupNativeBars() {
        if (!isNativeApp) return;
        try {
            var bars = window.Capacitor.Plugins && window.Capacitor.Plugins.SystemBars;
            if (!bars || !bars.setStyle) return;
            bars.setStyle({ style: 'DARK', bar: 'StatusBar' });
            bars.setStyle({ style: 'LIGHT', bar: 'NavigationBar' });
        } catch (e) { /* 지원하지 않는 기기는 무시 */ }
    }

    // ---------- 4) 서비스워커 (웹/PWA에서만) ----------
    if (!isNativeApp && 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function (err) {
                console.warn('[FinPlan] 서비스워커 등록 실패', err);
            });
        });
    }
})();
