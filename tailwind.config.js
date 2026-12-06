/** cdn.tailwindcss.com(v3) 기본 설정과 동일하게, 앱 화면에서 쓰는 클래스만 정적 CSS로 빌드합니다. */
module.exports = {
  content: ['./app/index.html', './app/js/**/*.js'],
  theme: { extend: {} },
  plugins: [],
};
