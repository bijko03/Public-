# 뾰로롱 스튜디오 · Ppyororong Studio

업무와 부업에 바로 쓰는 엑셀·구글 시트·노션 템플릿을 만드는 1인 스튜디오의 공식 소개 페이지입니다.
GitHub Pages로 무료 호스팅하며, 이 저장소에는 **랜딩 페이지와 무료 배포 샘플만** 들어 있습니다.

- 사이트: https://bijko03.github.io/ppyororong-studio/
- 국내 상품 허브: https://litt.ly/ppyororong
- 글로벌 스토어: https://ppyororong.gumroad.com · https://ppyororong.etsy.com

## 구성

```
index.html                                   랜딩 페이지 (국문 + 글로벌 섹션)
assets/style.css                             스타일
assets/app.js                                스크롤 등장·헤더 상태 (없어도 동작)
tools/index.html                             무료 계산기 2종 (역마진 방지 · 외주 견적)
tools/tools.css                              계산기 화면 스타일
tools/tools.js                               계산 로직 (전부 브라우저 안에서, 전송 없음)
free/2027-monthly-budget-goal-lite-KR.xlsx   무료 배포 — 2027 월간 목표·가계부 라이트
free/excel-shortcuts-functions-10-KR.pdf     무료 배포 — 실무 단축키·필수 함수 10선 (6쪽)
```

## 무료 계산기 (`tools/`)

- 주소: https://bijko03.github.io/ppyororong-studio/tools/
- ① 역마진 방지 계산기 — 공급가·배송비·수수료·광고비·목표 마진율 → 권장 판매가·손익분기·남는 돈·역마진 경고
- ② 외주 견적 계산기 — 시간·시급·플랫폼 수수료·부가세·원천징수 → 실수령액, 목표 실수령 역산
- 요율 기본값(스마트스토어 5.95%, 플랫폼 20%, 원천징수 3.3%)은 입력칸에서 바로 바꿀 수 있습니다.
- 각 계산기 하단 CTA → 스마트스토어·크티·리틀리. 새 판매 채널을 열면 `tools/index.html`의 `.cta-links`에 추가합니다.

## 무료 파일을 다시 만들 때

```
python3 build/build_xlsx.py     # 엑셀 → site/free/*.xlsx
python3 build/verify_xlsx.py    # 수식 검증 (예시 데이터로 141개 셀 대조)
python3 build/build_pdf.py      # PDF → site/free/*.pdf
```

`build/`는 저장소 밖(작업 폴더)에 두고, 배포에는 결과물만 올립니다.

## 고치기

- 가격·상품 링크는 `index.html`의 `.cards` 안 카드에서 직접 수정합니다.
- 결제는 이 사이트에서 일어나지 않습니다. 모든 구매 링크는 외부 판매 채널로 나갑니다.
- 페이지는 정적 파일만 쓰므로 빌드 과정이 없습니다. `main` 브랜치에 올리면 1~2분 뒤 반영됩니다.

## 라이선스

- 코드·페이지: 자유롭게 참고하세요.
- 무료 배포 파일: 개인·업무용 사용 가능, 재판매·유료 재배포 금지.
- 상품 이미지·문구: © 뾰로롱 스튜디오.
