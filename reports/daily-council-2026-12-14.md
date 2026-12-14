# [랜드 인사이트 일일 운영회의] 2026-12-14 점수 신뢰도 실전 감사 보고서

- **회의 일시**: 2026-12-14 (테스트 실행)
- **참여 에이전트**: `location-gis-specialist`, `market-supply-specialist`, `applyhome-industry-specialist`, `auction-valuation-specialist`, `policy-sentiment-specialist`, `finance-scoring-director`

---

## 1. 오늘 회의 핵심 지적 사항 (실제 코드·데이터 근거)

1. **비아파트 유형에 아파트 청약홈 점수 오적용 및 무순위 중복 감점** (`applyhome`, `policy`)
   - `analyze-region/route.ts`에서 토지·공장·데이터센터 등 비아파트 유형에도 아파트 청약홈 `histAdj`·`regionalPulse`가 가감되고 있었음.
   - `liveMarketCalibration.ts`와 `deterministicScoring.ts` 양쪽에서 `remndrCount >= 5`로 `-1점`씩 이중 감점되고 있었음.
2. **국토부 실거래가 표본 절단(120 vs 60) 및 산단공 지명 훼손 정규식** (`market`, `applyhome`)
   - `publicDataApi.ts`에서 올해 `120건`, 전년 동월 `60건` 상한에 `<totalCount>` 미사용으로 월 120건 이상 시군구가 무조건 `+100% 급증` 처리되어 가짜 `+2점` 가점이 부여되고 있었음.
   - `futureIndicatorsApi.ts` L173에서 `시|군|구` 전역 제거 정규식으로 `구리시`→`리`, `대구`→`대` 등 지명이 훼손되고 있었음.
3. **브이월드 3.2초 단일 타임아웃 탈락 및 NIMBY 12건 절삭·이중 가감점** (`location-gis`)
   - `fetchVWorldLandSnapshot` 전체가 3.2초 타임아웃에 걸리면 용도지역·그린벨트·공시지가 감점이 통째로 증발하며, 도심권에서는 선호시설 12건에 밀려 반경 700m 변전소·소각장 감점이 탈락할 수 있음.
4. **온비드 공매 유형 무차별 혼합 & 법원 경매 이중 반영** (`auction`)
   - `fetchOnbidAuctionBenchmark`가 `propertyType`을 받지 않아 아파트 분석 시에도 지분·도로·임야 공매와 시·군·구 폴백 표본이 점수에 섞임.
5. **시뮬레이션·타임라인 4대 영역 불일치 & 브릿지론 LTV 토지비 미분리** (`finance`)
   - `simulateScores` 보정치가 `totalScore`만 바꾸고 4대 영역과 `forecast5Y`/`forecast10Y`를 갱신하지 않아 +6개월 시점에서 차트가 급락 단절됨.
   - `bridge_only`/`dc_bridge`/`land_bridge`가 토지비가 아닌 `(토지비+건축비)` 기준으로 LTV 대출액과 이자를 계산함.
6. **광역시 자치구 미분리(`서울 강남구` = `서울 도봉구`) & 건축HUB/KOSIS 과잉경고 남발** (`applyhome`, `market`)
   - `historicalRegionStats.json`이 광역시를 단일 키로 묶어 자치구별 차별화가 안 되며, 건축HUB 누적 건수(>=450)와 KOSIS 시·도 합계 폴백 시 시군구 기준(>=2000)으로 `-2점` 감점이 남발됨.

---

## 2. 이번 회의에서 직접 수정·검증 완료한 내역

아래 4건은 코드 수정 후 `npx tsc --noEmit && npm run lint && npx next build` 통과(에러 0건)까지 검증 완료했습니다.

1. **비아파트 청약홈 가감점 오적용 차단**: `src/app/api/analyze-region/route.ts` (`isAptType` 가드 추가)
2. **무순위 잔여세대(`remndrCount >= 5`) 중복 감점 제거**: `src/lib/deterministicScoring.ts`
3. **산단공 공장 조회 지명 훼손 정규식 수정**: `src/lib/futureIndicatorsApi.ts` (끝 접미사만 제거)
4. **국토부 실거래가 `<totalCount>` 파싱 및 올해/전년 `numOfRows=120` 통일**: `src/lib/publicDataApi.ts`

---

## 3. 안티그래비티 적용용 후속 개선 프롬프트 (복사·붙여넣기용)

아래 프롬프트를 안티그래비티 채팅창에 그대로 붙여넣으면 나머지 중대 개선 사항을 바로 반영할 수 있습니다.

```text
랜드 인사이트 운영회의에서 도출된 아래 4가지 구조 개선 사항을 순서대로 수정하고 npx tsc --noEmit && npm run lint && npx next build로 검증해 줘.

1. [입지·NIMBY 정밀화]
   - src/app/api/analyze-region/route.ts에서 fetchVWorldLandSnapshot 타임아웃을 5500ms 이상으로 여유 있게 조정하고, lotAddress가 없는 읍면동 광역 검색일 때는 단일 임의 필지 공시지가 배수 채점을 건너뛰게 해줘.
   - src/lib/vworldApi.ts의 searchNearbyFacilities에서 선호시설과 기피시설(NIMBY)을 분리 수집해 선호시설 12건 때문에 기피시설 감점이 절삭되지 않게 하고, evaluateNearbyInfrastructureDelta와 AI 프롬프트 간 locationInfra 이중 가감점을 제거해 서버 후처리 단일 채점으로 통일해 줘.

2. [온비드 공매 유형 필터링 및 추천·수급 연동]
   - src/lib/onbidAuctionApi.ts의 fetchOnbidAuctionBenchmark에 propertyType을 전달해 지분·도로·구거·특수물건을 걸러내고, 읍면동 표본 3건 미만 또는 시·군·구 폴백 시에는 참고 표시만 하고 점수 가감점(±2점)에서는 제외해 줘.
   - src/lib/publicDataApi.ts에서 includeTenYearHistory=false 경로(recommend-sites)에서도 jeonseRatioPercent와 tradeVolumeChangePercent를 반환하게 하고, commercial 유형의 연면적 평당가와 토지 공시지가의 잘못된 직접 나눗셈 비교를 분리해 줘.
   - src/lib/futureIndicatorsApi.ts에서 KOSIS 시·도 합계('계') 폴백 시 시군구 미분양 임계치(>=2000) 감점을 적용하지 않도록 보완해 줘.

3. [시뮬레이션·타임라인·사업수지 정합성]
   - src/lib/scoring.ts와 src/app/page.tsx에서 시뮬레이터 가중치·사업조건 변경 시 4대 영역 점수와 forecast5Y/forecast10Y도 보수적 상한 내에서 함께 동기화되어 타임라인 +6개월 지점이 급락 단절되지 않게 수정해 줘.
   - src/lib/loanPrograms.ts와 src/components/MassingPlanner.tsx에서 브릿지론(bridge_only, dc_bridge, land_bridge)의 LTV는 토지비(landCostEok) 기준으로만 산정하고, 상단 사업성 배지와 fundingGapEok·roePercent가 선택된 금융·이자 비용과 연동되게 고쳐줘.

4. [광역시 자치구 DB 분리]
   - scripts/build-historical-region-db.mjs와 src/lib/historicalLookup.ts에서 '서울특별시 강남구', '부산광역시 해운대구' 등 자치구 단위까지 분리되도록 수정하고, historicalRegionStats.json을 재생성해 줘.
```
