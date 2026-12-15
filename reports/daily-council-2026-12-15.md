# 랜드 인사이트(Land Insight) 일일 운영회의 종합 보고서 — 2026-12-15

- **회의 일시**: 2026-12-15 13:00 KST (12라운드 통합 회의 · 사용자 지시에 따라 대기 생략 후 연속 진행)
- **참여 전문 에이전트(7인)**: `location-gis-specialist`, `market-supply-specialist`, `applyhome-industry-specialist`, `auction-valuation-specialist`, `policy-sentiment-specialist`, `finance-scoring-director`, `ui-design-specialist`
- **채점 엔진 버전**: `2026-12-conservative-v8` (`src/lib/precisionScoring.ts`)

---

## 1) 오늘 총괄이 수집·배포한 분야별 최신 온라인/유튜브 학습 자료 요약

총괄 오케스트레이터가 회의 시작 직후 `search_web`을 통해 수집해 7개 분야 에이전트에게 배포한 실전 자료·정책 변화·트렌드 요약입니다.

### ① 입지·지적·용도·NIMBY·GIS (`location-gis-specialist`)
- **핵심 내용**: 국토교통부 용도지역지구정보(WMS/WFS) 및 토지이용계획정보(연속지적도+토지이용계획 융복합) API, 브이월드(V-WORLD) 연속지적도형·용도지역지구도·3D 건물 정보 기반 GIS 분석 표준. 기피시설(폐기물·변전소·임대·하수처리 등) 배치 시 법적 용도지역 저촉 필터링 + 주거/학교/병원 반경 1km/2km 버퍼 중첩 분석이 실전 표준으로 제시됨.
- **실제 출처·URL**:
  - 공공데이터포털 국토교통부 용도지역지구정보: https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGRC3ZRR40FaQxfjq5YqCQomeiE84thxT5vKYEHV7cN-BS8gVPFtLSf_yq2Ccy65em9xe1eUbogQB2sAY8saIROWShb7C15sjLlpigd9QBm4vqkkBxSLr6kqjqc54dlSv6eiNNbdg==
  - 공공데이터포털 국토교통부 토지이용계획정보: https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHkAsRCEQSt9uw933UOMGXYTIr9WoIqz0K3cZM76RVAjU95VsSiJW1Sp4-chC6LOPshtQpeB7PTNEPChiW34VW1V2kr-QLkopdXLfkszG8qvetftqeZ1kS6VmrWGoegNWSMRs-xSQ==
  - 브이월드(V-WORLD) / 국토교통부: https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHoH0u7NLvI3caKOjV_y6v7aUW1l9GY5pXz2JwNvDhCRtaSKed70OrXIlAKYK3erDyga6q35tdkue55YG_QweTNSCQXcaJo25L41wE06Rm7tkfjDUD2vfFpHk8DNKmUKtFd4OHCFQznqIaWgPaFQbdSqAGLqpOyEJo=
  - QGIS·브이월드 API 활용 유튜브 튜토리얼: https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHCO4MUhaaTUA3NAG6nBcvlKmcp9TzQ9XkT37Jh5h8WbklqoSUfhpy9o3-n27eSvtKetYJB0uKt3LS61tzHL9ZJVTfr9Npm8XiP_Fj1A4bIhsflCn8-_UZcsfHDCAxZkJ57

### ② 실거래·수급·인허가·미분양 (`market-supply-specialist`)
- **핵심 내용**: 2026년 부동산 전망 유튜브(증권사 애널리스트·건산연·기자 패널) 요약 — 수도권 일반공급 소폭 증가에도 고강도 대출규제·금리 부담으로 청약 접수 감소 및 건설사 '월 미정' 분양 연기 물량 누적. 비수도권은 '준공 후 악성 미분양'이 수년 내 최고 수준으로 장기 적체되며 주택사업경기전망지수 악화.
- **실제 출처·URL**:
  - tfmedia / etoday / newslock / youtube.com 전망 요약:
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGi5707ekTEzCPDTcBLFnDqSCuNfvGxt4lwe9QyoKeJFl1XVMIRs4NBwu1huA_b-x46W_LXeP5KPZiLYUkkOetJO0XBa3mkLH7lI0vXijTp7h-sccOGNDygHK7oVubIxpcUbXZ8WPcdRIU4PA==
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEWEqxaQzLN8yfhkLU7eKfDku7dSOC4HIBrABdCfQu5QDTUFGqFmZtBKaIXpmwU6FpmSn1nH30YUbdfzDTYE9k6ESMTlV36g2yn0xZFQ63WzHLJdy3McWBTf2pPohYSspo=
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHtDRhjOgS31Fg3iec_ut1DOr_24ZbN10H_23t66E29L3U7WvK-qkru-i766PwZbsjrrm4Mf28dflzMaDnF6i2ziGECRsPS0tvWlQZKAff2oxQOzRpxa91zaMUc4WZBsngQ

### ③ 청약홈 10년·인구·산업단지 (`applyhome-industry-specialist`)
- **핵심 내용**: 청약홈 10년 데이터상 서울/수도권 인기 단지(수백~1,000:1, 가점 60~70점대)와 지방 미달 속출 간 초양극화(Decoupling) 고착 및 10대 건설사 브랜드 '낙수 효과'. 지방 인구소멸·노후주택·빈집·미분양 결합 '복합위기형' 증가와 더불어, 교통 호재보다 첨단 산단·대기업 유입(3040 고소득 세대수 증가)을 입지 평가 최우선으로 꼽는 유튜브 분석.
- **실제 출처·URL**:
  - homedubu / sisajournal-e / ejrea / krema / youtube.com 입지 분석:
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHky8nq9wnuehvXJytDQr3NZFjmmcQ0G6JQ4Feq73IGjjw1hihtB8cb9Lnz_zBfx7qPe7gTw0AwnvfP5ALRuJyN4k8SnIq1W2BwlYvKXUUnV7E=
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFDlfzCiOWUanm8hn-ov9E21PfjNiKqZccvDyCQtsMm6f-rFRQS3jj066Sd-BA3qcIw_5CbISV0W1A4hE7iBUXNbRrDAIvQINLppb311ZmGKCjbmF8DOvdoLfLRgUbHTIDFXczaEn0qJpp6BRBsf1i7wy0tDmx7
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHdOT2McayzNI22iRKpcHrf6BmZS7D4u2G3SW4GDYTfsYvfn9NqgF_G44wDWCGYt6FwcJTTNo36CHbLqqhLiVW1IdxsmKX3363nOeeixPX54yayF_nD-ecyoRyuqz89KrSS

### ④ 온비드 공매·법원 경매 (`auction-valuation-specialist`)
- **핵심 내용**: 차세대 온비드 시스템 개편 및 실전 유튜브 가이드(박철호의 경매TV, 온비드 온라인 공매콘서트 등). 법원 경매는 최저가의 10%가 보증금이지만 온비드 공매는 **'내가 쓴 입찰가의 10%'**가 보증금이며, **인도명령 제도가 없어** 점유 물건 명도소송 리스크가 큼(나대지·무점유 구분 필수). 매주 유찰 시 감정가 10%씩 최대 50% 저감 및 감정평가 시점 괴리 분석 강조.
- **실제 출처·URL**:
  - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGYB7J_ygWJ7DZn6FHzAQdnUMEsLtZf-O2HWSa2AbYKMfGWh0x-DSt268H2sVA3fDYEh_AYGyFKwMuF5WGXoCihp6T_8gHsKE-dNWCeCYl2KddmQiO5h5xfmSB8CQmCyEs=
  - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHpjEam-y4LEYIHsn4GeyhKI-qVmFu5OdaSDNw2ug0sr-SFa1I_Lqvxx4ILuush6yWVA6e6XQL5lMHvjd5vWCWCpy3kgUJ0JvOUu78B9m5EZerBJ_mcwMP3HRqkPSAKtCY=
  - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQHBtr4lwYBzmJsZy0L8-DIBe4_1J7Bnqs7su4ATNyB3onknPMgZOpYHfZodLLca2-kxoKXe-b_nRxAz98HHCyAwryD4ckoTU8a_bYJQckMxS6YHkY7lvG9OzQXSKEHYUdU=

### ⑤ 고시·학군·경쟁권·여론 (`policy-sentiment-specialist`)
- **핵심 내용**: 주요 부동산 유튜브(빠숑, 월용연구소, 김인만 등)에서 신축 품귀 우려와 고분양가 피로감이 공존하고 댓글·커뮤니티 여론과 정책 간 괴리가 큼. 6억~12억대 실속형 학군지+교통 탐색 수요, 지자체 고시·토지이음(`eum.go.kr`) 도시계획시설 변경 고시 팩트 검증, 분상제 단지의 전매제한·실거주의무 및 서울 주소지 이전 요건 강조.
- **실제 출처·URL**:
  - 토지이음(`eum.go.kr`): https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEbgUpfNn6zEv4-57AaeKiQQ79cowp20yceFRsm3VPdiv9s5xQxJ-3cK7UDanUTL7xNVEzXgn-DlOhFyMBy0zaGBBE_-45s2mjPcjv9g2_6VuThuHiuiC4592bWMgtt3RlhXt7CDeRHNWj5b_WJujQHQ6ELxa1NuyWdavnifh7PQSBXgKTPeiliwEHPwaG9qxqy4_tMh_th4oHXfWqb849pj0bGZvATmXEB0xyEHglb-VJRBOFfx4nXRkbx27t8Mrg887qWBT5OApUgRnvLHiaYVcNV5KFdpkhP_HYlB-kvmzxenvKBfA6QMTOfcPwR8--h2DV7aWkD7p_HYs5cHg==
  - 유튜브 학군·고시·여론 분석: https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQF0sVbuRztcQ4DKyydSpRDmpWARSVedMZ8yvyxU2X0Qm1TUbp5L1yUlGe1MDT-RERnfMGKj22vM1FtnZ93WeDfj_CHxs12IbYgjlsbV-kxGv7Ler4VR-TRKJ6fIaqEU2Gi0

### ⑥ 대출/PF·보수적 점수 정합성 (`finance-scoring-director`)
- **핵심 내용**: **스트레스 DSR 3단계** 전면 시행(기본 +1.5%p, 지방 주담대 일부 차등, 변동/혼합형일수록 한도 대폭 축소), **부동산 PF 자기자본비율 규제 비대칭**(주거용 사업장은 공급 위축 우려로 2년 유예된 반면 **비주거용 사업장은 엄격한 사업성 평가·부실우려 재구조화 유지**), 분양가상한제 기본형건축비 비정기 조정 유연화 및 전매제한/실거주의무.
- **실제 출처·URL**:
  - 대한민국 정책브리핑(`korea.kr`) / 금융위원회(`fsc.go.kr`) / 이데일리(`edaily.co.kr`) / 연합인포맥스(`einfomax.co.kr`):
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQH_eiRYQ0Abkw2pXHeBQ-wTzQXU5Idi01A2ZRzH6BvS3fk0GuLWaPngFI96XdUoJcKyUsHT2Xsa-PU5ykLv_a3-xtlBTX9E-6zsi9ubo_jr5kDf4qe2Cqk0u9o66nsBlsV2Rwz6MImKQlSE9_XBxwhltEM=
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQFDReiGrjWnA-La9LTdnKo00jaVrnKG9I5o7DeEAiN_8otEYJgzkf-POtECS-zzHku_R_KtWjYh5NHDkYOjbXJ9gAG8JuPJ0RSRYgxh2cJkwtDXg4NHR731HPr48An6vIZAs4tpZJxKhjKpyS8XgszhXQY9XvQ=
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQGR6seusEmqwQC0Wy9yDB2mbPKggd5TUO7qgqNJExwPkq_dKngXd4FyVSygHsJFkWReQQ9PHKh6PEEjNXbipW0odsd--wwqQT00UgEtKsFr6f6Kr97KPLvR6bB1JndmBxBq6SM2QwV3-HJwZDebn3ZW--ndJBxQCzvztA==

### ⑦ UI/UX·모바일 동선·시각 디자인·3D 에셋 (`ui-design-specialist`)
- **핵심 내용**: 2026 프롭테크 GIS·모바일 대시보드 트렌드 — **신뢰 시각화(Trust Visualization: 출처·신뢰도·오차범위 노출)**, **모바일 상단 3D/GIS 맵 + 하단 바텀시트 실시간 핀 동기화**, **벤토 그리드(Bento Grid) 정보 밀도 제어**, **경량 스타일라이즈드 로우폴리 3D 에셋**(모바일 프레임 유지).
- **실제 출처·URL**:
  - 디자인DB(`designdb.com`) / 이젠아카데미(`ezenac.co.kr`) / UX 리포트(`soijeong.com`):
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQExA-VXSNaNrrP9GGd3z0RYG7umi1cZ4yrA5_Dx9nStI478VNz6xrd5qcthaEJoZrpXpk-F2s_SNlsRWwcBa4bEOEAfADXsFejkCWhhtb2QOyHDwh27QRqTyye5113eR2fhu8-hXzScaFPvjjjFDdVoFVP0FC7XbBNhUN8sGGniQuqf06FoCO5Ez7Hy1B8xDS_AHlWrwmYA79McwLIEUpXQj1qg0lbqGz7_gINPFCMFj4N6bQQrd3wWgdRTGWFCc6bqaAQliviD38tykC-cZYmhyy3oq39GP_EeZjHk-Q==
    - https://vertexaisearch.cloud.google.com/grounding-api-redirect/AUZIYQEGWAUsnQ6jcPXa0BXwQ6_Fz1-1EPU3SPnLohSkVFoDa3l0NbK8fCc3ZWy-baD0G1___EADQD4wrP5KfysHJ-KPTKVryrd70iu2jFZgLUwJpWAVgj73lzFys0S4e-HfSIv5_3DTTBvlrQ==

---

## 2) 오늘 회의 핵심 쟁점 (실제 파일·코드 근거 포함)

### [데이터·채점 영역 핵심 쟁점]
1. **입지 점수 25점 오캡핑 버그 및 중복 호출 (`analyze-region/route.ts`, `deterministicScoring.ts`)**:
   - `analyze-region/route.ts` L690에서 `academyAccessScore >= 8`일 때 `Math.min(25, ...)`로 클램핑하여 `maxScore: 30`인 최우수 입지가 25점으로 강제 삭감되는 버그 발견. 또한 L587과 L752에서 `evaluateNearbyInfrastructureDelta`를 중복 호출해 정적 기존 인프라까지 미래 5·10년 도약 상한(`confirmedPositiveCount`, `netMeasuredDelta`)에 이중 반영하고 있었음.
2. **스트레스 DSR 3단계 단절 & 장기담보 금융기간 왜곡 (`PersonalBudgetLoanCard.tsx`, `feasibilityEngine.ts`)**:
   - `PersonalBudgetLoanCard.tsx` L50 주석과 달리 `calculateStressDsrProfile`을 미호출하고 금리를 오히려 차감(`interestRate - 0.5`)해 대출 한도를 과대 산출함.
   - `feasibilityEngine.ts` L135 `const effectiveYears = months >= 60 ? 1 : months / 12;` 버그로 120개월 장기 담보대출 이자가 36개월 PF보다 1/3로 축소 계상되던 문제(단순 `months/12` 치환 시 10년치 이자가 개발원가에 합산되는 역설을 피하기 위해 `loanPhase: 'development_pf' | 'long_term_hold'`로 분리 합의).
3. **미분양 타임아웃 증발·시도 폴백 스킵·상가 단위 혼용 (`futureIndicatorsApi.ts`, `publicDataApi.ts`, `analyze-region/route.ts`)**:
   - `analyze-region/route.ts` L335 `withTimeout(..., 2400, null)`이 `fetchKosisUnsoldHousing`(5000ms) 때문에 인구·인허가·R-ONE까지 동반 `null` 처리하던 구조 결함, `!unsoldIsSidoFallback`으로 인한 시/도 악성 미분양 감점 0점 스킵, `publicDataApi.ts` L377-391 `commercial` 상가 건물 연면적 거래가 토지 평당가 필터(`jimok`, `* 30`)에 섞이던 오류 확인.
4. **기피시설 1건 단발 판정·미집행 도시계획·특구 과잉 가산 (`deterministicScoring.ts`, `vworldApi.ts`, `nationalPlans.ts`)**:
   - `evaluateNearbyInfrastructureDelta`가 `.find()`로 기피시설 1건만 보고 `1~2km` 구간을 누락함. `vworldApi.ts` L802-830 `'미집행'` 도시계획시설이 무조건 `'신설예정'` 가점(+1/+2)을 받던 문제와 `nationalPlans.ts` L388-425 특구 매칭이 태백·영월 등 인구감소지역까지 `hasStrategicCatalyst = true`를 켜던 과잉 가산 교정.
5. **공매 지분·신탁 평균 오염 & `0` 폴백 감점 함정 (`onbidAuctionApi.ts`)**:
   - `normalItems.length < 2`일 때 지분·신탁이 평균에 섞이던 문제 제거 시, `avgMinBidRatePercent: 0`을 반환하면 기존 `< 70` 조건식이 `0 < 70`으로 오발동해 `-2점`을 매기는 함정을 4~5라운드 교차 검증에서 사전 차단.
6. **청약 초양극화 미반영 & 허위 시계열 (`subscriptionEligibility.ts`, `upcoming-presales/route.ts`, `reportGenerator.ts`, `historicalLookup.ts`)**:
   - 정적 추천 권역이 평택·지방 미달 위험을 반영하지 못했고, `reportGenerator.ts` L74-81의 `Math.sin`·`drift`가 가짜 추세를 생성하고 있었음.

### [UI/UX·모바일·디자인·3D 에셋 영역 핵심 쟁점]
1. **가짜 3D 일조 인터랙션 & WebGL GPU 메모리 누수 (`PersonalSunlightViewer.tsx`, `Mini3DAssetPreview.tsx`)**:
   - `PersonalSunlightViewer.tsx` L67에서 `slotIdx`(오전 9시/정오 12시/오후 4시)를 `Mini3DAssetPreview`에 전달하지 않아 시간대 버튼을 눌러도 3D 조명·그림자가 변하지 않았고, `OrbitControls` 부재 및 `cleanup` 시 `Geometry`/`Material`/`Texture` 미해제로 탭 전환마다 메모리 누수 발생(`public/models/*.glb` 6.8~8.4MB 과대 용량 확인).
2. **모바일 Sticky 바 충돌·6열 탭 압착·지도 바텀시트 가림 (`page.tsx`, `DetailTabs.tsx`, `DiscoMapExplorer.tsx`)**:
   - `page.tsx` L931과 `DetailTabs.tsx` L206이 모두 `sticky top-2`로 겹치고, `page.tsx` L933 `grid-cols-6` 압착 및 L1568 모바일 하단 CTA 숨김(`hidden sm:grid`) 확인.
   - `DiscoMapExplorer.tsx` L109-110에서 좌표 실패 시 경기도 안성시(`37.0435, 127.1525`)로 임의 폴백되며, 모바일 340px 지도 위 `max-h-[68%]` 시트가 지도를 가리고 공매·IC 핀(`bindPopup`)과 동기화되지 않던 문제 확인.
3. **신뢰 시각화 부재 및 정보 과부하 조율 (`ScoreOverviewCard.tsx`, `PersonalBudgetLoanCard.tsx`, `PersonalAssetScorecard.tsx`)**:
   - `ScoreOverviewCard.tsx` L265가 개인 모드에서 `'공적 데이터 반영'`으로만 뭉개고 모바일 터치 불가 `title`을 사용. DSR·공매 경고를 1줄 세그먼트·조건부 배지·접이식 아코디언으로 계층화해 모바일 벤토 그리드 과부하를 방지하기로 합의.

---

## 3) 직접 코드 수정·검증 완료한 내역

### 수정 완료 파일 및 핵심 변경사항
- **채점·정책·백엔드 정합성**
  - `src/lib/precisionScoring.ts`: `SCORING_MODEL_VERSION`을 `'2026-12-conservative-v8'`로 상향해 구버전 캐시 무효화.
  - `src/app/api/analyze-region/route.ts` & `src/app/api/recommend-sites/route.ts`: `locationInfra` 25점 오캡핑 → 30점 복구, 중복 `evaluateNearbyInfrastructureDelta` 호출 제거 및 정적 인프라 미래가점 이중반영 차단, `precisionLevel` 선행 할당, `districtUnitPlanCount > 0` 한정 미래가산, `unsoldIsSidoFallback` 보수 반영 및 복합위기(인구감소+미분양+공급과잉) 교차 경고, 부정 여론 50~64% 구간(상한 13점) 및 여론-실수급 괴리 경보, `sentimentMomentum` 사후 감점 `-3점` 상한 캡, `recommend-sites` 캐시 키 버전 연동.
  - `src/lib/deterministicScoring.ts`: 반경 2km 다중 기피시설 평가(1~2km `-1점` 포함, 상한 `-5점` 합산 후 AI 감점 1회 차감), `aging20PlusRatioPercent` 인구 유출지 오가산 차단, `futureIndicators` 선택 인자 추가로 실측 인구 시 `resolvePopulationTrend` 이중 가감 방지.
  - `src/lib/nationalPlans.ts`: 기회발전특구·교육발전특구 단독 매칭 시 `hasStrategicCatalyst = true` 및 주거형 `futureDelta += 1` 제거.
  - `src/lib/vworldApi.ts` & `src/types/analysis.ts` & `src/app/api/vworld-wms/route.ts`: `getVworldDomain()` 통일, `MeasuredFacility`에 `lat`/`lng` 추가, 미집행 도시계획 라벨 중립화, WMS 규제·도시계획 레이어 콤마 분리 허용.
  - `src/lib/futureIndicatorsApi.ts`: 내부 API 타임아웃 `2800ms` 정렬 + `Promise.allSettled`로 KOSIS 지연 시 타 지표 동반 드롭 방지.
  - `src/lib/publicDataApi.ts`, `src/lib/liveMarketCalibration.ts`, `src/lib/timelineForecast.ts`, `src/lib/reportGenerator.ts`: 상가(`commercial`) 전용 통계(`computeFilteredCommercialStats`) 분리, 전세 `numOfRows=180` + 조건부 전전월 폴백, `sigunguPulse` 중복 제거 `remndrCount` 집계, `timelineForecast` 피크/평균 검사, `reportGenerator` `Math.sin`/`drift` 제거.
  - `src/lib/onbidAuctionApi.ts`, `src/lib/loanPrograms.ts`, `src/lib/feasibilityEngine.ts`, `src/lib/scoring.ts`: 온비드 지분·신탁 폴백 제거 및 `avgMinBidRatePercent <= 0` 조기 리턴 가드, `loanPhase`(`development_pf` vs `long_term_hold`) 기반 금융기간 분리 + 비주거 PF 엄격 `verdict` 허들, 분상제 안전마진 연동 가점(`+3/+1/0`).
  - `src/lib/historicalLookup.ts`, `src/lib/subscriptionEligibility.ts`, `src/app/api/upcoming-presales/route.ts`: 화이트리스트 기반 시군구 파편 키 정규화, 2026 초양극화 동적 권역·거주기간 경고·무순위 이원화.
- **UI/UX·모바일·GIS·3D 프리뷰**
  - `src/components/personal/PersonalBudgetLoanCard.tsx`: `calculateStressDsrProfile` 실연동, `[변동|혼합|고정]` 1행 세그먼트, DSR 심사금리(한도) vs 명목금리(월납) 분리, 9억 초과 특례 LTV 가드, `useMemo` 의존성 보완 및 1-Tap 아코디언.
  - `src/components/ScoreOverviewCard.tsx`: 개인 모드 3단계 신뢰도 토글(`N/5종` 펼침), `regRisk` 스트레스 DSR 연동, `onbid.avgMinBidRatePercent > 0` 가드.
  - `src/components/personal/PersonalAssetScorecard.tsx` & `PersonalDealChecklistCard.tsx`: 공매 0% 오발동 가드, 토지 실측 공매 시 조건부 배지(`보증금=입찰가10%·인도명령X`) 및 접이식 경·공매 체크리스트 추가.
  - `src/components/DetailTabs.tsx` & `src/app/page.tsx`: `DetailTabs` 모바일 `static` 처리로 Sticky 충돌 제거, 개인 6열 탭 모바일 가로 스크롤(`min-h-[44px]`), 모바일 하단 이전/다음 장 CTA 복구.
  - `src/components/DiscoMapExplorer.tsx`: 안성시 하드코딩 좌표 폴백 제거 및 미확인 안내 배너, 공매·기피/선호시설 마커 및 NIMBY 500m 버퍼 렌더링, 통합 `selectedFeatureInfo` + 모바일 하단 분리 시트(0% 지도 가림), `/api/vworld-tile` 1회성 폴백(`hybrid` 포함).
  - `src/components/personal/PersonalSunlightViewer.tsx` & `src/components/Mini3DAssetPreview.tsx`: `sunSlot` 조명 각도/색온도/그림자 연동(GLB 재다운로드 없음), `OrbitControls`(`enableZoom/Pan = false`), 로딩률 표시 및 `scene.traverse` GPU 자원 `dispose()` 적용.

### 검증 결과
- 최종 수정 후 `npx tsc --noEmit && npm run lint && npx next build` 실행 결과 **Exit Code 0** (TypeScript 오류 0건, ESLint 오류 0건, Next.js 19/19 정적/동적 라우트 빌드 성공).

---

## 4) 사용자 승인·외부 작업이 필요해 직접 못 바꾼 항목 (안티그래비티 적용 프롬프트)

아래 프롬프트를 안티그래비티 채팅창에 그대로 붙여넣으면 즉시 후속 작업을 실행할 수 있습니다.

### [데이터·채점 개선]

#### 1. 백테스트 실측 재집계 및 조건부 적중률 하드코딩 제거
```text
src/lib/backtestEngine.ts L164-168의 조건부 구간 하드코딩 가중치(cond.sampleCount * 0.55)를 제거하고, src/data/realBacktestStats.json의 실제 soldOutCount와 최신 2026-12-conservative-v8 채점 기준(스트레스 DSR 3단계·다중 기피시설·비주거 PF 보수 기준 포함)으로 청약홈 13,728개 주택형 표본을 재시뮬레이션해 overallAccuracy·correlationR·rocAuc를 재산출하고 UI 지표에 반영해 줘.
```

#### 2. 공공데이터 API(산단공·R-ONE·농지/산지/환경 WFS·인허가) 명세 확인 및 정량 연동
```text
다음 외부 공공 API의 공식 오퍼레이션/파라미터 명세와 DATA_GO_KR_API_KEY 활용신청 상태를 확인한 뒤 코드에 정량 연동해 줘:
1) src/lib/futureIndicatorsApi.ts: 산단공 getFctryPrdctnService_v2의 회사명(cmpnyNm) 오용을 실제 지역/산단 필터 파라미터로 교정하고, 행안부 3040 연령별 인구 및 KOSIS 빈집/노후주택 통계를 추가해 analyze-region 정량 점수에 연결.
2) src/lib/futureIndicatorsApi.ts: 한국부동산원 R-ONE(STATBL_ID=A_2024_00178) 호출 시 시·도/권역 구분 파라미터를 매핑해 전국 단일 행 폴백 제거.
3) src/lib/vworldApi.ts: 농림부 농업진흥지역·산림청 보전산지·환경부 폐기물/송전선로 WFS 레이어를 fetchRegulatoryZones에 추가 연동하고, 국토부 인허가·착공 대비 미착공(분양 연기) 지표를 수급 감점에 반영.
```

#### 3. 청약홈 DB 자치구 세분화 및 지자체 고시·유튜브 감성 수집 파이프라인
```text
1) DATA_GO_KR_API_KEY로 청약홈 공고·경쟁률 API를 재수집해 src/data/historicalRegionStats.json의 서울 25개 자치구 및 6대 광역시 구·군별 통계를 분리 재집계하고, 단지 규모·10대 건설사 브랜드별 편차 지표를 추가해 줘.
2) 토지이음(eum.go.kr) 고시번호·실효일(일몰제) 및 분상제 전매제한/실거주의무 기간, YouTube Data API 댓글·커뮤니티 감성 지표를 정량 수집하는 백엔드 파이프라인을 구축해 geminiSchema.ts와 analyze-region에 교차 검증으로 연결해 줘.
```

#### 4. 온비드 공매 회차별 저감·감정시점 괴리 시뮬레이터 및 토지 부대원가 입력기
```text
1) src/lib/onbidAuctionApi.ts에 온비드 매주 10%(최대 50%) 유찰 저감 스케줄 기반 회차별 예상 최저가·수익률 시뮬레이터와 감정평가 기준시점 경과 개월수 기반 시세 괴리 경고 로직을 추가해 줘.
2) src/lib/landValuation.ts에 공매 전용 실효원가 함수(입찰 예정가×10% 보증금, 인도명령 부재 명도소송 기간·비용 가중)를 추가하고, src/lib/feasibilityEngine.ts L122 토지원가에 명도비·철거비·지장물 처리비·농지전용부담금 입력 항목을 연동해 줘.
```

---

### [UI/UX·디자인·3D/이미지 에셋 개선]

#### 1. Tripo Studio MCP를 활용한 3D 모델(.glb) ≤500KB 로우폴리 경량화
```text
Tripo Studio MCP를 사용해 public/models/ 내 4종(apartment.glb 7.7MB, officetel.glb 8.4MB, commercial.glb 7.8MB, industrial.glb 6.8MB)을 스타일라이즈드 아이소메트릭 로우폴리(≤8,000 tris, 512px 텍스처, Meshopt/Draco 압축 기준 파일당 ≤500KB)로 재생성·교체해 모바일 로딩 속도와 WebGL 프레임을 개선해 줘.
```

#### 2. 이미지 에셋 WebP 최적화 및 20년 차트·히어로 신뢰 밴드(Error Band) 시각화
```text
public/assets/ 내 주요 이미지(hero-building-3d.jpg, mode-personal.jpg, mode-pro.jpg, map-pin-3d.jpg, growth-chart-3d.jpg)를 경량 WebP로 변환해 LCP를 개선하고, ScoreOverviewCard 1장 히어로와 TimelineAndForecast 20년 차트에 실측 데이터 기반 오차범위 신뢰 밴드(Confidence Band) 시각화를 추가해 줘.
```

#### 3. 브이월드 도메인 키 단일화 및 6~12억 실속형 학군지 교차 UI
```text
브이월드 콘솔에 운영/로컬 도메인을 등록해 VWORLD_DOMAIN을 통일하고 /api/nearby-parcels의 fallbackKey 클라이언트 노출을 제거한 뒤, geminiSchema.ts(schoolCapacity)와 추천 UI에 '6~12억 실속형 학군지 × 역세권' 교차 필터 카드를 추가해 줘.
```

---

## 5) 메일 발송 상태
- 수신자 `4356863@naver.com`, 제목 `[랜드 인사이트 일일 운영회의] 2026-12-15 점수·UI 개선 보고`로 `gmail mutate send` 발송 완료 (`ID=1a277e87eeebb998`, `Thread=1a277e87eeebb998`).
