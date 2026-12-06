# AFPK Life-Cycle FinPlan — 모바일 앱 버전 (`app` 브랜치)

공모전용 재무설계 웹사이트(`main` 브랜치의 `index.html`)를 휴대폰 앱으로 옮긴 버전입니다.
원본 웹사이트 파일(`index.html`)은 건드리지 않았고, 앱은 `app/` 폴더에 따로 있습니다.

## 무엇이 달라졌나

| 항목 | 원본 웹사이트 | 앱 버전 |
|---|---|---|
| 시작 화면 | 없음 | 앱을 켤 때 소개 화면 → **내 데이터로 시작** / **가상 케이스로 체험** (저장된 값이 있으면 "이어서 진단하기") |
| 메뉴 | 상단 6개 카드 + 우측 하단 퀵 리모컨 | 휴대폰: **하단 탭바** (재무진단·위기관리·상환·투자·절세·용어·정책) / PC: 원본과 동일 |
| 입력값 | 새로고침하면 초기화 | **자동 저장**, 다음에 켜면 그대로 복원 (기기 안에만 저장) |
| 인터넷 | CDN에서 Tailwind·Chart.js·폰트 로딩 | 모든 라이브러리를 앱 안에 포함 → **오프라인 실행** |
| 설치 | 불가 | 아이폰·안드로이드 홈 화면 설치(PWA) + 안드로이드 APK |

계산 로직(4대 재무지표, 스트레스 테스트, BEP, 세액공제, 용어·정책 데이터)은 원본 그대로입니다.

## 폴더 구조

```
index.html                      원본 웹사이트 (변경 없음)
app/                            앱 화면 = PWA + 안드로이드 앱에 들어가는 파일
  index.html                    앱용 화면 (원본 + 모바일 레이아웃)
  css/app.css                   하단 탭바·안전영역(노치) 등 앱 전용 스타일
  js/app-shell.js               탭 동기화, 입력값 자동 저장/복원, 설치 안내, 서비스워커 등록
  sw.js                         오프라인 캐시 서비스워커
  manifest.webmanifest          PWA 설치 정보 (이름, 아이콘, 색상)
  vendor/                       Tailwind(빌드본), Chart.js, Font Awesome, Pretendard
  icons/                        앱 아이콘
android/                        Capacitor 안드로이드 프로젝트
assets/                         안드로이드 아이콘·스플래시 원본 이미지
.github/workflows/android-apk.yml   푸시할 때마다 APK 자동 빌드 → Releases에 업로드
.github/workflows/android-aab.yml   Play 스토어용 AAB 빌드 (Actions에서 직접 실행, 업로드 키 Secrets 필요)
store/                          Play 스토어 등록용 아이콘·그래픽 이미지·스크린샷
app/privacy.html                개인정보처리방침 (Play 등록 시 URL로 사용)
```

## 설치하기

- **안드로이드 APK**: 저장소의 **Releases**에서 가장 최근 `AFPK-FinPlan.apk`를 휴대폰으로 내려받아 설치합니다.
  처음 설치할 때 "출처를 알 수 없는 앱 설치"를 허용해야 할 수 있습니다.
  바로가기: `https://github.com/thdtmddms/20261026thdtmddms/releases/latest/download/AFPK-FinPlan.apk`
- **아이폰 / 안드로이드 PWA**: `app/` 폴더가 GitHub Pages로 배포된 주소를 열고
  - 아이폰 사파리: 공유 버튼 → **홈 화면에 추가**
  - 안드로이드 크롬: 화면 상단의 **앱 설치** 버튼 또는 메뉴 → 앱 설치

## 내용을 고칠 때

1. `app/index.html`을 수정합니다.
2. 새 Tailwind 클래스를 썼다면 CSS를 다시 만듭니다: `npm install` 후 `npm run build:css`
3. `app/sw.js`의 `CACHE_VERSION`을 하나 올립니다 (예: `afpk-finplan-v2`) — 이미 설치한 사람도 새 버전을 받게 됩니다.
4. 커밋·푸시하면 GitHub Actions가 새 APK를 자동으로 빌드해 Releases에 올립니다.

직접 빌드하려면 Node 24, JDK 21, Android SDK가 필요합니다:
`npm ci && npx cap sync android && cd android && ./gradlew assembleDebug`

> APK는 저장소에 포함된 고정 디버그 키로 서명됩니다. 데모·공모전 배포용이며, Play 스토어에 올리려면 별도의 출시용 키로 서명해야 합니다.

본 앱은 AFPK 교육과정의 재무설계 개념을 참고해 만든 비공식 교육용 시뮬레이터이며, IFPK의 공식 서비스가 아닙니다.
