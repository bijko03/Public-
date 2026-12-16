/*
 * 알뜰픽(AlPick) 사이트 설정
 * ─────────────────────────────────────────────────────────────
 * 광고·제휴 링크는 이 파일 하나만 고치면 사이트 전체에 반영됩니다.
 * (GitHub Pages에 푸시하면 1~2분 안에 반영)
 */
window.ALPICK_CONFIG = {
  siteName: "알뜰픽",
  siteNameEn: "AlPick",
  siteUrl: "https://bijko03.github.io/ppyororong-studio/mvno-zero/",
  contactEmail: "bijko03@naver.com",
  dataUpdated: "2026-12-16",

  /* ── 1. 구글 애드센스 ─────────────────────────────────────
   * 애드센스 계정 승인 후:
   *   enabled: true
   *   client : "ca-pub-0000000000000000"
   *   slots  : 각 광고 단위 ID (비워 두면 해당 자리는 숨김)
   */
  adsense: {
    // 애드센스 계정: pub-2004702778711697 (사이트 승인 후 enabled: true로 변경)
    enabled: false,
    client: "ca-pub-2004702778711697",
    slots: {
      top: "",
      mid: "",
      bottom: ""
    }
  },

  /* ── 2. 유입 분석 (선택) ────────────────────────────────── */
  analytics: {
    ga4Id: "" // 예: "G-XXXXXXXXXX"
  },

  /* ── 3. 제휴(CPA) 링크 매핑 ───────────────────────────────
   * 링크프라이스(linkprice.com) · 애드픽(adpick.co.kr) · 쿠팡파트너스 등에서
   * 알뜰폰·유심 캠페인 승인을 받은 뒤 아래에 URL을 넣으면
   * 각 요금제의 [신청하기] 버튼이 자동으로 해당 CPA 링크로 바뀝니다.
   *
   * 우선순위: byPlan[요금제 id] > byCarrier[통신사명] > default 템플릿 > 통신사 공식 URL
   * 템플릿 치환 변수: {carrier} {name} {id} {url}
   */
  affiliate: {
    enabled: true,
    byCarrier: {
      // "모빙": "https://...링크프라이스/애드픽 추적링크...",
      // "이야기모바일": "...",
    },
    byPlan: {
      // "mobing-l-5g-100min-5gb": "https://..."
    },
    default: "",
    // 자급제폰·유심 최저가 보기 링크 (쿠팡파트너스 단축링크 등)
    // 링크프라이스 승인 완료(2026-12-16, 자동승인) — 유심사(usimsa) 최대 12.6% CPS
    usimDealUrl: "https://newtip.net/click.php?m=usimsa&a=A100711811&l=0000",
    usimDealLabel: "유심·eSIM 최저가 보기 (제휴)"
  }
};
