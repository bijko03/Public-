# 알뜰픽(AlPick) — 알뜰폰 0원·초저가 요금제 비교 사이트

- 라이브: https://bijko03.github.io/ppyororong-studio/mvno-zero/
- 저장소: https://github.com/bijko03/mvno-zero
- 정적 사이트(GitHub Pages) · 프레임워크 없음(HTML/CSS/Vanilla JS)

## 폴더 구조

```
index.html          메인: 필터·정렬·요금제 카드·24개월 계산기·가이드 요약·FAQ
guide.html          알뜰폰 0원·10원 요금제 완전 정리 (SEO·애드센스 승인용 롱폼 가이드)
about.html          사이트 소개 및 문의
privacy.html        개인정보처리방침 (AdSense 필수)
terms.html          이용약관
404.html            오류 페이지
config.js           ★ 광고(애드센스)·제휴(CPA) 링크 설정 파일
assets/styles.css   스타일
assets/app.js       비교·필터·정렬·계산기·캘린더(.ics)·광고 슬롯 로직
assets/og-image.svg Open Graph 이미지
data/plans.json     수집된 요금제 데이터 (JSON)
data/plans.js       같은 데이터의 JS 래퍼 (file:// 및 즉시 렌더용)
scripts/fetch_plans.py  데이터 수집·빌드 스크립트
robots.txt · sitemap.xml
```

## 데이터 갱신 (매일)

```bash
python3 scripts/fetch_plans.py
# 표준 라이브러리만 사용. 6시간 캐시(.cache_src)를 두어 같은 날 재실행 시 사이트 부담을 줄임
git add data/plans.json data/plans.js && git commit -m "data: refresh plans $(date +%F)" && git push
```

- 수집 범위: 월 1,000원 이하 할인 요금제 + 평생할인 5,000원 이하 요금제 + 0원 요금제(별도 보강)
- 출처: 통신사 공식 홈페이지를 매일 수집·공개하는 빠꼼이(ppakkomi.com) 비교 페이지, 엑셀코스피 0원 요금제 페이지
- 각 요금제 레코드 필드: `carrier`, `name`, `network`(SKT/KT/LGU+), `tech`(LTE/5G), `data`, `data_after`,
  `voice`, `sms`, `discount_price`, `discount_months`, `lifetime`, `after_price`, `regular_price`,
  `total_12`, `total_24`, `contract`, `esim`(yes/no/unknown), `usim_fee`, `gift`, `official_url`,
  `source_url`, `source_name`, `verified_at`, `note`

## 수익화 설정

### 1) 구글 애드센스
1. 애드센스 계정에서 사이트 `https://bijko03.github.io/ppyororong-studio/mvno-zero/` 를 추가·승인 요청
2. 승인 후 `config.js` 에서 `adsense.enabled = true`, `client = "ca-pub-..."`, `slots.top/mid/bottom` 에 광고 단위 ID 입력
3. `index.html` 의 `#ad-top`, `#ad-mid`, `#ad-bottom` 슬롯에 자동 삽입됨

### 2) 제휴(CPA) 링크
- 링크프라이스·애드픽·쿠팡파트너스에서 알뜰폰/유심 캠페인 승인을 받은 뒤 `config.js` 의
  `affiliate.byCarrier`(통신사명), `affiliate.byPlan`(요금제 id), `affiliate.default`(템플릿)에 입력
- [신청하기] 버튼이 자동으로 해당 제휴 링크로 바뀌고 `rel="sponsored nofollow noopener"` 가 적용됨
- `affiliate.usimDealUrl` 을 넣으면 “자급제폰·유심 최저가 보기” 버튼이 나타남

우선순위: `byPlan[id]` → `byCarrier[통신사명]` → `default` 템플릿(`{carrier}`, `{name}`, `{id}`, `{url}` 치환) → 통신사 공식 URL
