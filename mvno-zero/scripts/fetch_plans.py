#!/usr/bin/env python3
"""
알뜰픽 — 알뜰폰 0원·초저가 요금제 데이터 수집/빌드 스크립트

하는 일
  1. 빠꼼이(ppakkomi.com) 공개 비교 페이지(10원/10원 단기/1,000원 이하/평생 20GB 이하)에서
     실제 판매 중인 요금제 목록을 모은다.
  2. 각 요금제 상세 페이지에서 통신사·망·기술방식·데이터·통화·문자·할인가·할인기간·이후요금·
     약정·eSIM 지원·유심비·사은품·공식 신청 URL을 파싱한다.
  3. 엑셀코스피(excelkospi.ai/mvno/zero) 12월 16일 기준 0원 요금제 3건을 보강한다.
  4. 12개월/24개월 총액을 계산해 data/plans.json 으로 저장한다.

사용법
  python3 scripts/fetch_plans.py            # 수집 후 data/plans.json 저장
  python3 scripts/fetch_plans.py --offline  # .cache_src 캐시만으로 재빌드

의존성: 표준 라이브러리만 사용 (urllib, re, json)
"""
from __future__ import annotations

import argparse
import html
import json
import re
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / ".cache_src"
DATA = ROOT / "data"
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
KST = timezone(timedelta(hours=9))
TODAY = datetime.now(KST).strftime("%Y-%m-%d")

# 수집할 빠꼼이 순위 페이지와 페이지당 가져올 개수 (2년 총액이 낮은 순으로 정렬돼 있음)
RANKING_SOURCES = [
    ("10won", "https://ppakkomi.com/rankings/mvno-plans/10won", 45),
    ("10won-short", "https://ppakkomi.com/rankings/mvno-plans/10won-short", 45),
    ("1000won", "https://ppakkomi.com/rankings/mvno-plans/1000won", 45),
    ("lifetime", "https://ppakkomi.com/rankings/mvno-plans/lifetime-under-20gb", 45),
]

# 엑셀코스피 0원 요금제 페이지(정적 HTML에 상위 20개가 박혀 있음) — 0원만 별도 보강
EXCEL_ZERO_URL = "https://excelkospi.ai/mvno/zero"

# 상세 페이지에 명시되지 않은 항목 보완 (사람이 12-16 확인한 내용)
OVERRIDES = {
    "mobing-l-5g-100min-5gb": {
        "gift": "최대 7만원 혜택(12월 특가·후기 이벤트)",
        "usim_fee": "유심·eSIM 비용 공식 가입 화면 확인",
    },
    "mobing-5g-100min-5gb": {
        "gift": "최대 7만원 혜택(12월 특가·후기 이벤트)",
        "usim_fee": "유심·eSIM 비용 공식 가입 화면 확인",
    },
    "iyagi-mobile-my-way-s-200plus5gb": {
        "gift": "최대 2.5만원 혜택 + 20GB 추가 이벤트 + 3만원 포인트·상품권(추정)",
        "usim_fee": "유심·eSIM 비용 공식 가입 화면 확인",
    },
    "iyagi-mobile-5gb-200min": {
        "gift": "최대 2.5만원 혜택 + 3만원 포인트·상품권(추정)",
        "usim_fee": "유심·eSIM 비용 공식 가입 화면 확인",
    },
    "iyagi-mobile-my-way-s-100plus6gb": {
        "gift": "최대 2.5만원 혜택 + 20GB 추가 이벤트 + 3만원 포인트·상품권(추정)",
        "usim_fee": "유심·eSIM 비용 공식 가입 화면 확인",
    },
    "iyagi-mobile-6gb-100min": {
        "gift": "최대 2.5만원 혜택 + 3만원 포인트·상품권(추정)",
        "usim_fee": "유심·eSIM 비용 공식 가입 화면 확인",
    },
    "chance-mobile-chm-voice-100min-5gb-plus": {
        "gift": "유심 무료 배송",
        "usim_fee": "유심 무료 배송",
    },
    "chance-mobile-100min-4.5gb": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "chance-mobile-voice-100min-6gb": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "chance-mobile-voice-200min-5gb": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "chance-mobile-5g-100min": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "chance-mobile-5g-value-8g": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "chance-mobile-value-50min-10gb": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "eg-mobile-5g-data-10gb-plus-1-100min": {
        "gift": "후기 이벤트 쿠팡페이 1만원 + 유심비·배송비 무료",
        "usim_fee": "일반유심 무료 · NFC 7,700원 · eSIM 2,750원",
    },
    "a-mobile-standard-10gb-200min": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "freet-solid-200min-6g": {"gift": "24개월 반값 찬스 이벤트", "usim_fee": "공식 가입 화면 확인"},
    "freet-voice-basic-data-10g": {"gift": "SKB 인터넷 결합 할인 + 24개월 반값 찬스 이벤트", "usim_fee": "공식 가입 화면 확인"},
    "freet-solid-200min-15g-kt": {"gift": "12개월 월 최대 16,500원 할인 + 24개월 반값 찬스 이벤트", "usim_fee": "공식 가입 화면 확인"},
    "tplus-value-plus-10gb-350min-kt": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "tplus-5g-value-plus-15gb-350min": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "tplus-value-plus-15gb-350min-kt": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "pin-direct-speed-10gb-skt": {"gift": "웰컴 포인트 1,000P + 데이터 로밍 3일 무료 쿠폰", "usim_fee": "공식 가입 화면 확인"},
    "kg-mobile-regular-value-7gb-100min": {"gift": "24개월 내내 할인(12월까지 이벤트)", "usim_fee": "공식 가입 화면 확인"},
    "eyes-mobile-seibeu-money-usim-100min-5gb": {"gift": "없음(평생 요금)", "usim_fee": "공식 가입 화면 확인"},
    "eyes-mobile-eyes-ujeong-300min-5g": {"gift": "없음(평생 요금)", "usim_fee": "공식 가입 화면 확인"},
    "eyes-mobile-s-venti-300min-8gb": {"gift": "없음(평생 요금)", "usim_fee": "공식 가입 화면 확인"},
    "eyes-mobile-l-grande-200min-6gb": {"gift": "없음(평생 요금)", "usim_fee": "공식 가입 화면 확인"},
    "mona-mobile-5g-210min-4.5g": {"gift": "없음(평생 요금)", "usim_fee": "공식 가입 화면 확인"},
    "mona-mobile-5g-300min-6g": {"gift": "없음(평생 요금)", "usim_fee": "공식 가입 화면 확인"},
    "tplus-tipeul-value-300min-6gb-lifetime-fee": {
        "gift": "컬쳐랜드 상품권(24개월 매월 말 지급, 최대 3.6만원 상당)",
        "usim_fee": "공식 가입 화면 확인",
    },
    "tplus-tipeul-value-300min-6gb-lifetime-lgu": {
        "gift": "컬쳐랜드 상품권(24개월 매월 말 지급)",
        "usim_fee": "공식 가입 화면 확인",
    },
    "a-mobile-value-1gb-100min": {"gift": "유심사×A모바일 최대 51% 할인 이벤트(12/31까지)", "usim_fee": "공식 가입 화면 확인"},
    "toss-mobile-value-150min-1gb-lgu": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "a-mobile-ollait-2.5gb-200min": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
    "siwolmobile-lgu-plus-5g-300min-3gb-12mo": {"gift": "없음(공식 확인)", "usim_fee": "공식 가입 화면 확인"},
}

# 0원 요금제(엑셀코스피 2026-12-16 기준) — 비즈인모바일 4개월 0원 프로모션
ZERO_WON_PLANS = [
    {
        "id": "bizinm-11gb-daily2gb-3mbps-naverpay-0",
        "carrier": "비즈인모바일",
        "name": "비즈인_11GB+일2GB+3Mbps(네이버페이5천)",
        "network": "KT",
        "tech": "LTE",
        "data": "월 11GB + 매일 2GB",
        "data_after": "3Mbps로 계속",
        "data_after_speed": "3Mbps",
        "voice": "무제한",
        "sms": "무제한",
        "discount_price": 0,
        "discount_months": 4,
        "lifetime": False,
        "after_price": 34199,
        "regular_price": 65890,
        "contract": "무약정",
        "esim": "unknown",
        "usim_fee": "공식 가입 화면 확인 (일반유심 6,600원 안내)",
        "gift": "네이버페이 매월 5,000원(7개월) + 밀리의서재 24개월 무료",
        "official_url": "https://bizinm.co.kr/",
        "source_url": EXCEL_ZERO_URL,
        "source_name": "엑셀코스피 0원 요금제(2026-12-16 기준)",
        "note": "가입 후 4개월간 0원, 5개월째부터 34,199원. 프로모션 조건은 공식 가입 화면에서 확인.",
    },
    {
        "id": "bizinm-police-11gb-daily2gb-3mbps-millie-0",
        "carrier": "비즈인모바일",
        "name": "[경찰특판]비즈인 11GB+일2GB+3Mbps(밀리의서재)",
        "network": "KT",
        "tech": "LTE",
        "data": "월 11GB + 매일 2GB",
        "data_after": "3Mbps로 계속",
        "data_after_speed": "3Mbps",
        "voice": "무제한",
        "sms": "무제한",
        "discount_price": 0,
        "discount_months": 4,
        "lifetime": False,
        "after_price": 38500,
        "regular_price": None,
        "contract": "무약정",
        "esim": "unknown",
        "usim_fee": "공식 가입 화면 확인",
        "gift": "밀리의서재 무료",
        "official_url": "https://bizinm.co.kr/",
        "source_url": EXCEL_ZERO_URL,
        "source_name": "엑셀코스피 0원 요금제(2026-12-16 기준)",
        "note": "경찰·군인 등 특판 대상 여부를 공식 화면에서 확인하세요.",
    },
    {
        "id": "bizinm-special-11gb-daily2gb-3mbps-millie-0",
        "carrier": "비즈인모바일",
        "name": "[특판]비즈인 11GB+일2GB+3Mbps(밀리의서재)",
        "network": "KT",
        "tech": "LTE",
        "data": "월 11GB + 매일 2GB",
        "data_after": "3Mbps로 계속",
        "data_after_speed": "3Mbps",
        "voice": "무제한",
        "sms": "무제한",
        "discount_price": 0,
        "discount_months": 4,
        "lifetime": False,
        "after_price": 39200,
        "regular_price": None,
        "contract": "무약정",
        "esim": "unknown",
        "usim_fee": "공식 가입 화면 확인",
        "gift": "밀리의서재 무료",
        "official_url": "https://bizinm.co.kr/",
        "source_url": EXCEL_ZERO_URL,
        "source_name": "엑셀코스피 0원 요금제(2026-12-16 기준)",
        "note": "가입 후 4개월간 0원, 5개월째부터 39,200원.",
    },
]


def fetch(url: str, cache_name: str | None = None, offline: bool = False) -> str:
    """URL을 가져와 텍스트로 반환. cache_name이 있으면 .cache_src에 저장/재사용."""
    CACHE.mkdir(parents=True, exist_ok=True)
    if cache_name:
        p = CACHE / cache_name
        if offline and p.exists():
            return p.read_text(encoding="utf-8", errors="ignore")
        if p.exists() and not offline:
            # 당일 캐시가 있으면 재사용 (같은 날 여러 번 실행해도 사이트에 부담을 주지 않음)
            age = time.time() - p.stat().st_mtime
            if age < 60 * 60 * 6:
                return p.read_text(encoding="utf-8", errors="ignore")
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ko-KR,ko;q=0.9"})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            body = r.read().decode("utf-8", errors="ignore")
    except (urllib.error.URLError, TimeoutError) as e:
        if cache_name and (CACHE / cache_name).exists():
            print(f"  ! 수집 실패({e}) → 캐시 사용: {cache_name}", file=sys.stderr)
            return (CACHE / cache_name).read_text(encoding="utf-8", errors="ignore")
        raise
    if cache_name:
        (CACHE / cache_name).write_text(body, encoding="utf-8")
    return body


def resolve_go(url: str, offline: bool = False) -> str:
    """빠꼼이 /go/ 링크의 302 Location(통신사 공식 가입 URL)을 꺼낸다."""
    cache_name = "go_" + re.sub(r"[^a-zA-Z0-9]+", "_", url.split("/go/")[-1]) + ".txt"
    p = CACHE / cache_name
    if offline and p.exists():
        return p.read_text(encoding="utf-8").strip()
    if p.exists() and time.time() - p.stat().st_mtime < 60 * 60 * 6:
        return p.read_text(encoding="utf-8").strip()
    req = urllib.request.Request("https://ppakkomi.com" + url, headers={"User-Agent": UA})
    try:
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *a, **k):
                return None
        opener = urllib.request.build_opener(NoRedirect)
        try:
            opener.open(req, timeout=20)
            loc = ""
        except urllib.error.HTTPError as he:
            loc = he.headers.get("Location", "") if he.code in (301, 302, 303, 307, 308) else ""
    except Exception:
        loc = ""
    if loc:
        p.write_text(loc, encoding="utf-8")
    return loc


def strip_text(h: str) -> str:
    h = re.sub(r"<script.*?</script>|<style.*?</style>", "", h, flags=re.S)
    t = html.unescape(re.sub(r"<[^>]+>", "\n", h))
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t\u00a0]+", " ", t))


def pick(lines: list[str], label: str) -> str:
    for i, x in enumerate(lines):
        if x.strip() == label and i + 1 < len(lines):
            return lines[i + 1].strip()
    return ""


def to_int(s: str) -> int | None:
    m = re.search(r"[\d,]+", s or "")
    return int(m.group(0).replace(",", "")) if m else None


def parse_detail(h: str, slug: str, source_url: str) -> dict | None:
    L = [x.strip() for x in strip_text(h).split("\n") if x.strip()]
    txt = "\n".join(L)

    # 상단 요금 블록: "N개월간 월 X원" 또는 "월 요금 월 X원"
    disc_months, disc_price, after_price = None, None, None
    m = re.search(r"(\d+)개월간\s*\n?\s*월\s*\n?\s*([\d,]+)\s*\n?\s*원", txt)
    if m:
        disc_months = int(m.group(1))
        disc_price = int(m.group(2).replace(",", ""))
    m = re.search(r"(\d+)개월째부터\s*\n?\s*월\s*\n?\s*([\d,]+)\s*\n?\s*원", txt)
    if m:
        after_price = int(m.group(2).replace(",", ""))
    lifetime = False
    if disc_price is None:
        m = re.search(r"월 요금\s*\n월\s*\n?\s*([\d,]+)\s*\n?\s*원", txt)
        if not m:
            return None
        disc_price = int(m.group(1).replace(",", ""))
        lifetime = "평생 할인으로 표시한 요금" in txt or after_price is None
    if lifetime:
        after_price = disc_price
        disc_months = None

    m = re.search(r"2년 총 요금\n([\d,]+)\n원", txt)
    total24 = int(m.group(1).replace(",", "")) if m else None
    if total24 is None:
        if lifetime:
            total24 = disc_price * 24
        else:
            total24 = disc_price * disc_months + after_price * (24 - disc_months)

    # 제목/통신사/요금제명: <title> 예 "모빙 [L] 5G 100분5GB 요금제 · LGU+망 · 빠꼼이"
    m = re.search(r"<title>([^<]+)</title>", h)
    title = html.unescape(m.group(1)).replace("\u200b", "") if m else ""
    head = title.split(" 요금제 ·")[0].strip()
    carrier, name = "", head
    for sep in (" ",):
        if sep in head:
            carrier, name = head.split(sep, 1)
            break
    name = name.replace("\u200b", "").strip()
    if not carrier:
        carrier = ""

    # 기본 정보 블록
    try:
        i = L.index("기본 정보")
        blk = L[i + 1:i + 45]
    except ValueError:
        blk = []
    data = pick(blk, "데이터")
    data_after = pick(blk, "다 쓰면")
    voice = pick(blk, "통화")
    sms = pick(blk, "문자")
    net_raw = pick(blk, "망")
    tech = pick(blk, "5G·LTE")
    contract = pick(blk, "약정") or "없음"

    network = "LGU+" if "LGU" in net_raw or "LG U+" in net_raw else ("SKT" if "SKT" in net_raw else ("KT" if "KT" in net_raw else net_raw))
    if not tech:
        tech = "5G" if "· 5G" in title or "5G ·" in title else "LTE"

    # eSIM 지원 여부: '지원 서비스' 블록에 eSIM 돼요가 있으면 yes, 블록이 있는데 없으면 no, 블록 자체가 없으면 unknown
    esim = "unknown"
    try:
        j = L.index("지원 서비스")
        esim_blk = L[j + 1:j + 12]
        if "eSIM" in esim_blk:
            esim = "yes" if "돼요" in esim_blk else "no"
        else:
            esim = "no"
    except ValueError:
        esim = "unknown"

    # 유심비
    m = re.search(r"유심비\n([^\n]+)", txt)
    usim_fee = m.group(1).strip() if m else "공식 가입 화면 확인"

    # 정상가
    m = re.search(r"정상가\n월 ([\d,]+)원", txt)
    normal_price = int(m.group(1).replace(",", "")) if m else None

    # 공식 신청 URL: 상세 우측 rail의 CTA(/go/p/mobile/...)를 따라간다
    official_url = ""
    m = re.search(r'<a[^>]+href="(/go/p/mobile/[^"]+)"[^>]*data-track-section="detail_rail"', h)
    if not m:
        m = re.search(r'<a[^>]+class="btn cta"[^>]+href="(/go/p/mobile/[^"]+)"', h)
    go = m.group(1) if m else ""
    if go:
        official_url = resolve_go(go)
        time.sleep(0.25)

    # 혜택(사은품) 블록 요약
    gift = "없음(공식 확인)"
    try:
        k = txt.index("이 요금제로 받는 혜택")
        e = min([x for x in [txt.find("할인 더 받는 법", k), txt.find("이 요금제에 쓸 수 있는 카드", k), txt.find("꼭 확인하세요", k)] if x > 0] or [k + 500])
        seg = txt[k:e]
        lines = [x.strip() for x in seg.split("\n") if x.strip()][1:12]
        # 숫자/상태 문구를 제외한 첫 설명 두 줄을 요약으로
        cand = [x for x in lines if not re.match(r"^(이 요금제로 받는 혜택|\d+|\+?[\d,]+원|혜택|상시|D-\d+|,|\d+월 \d+일 ~ .*|빠꼼이 추정 가치.*)$", x)]
        cand = [x.strip(" ·/") for x in cand if x.strip(" ·/")]
        gift = " / ".join(cand[:3])[:160] if cand else gift
    except ValueError:
        pass

    # 주의 조건(3개월 내 최소 사용량 등) 한 줄
    note = ""
    m = re.search(r"(가입 후 90일 안에 [^\n]+|가입 월로부터 [^\n]+미만 사용 회선은 [^\n]+|가입 후 90일 이내에 [^\n]+)", txt)
    if m:
        note = m.group(1).strip()

    # 12개월/24개월 총액
    if lifetime:
        total12 = disc_price * 12
    else:
        total12 = disc_price * min(disc_months, 12) + after_price * max(0, 12 - disc_months)
        total24 = disc_price * disc_months + after_price * (24 - disc_months)

    speed = ""
    m = re.search(r"(\d+)\s?(Mbps)", data_after)
    if m:
        speed = m.group(0).replace(" ", "")

    slug_clean = re.sub(r"[^a-z0-9-]+", "-", slug.split("/phone-plans/")[-1].replace("/", "-")).strip("-")
    return {
        "id": slug_clean,
        "carrier": carrier,
        "name": name,
        "network": network,
        "tech": tech,
        "data": data,
        "data_after": data_after,
        "data_after_speed": speed or None,
        "voice": voice,
        "sms": sms,
        "discount_price": disc_price,
        "discount_months": disc_months,
        "lifetime": lifetime,
        "after_price": after_price,
        "regular_price": normal_price,
        "total_12": total12,
        "total_24": total24,
        "contract": "무약정" if contract.strip() == "없음" else contract,
        "esim": esim,
        "usim_fee": usim_fee,
        "gift": gift,
        "official_url": official_url or ("https://ppakkomi.com" + go if go else source_url),
        "source_url": source_url,
        "source_name": "빠꼼이 (통신사 공식 홈페이지 수집)",
        "verified_at": TODAY,
        "note": note,
    }


def parse_ranking_links(h: str) -> list[str]:
    """순위 페이지에서 요금제 상세 링크를 등장 순서대로 중복 없이 꺼낸다."""
    out, seen = [], set()
    for m in re.finditer(r'href="(/phone-plans/[^"/]+/[^"#?]+)"', h):
        u = m.group(1)
        if u not in seen:
            seen.add(u)
            out.append(u)
    return out


def build(offline: bool = False) -> dict:
    plans: list[dict] = []
    seen_ids: set[str] = set()

    for key, url, limit in RANKING_SOURCES:
        print(f"[{key}] {url}")
        page = fetch(url, f"rank_{key}.html", offline)
        links = parse_ranking_links(page)[:limit]
        print(f"  → {len(links)}개 요금제 상세 수집")
        for link in links:
            src_url = "https://ppakkomi.com" + link
            cache_name = "detail_" + re.sub(r"[^a-zA-Z0-9]+", "_", link.strip("/")) + ".html"
            try:
                h = fetch(src_url, cache_name, offline)
            except Exception as e:
                print(f"  ! 상세 수집 실패 {link}: {e}", file=sys.stderr)
                continue
            p = parse_detail(h, link, src_url)
            if not p:
                continue
            if p["id"] in seen_ids:
                continue
            seen_ids.add(p["id"])
            plans.append(p)
            time.sleep(0.25)

    for z in ZERO_WON_PLANS:
        if z["id"] in seen_ids:
            continue
        z = dict(z)
        z.setdefault("total_12", z["discount_price"] * min(z["discount_months"], 12) + z["after_price"] * max(0, 12 - z["discount_months"]))
        z.setdefault("total_24", z["discount_price"] * z["discount_months"] + z["after_price"] * (24 - z["discount_months"]))
        z.setdefault("verified_at", TODAY)
        z.setdefault("data_after_speed", "3Mbps")
        plans.append(z)
        seen_ids.add(z["id"])

    # 범위 필터: 월 1,000원 이하 할인 요금제 + 평생 5,000원 이하 요금제
    def in_scope(x):
        price = x.get("discount_price")
        if price is None:
            return False
        if x.get("lifetime"):
            return price <= 5000
        return price <= 1000
    plans = [p for p in plans if in_scope(p) and p.get("total_24")]

    # 같은 요금제가 다른 가입 경로(U+ 알뜰폰 파트너스 등)로 중복 수집된 것은 하나만 남긴다
    def norm_name(s):
        return re.sub(r"[^가-힣A-Za-z0-9]", "", s or "").lower()
    best = {}
    for p in plans:
        key = (p["carrier"], norm_name(p["name"]), p.get("discount_price"), p.get("discount_months"), p.get("after_price"))
        prev = best.get(key)
        if prev is None:
            best[key] = p
        else:
            # 통신사 공식 도메인 직접 링크를 우선 (U+ 파트너스 링크보다)
            if "uplusmvno.com" in (prev.get("official_url") or "") and "uplusmvno.com" not in (p.get("official_url") or ""):
                best[key] = p
    plans = list(best.values())

    # 이름/통신사 표기 정리
    cleaned = []
    for p in plans:
        p["name"] = re.sub(r"\s*가입\s*전\s*유의사항.*$", "", p["name"]).strip()
        if p["carrier"] == "핀다이렉트e":
            p["carrier"] = "핀다이렉트"
            p["name"] = "e " + p["name"]
        if not p["carrier"]:
            # 통신사명을 제목에서 못 뽑은 중복 항목(예: well=위너스텔)은 제외
            continue
        cleaned.append(p)
    plans = cleaned

    # 사은품 문구에서 수집 잔여물(마감 표시 등) 정리
    for p in plans:
        parts = [x.strip(" /·,") for x in (p.get("gift") or "").split(" / ")]
        parts = [x for x in parts if x and "마감" not in x and x not in ("혜택", ",", "상시")]
        p["gift"] = " / ".join(dict.fromkeys(parts))[:200] or "없음(공식 확인)"
        # 비율이 너무 큰 경우 배지 문구는 프론트에서 처리

    # 보완 정보 적용
    for p in plans:
        ov = OVERRIDES.get(p["id"], {})
        for k, v in ov.items():
            p[k] = v
        if p.get("esim") == "unknown" and p["carrier"] in ("토스모바일",):
            p["esim"] = "yes"

    # 2년 총액 → 1년 총액 → 월 요금 순 정렬
    plans.sort(key=lambda x: (x.get("total_24") or 10**9, x.get("total_12") or 10**9, x.get("discount_price") or 10**9))

    meta = {
        "generated_at": datetime.now(KST).isoformat(timespec="seconds"),
        "verified_at": TODAY,
        "total_plans": len(plans),
        "sources": [
            "https://ppakkomi.com/rankings/mvno-plans/10won",
            "https://ppakkomi.com/rankings/mvno-plans/10won-short",
            "https://ppakkomi.com/rankings/mvno-plans/1000won",
            "https://ppakkomi.com/rankings/mvno-plans/lifetime-under-20gb",
            "https://excelkospi.ai/mvno/zero",
        ],
        "note": "요금은 통신사 사정에 따라 수시로 바뀝니다. 가입 전 통신사 공식 가입 화면에서 최종 확인하세요.",
    }
    DATA.mkdir(parents=True, exist_ok=True)
    payload = {"meta": meta, "plans": plans}
    (DATA / "plans.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1), encoding="utf-8")
    # GitHub Pages/로컬 file:// 어디서든 바로 읽히도록 JS 래퍼도 함께 생성
    (DATA / "plans.js").write_text(
        "/* 자동 생성 파일 — scripts/fetch_plans.py 로 갱신 */\nwindow.ALPICK_PLANS = "
        + json.dumps(payload, ensure_ascii=False) + ";\n",
        encoding="utf-8",
    )
    print(f"저장 완료: {DATA / 'plans.json'} · {DATA / 'plans.js'} ({len(plans)}개)")
    return {"meta": meta, "plans": plans}


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description="알뜰픽 요금제 데이터 수집/빌드")
    ap.add_argument("--offline", action="store_true", help="캐시(.cache_src)만 사용")
    args = ap.parse_args()
    build(offline=args.offline)
