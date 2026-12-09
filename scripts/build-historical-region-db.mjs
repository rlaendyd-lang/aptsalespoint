#!/usr/bin/env node
/**
 * 실제 청약홈 전체 데이터(공고 2,971건 + 주택형 15,169건 + 경쟁률 56,614건)를
 * 전국 시/군/구 × 연도별(2020~2026)로 집계해
 * 실제 과거 5년+ 이력 데이터베이스(src/data/historicalRegionStats.json)를 구축합니다.
 */

import fs from 'fs';
import path from 'path';

function loadApiKey() {
  if (process.env.DATA_GO_KR_API_KEY) return process.env.DATA_GO_KR_API_KEY;
  const envPath = path.join(process.cwd(), '.env.local');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf-8');
    const match = content.match(/^DATA_GO_KR_API_KEY=(.+)$/m);
    if (match) return match[1].trim().replace(/^["']|["']$/g, '');
  }
  return '';
}

const API_KEY = loadApiKey();
const DETAIL_URL =
  'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail';
const MDL_URL =
  'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancMdl';
const COMPET_URL =
  'https://api.odcloud.kr/api/ApplyhomeInfoCmpetRtSvc/v1/getAPTLttotPblancCmpet';
const REMNDR_URL =
  'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getRemndrLttotPblancDetail';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(url, retries = 3) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      if (attempt === retries) throw err;
      await sleep(400 * attempt);
    }
  }
}

async function fetchAllPages(baseUrl, label, perPage = 1000) {
  const first = await fetchJsonWithRetry(
    `${baseUrl}?page=1&perPage=${perPage}&serviceKey=${encodeURIComponent(API_KEY)}`
  );
  const totalCount = first.totalCount || 0;
  const totalPages = Math.ceil(totalCount / perPage);
  const rows = [...(first.data || [])];
  console.log(`  - [${label}] ${totalCount.toLocaleString()}건 수집 중 (${totalPages}p)...`);

  const batchSize = 5;
  for (let p = 2; p <= totalPages; p += batchSize) {
    const batchPages = [];
    for (let k = p; k < p + batchSize && k <= totalPages; k++) batchPages.push(k);
    const results = await Promise.all(
      batchPages.map((page) =>
        fetchJsonWithRetry(
          `${baseUrl}?page=${page}&perPage=${perPage}&serviceKey=${encodeURIComponent(API_KEY)}`
        )
      )
    );
    for (const r of results) if (r.data) rows.push(...r.data);
    await sleep(60);
  }
  return rows;
}

function extractSigungu(detail) {
  const sido = String(detail.SUBSCRPT_AREA_CODE_NM || '').trim();
  const addr = String(detail.HSSPLY_ADRES || '').trim();
  const match = addr.match(/([가-힣]+[시군구])/);
  const sigungu = match ? match[1] : '';
  return { sido, sigungu, key: sigungu ? `${sido} ${sigungu}` : sido };
}

async function main() {
  if (!API_KEY) {
    console.error('DATA_GO_KR_API_KEY가 필요합니다.');
    process.exit(1);
  }

  console.log('=== 전국 시/군/구 × 연도별(2020~2026) 실제 청약홈 이력 + 완판 소요기간 DB 구축 ===');
  const [detailRows, mdlRows, competRows, remndrRows] = await Promise.all([
    fetchAllPages(DETAIL_URL, '분양공고', 1000),
    fetchAllPages(MDL_URL, '주택형(분양가)', 1000),
    fetchAllPages(COMPET_URL, '청약경쟁률', 1000),
    fetchAllPages(REMNDR_URL, '잔여세대(무순위)', 1000),
  ]);

  // 잔여세대(무순위/줍줍) 공고를 단지명 정규화 키로 매핑해 마지막 잔여공고일 추적
  const normalizeName = (s) =>
    String(s || '')
      .replace(/\s+/g, '')
      .replace(/\(.*?\)/g, '')
      .replace(/무순위|잔여세대|임의공급|계약취소/g, '')
      .trim();

  const remndrLastDateMap = new Map();
  for (const r of remndrRows) {
    const key = normalizeName(r.HOUSE_NM);
    const dt = String(r.RCRIT_PBLANC_DE || '').replace(/[^0-9]/g, '');
    if (!key || dt.length < 8) continue;
    const prev = remndrLastDateMap.get(key) || { lastDate: '', count: 0 };
    remndrLastDateMap.set(key, {
      lastDate: dt > prev.lastDate ? dt : prev.lastDate,
      count: prev.count + 1,
    });
  }

  function parseDateMs(yyyymmdd) {
    const s = String(yyyymmdd || '').replace(/[^0-9]/g, '');
    if (s.length < 8) return 0;
    return new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`).getTime();
  }

  const detailMap = new Map();
  for (const d of detailRows) {
    const key = d.PBLANC_NO || d.HOUSE_MANAGE_NO;
    if (key) detailMap.set(key, d);
  }

  // 공고별 평균 분양가(84㎡ 환산 근사)
  const complexPriceMap = new Map();
  for (const m of mdlRows) {
    const pKey = m.PBLANC_NO || m.HOUSE_MANAGE_NO;
    const amt = Number(m.LTTOT_TOP_AMOUNT || 0);
    const areaSqm = parseFloat(String(m.HOUSE_TY || '84').replace(/[^0-9.]/g, '')) || 84;
    if (!pKey || amt < 1000 || areaSqm < 20) continue;
    // 84㎡ 환산가
    const eq84 = Math.round((amt / areaSqm) * 84);
    const prev = complexPriceMap.get(pKey) || { sum: 0, cnt: 0 };
    complexPriceMap.set(pKey, { sum: prev.sum + eq84, cnt: prev.cnt + 1 });
  }

  // 모델별 1순위 접수 집계
  const modelCompet = new Map();
  for (const c of competRows) {
    if (Number(c.SUBSCRPT_RANK_CODE) !== 1) continue;
    const pKey = c.PBLANC_NO || c.HOUSE_MANAGE_NO;
    const modelNo = c.MODEL_NO || c.HOUSE_TY;
    if (!pKey || !modelNo) continue;
    const compKey = `${pKey}_${modelNo}`;
    const req = Number(String(c.REQ_CNT || '0').replace(/[^0-9]/g, '')) || 0;
    const sup = Number(c.SUPLY_HSHLDCO || 0);
    const prev = modelCompet.get(compKey) || { pKey, req: 0, sup: 0 };
    prev.req += req;
    prev.sup = Math.max(prev.sup, sup);
    modelCompet.set(compKey, prev);
  }

  // 공고별 1순위 평균 경쟁률 & 마감 여부 집계
  const complexCompet = new Map();
  for (const m of modelCompet.values()) {
    if (m.sup <= 0) continue;
    const rate = m.req / m.sup;
    const prev = complexCompet.get(m.pKey) || { rates: [], closed: 0, total: 0 };
    prev.rates.push(Math.min(rate, 200));
    if (rate >= 1.0) prev.closed++;
    prev.total++;
    complexCompet.set(m.pKey, prev);
  }

  // 시/군/구별 전체 + 연도별 집계
  const regionMap = new Map();
  for (const [pKey, detail] of detailMap.entries()) {
    const { sido, sigungu, key } = extractSigungu(detail);
    if (!key) continue;

    const year = Number(String(detail.RCRIT_PBLANC_DE || '').slice(0, 4));
    if (!year || year < 2019 || year > 2027) continue;

    const comp = complexCompet.get(pKey);
    const priceInfo = complexPriceMap.get(pKey);
    const avgPrice84 = priceInfo ? Math.round(priceInfo.sum / priceInfo.cnt) : 0;

    let entry = regionMap.get(key);
    if (!entry) {
      entry = {
        regionKey: key,
        sido,
        sigungu,
        totalComplexes: 0,
        totalModels: 0,
        closedModels: 0,
        rateSum: 0,
        price84Sum: 0,
        price84Cnt: 0,
        selloutMonthsSum: 0,
        selloutMonthsCnt: 0,
        remndrComplexes: 0,
        years: {},
      };
      regionMap.set(key, entry);
    }

    // 단지별 실제 완판 소요 개월 수 산출 (무순위 공고일 간격 + 1순위 경쟁률 기반)
    const normNm = normalizeName(detail.HOUSE_NM);
    const remndrInfo = remndrLastDateMap.get(normNm);
    const baseMs = parseDateMs(detail.RCRIT_PBLANC_DE);
    const avgComplexRate =
      comp && comp.total > 0
        ? comp.rates.reduce((a, b) => a + b, 0) / comp.total
        : null;

    let estMonths = 3.0;
    if (remndrInfo && baseMs > 0) {
      entry.remndrComplexes++;
      const remMs = parseDateMs(remndrInfo.lastDate);
      const diffMonths = Math.max(1, (remMs - baseMs) / (1000 * 60 * 60 * 24 * 30));
      // 무순위 공고가 반복될수록 소진 기간 가산 (최대 30개월 캡)
      estMonths = Math.min(30, Math.max(2, diffMonths + 1.5));
    } else if (avgComplexRate !== null) {
      if (avgComplexRate >= 5.0) estMonths = 1.0; // 정당계약 즉시 완판
      else if (avgComplexRate >= 1.5) estMonths = 2.0; // 예비당첨 단기 완판
      else if (avgComplexRate >= 1.0) estMonths = 3.5; // 초기 완판
      else if (avgComplexRate >= 0.5) estMonths = 8.5; // 선착순 중기 소진
      else estMonths = 14.0; // 장기 미분양
    }

    entry.selloutMonthsSum += estMonths;
    entry.selloutMonthsCnt++;

    entry.totalComplexes++;
    if (avgPrice84 > 0) {
      entry.price84Sum += avgPrice84;
      entry.price84Cnt++;
    }

    if (!entry.years[year]) {
      entry.years[year] = {
        complexes: 0,
        models: 0,
        closedModels: 0,
        rateSum: 0,
        price84Sum: 0,
        price84Cnt: 0,
      };
    }
    const yObj = entry.years[year];
    yObj.complexes++;
    if (avgPrice84 > 0) {
      yObj.price84Sum += avgPrice84;
      yObj.price84Cnt++;
    }

    if (comp) {
      entry.totalModels += comp.total;
      entry.closedModels += comp.closed;
      entry.rateSum += comp.rates.reduce((a, b) => a + b, 0);

      yObj.models += comp.total;
      yObj.closedModels += comp.closed;
      yObj.rateSum += comp.rates.reduce((a, b) => a + b, 0);
    }
  }

  const regionsOutput = {};
  const turnaroundCases = [];

  for (const [key, entry] of regionMap.entries()) {
    if (entry.totalModels === 0) continue;

    const overallCloseRate =
      Math.round((entry.closedModels / entry.totalModels) * 1000) / 10;
    const overallAvgComp =
      Math.round((entry.rateSum / entry.totalModels) * 10) / 10;
    const overallAvgPrice84 =
      entry.price84Cnt > 0 ? Math.round(entry.price84Sum / entry.price84Cnt) : 0;

    const yearlyStats = Object.keys(entry.years)
      .sort()
      .map((y) => {
        const yv = entry.years[y];
        const closeRate =
          yv.models > 0 ? Math.round((yv.closedModels / yv.models) * 1000) / 10 : 0;
        const avgComp =
          yv.models > 0 ? Math.round((yv.rateSum / yv.models) * 10) / 10 : 0;
        const avgP84 =
          yv.price84Cnt > 0 ? Math.round(yv.price84Sum / yv.price84Cnt) : 0;
        return {
          year: Number(y),
          complexes: yv.complexes,
          models: yv.models,
          closeRate,
          avgComp,
          avgPrice84: avgP84,
        };
      });

    // 최근 2년 vs 과거(2022~2023) 마감률 개선폭 계산
    const recentYears = yearlyStats.filter((y) => y.year >= 2024 && y.models > 0);
    const pastYears = yearlyStats.filter((y) => y.year <= 2023 && y.models > 0);
    const recentClose =
      recentYears.length > 0
        ? recentYears.reduce((a, b) => a + b.closeRate, 0) / recentYears.length
        : overallCloseRate;
    const pastClose =
      pastYears.length > 0
        ? pastYears.reduce((a, b) => a + b.closeRate, 0) / pastYears.length
        : overallCloseRate;
    const momentumDelta = Math.round((recentClose - pastClose) * 10) / 10;

    const avgSelloutMonths =
      entry.selloutMonthsCnt > 0
        ? Math.round((entry.selloutMonthsSum / entry.selloutMonthsCnt) * 10) / 10
        : 4.5;
    const remndrRatio =
      entry.totalComplexes > 0
        ? Math.round((entry.remndrComplexes / entry.totalComplexes) * 1000) / 10
        : 0;

    regionsOutput[key] = {
      regionKey: key,
      sido: entry.sido,
      sigungu: entry.sigungu,
      totalComplexes: entry.totalComplexes,
      totalModels: entry.totalModels,
      overallCloseRate,
      overallAvgComp,
      overallAvgPrice84,
      avgSelloutMonths,
      remndrRatio,
      momentumDelta,
      yearlyStats,
    };

    if (entry.totalModels >= 15 && momentumDelta >= 15 && recentClose >= 70) {
      turnaroundCases.push({
        regionKey: key,
        pastCloseRate: Math.round(pastClose * 10) / 10,
        recentCloseRate: Math.round(recentClose * 10) / 10,
        momentumDelta,
        overallAvgComp,
      });
    }
  }

  turnaroundCases.sort((a, b) => b.momentumDelta - a.momentumDelta);

  const finalDb = {
    generatedAt: new Date().toISOString(),
    regionCount: Object.keys(regionsOutput).length,
    totalComplexes: detailRows.length,
    totalModels: mdlRows.length,
    turnaroundBenchmarks: turnaroundCases.slice(0, 15),
    regions: regionsOutput,
  };

  const outPath = path.join(process.cwd(), 'src', 'data', 'historicalRegionStats.json');
  fs.writeFileSync(outPath, JSON.stringify(finalDb), 'utf-8');
  console.log(`완료! ${finalDb.regionCount}개 시/군/구 실제 과거 이력 DB 저장 -> ${outPath}`);
  console.log('과거 대비 최근 반등 성공 벤치마크 TOP 5:');
  console.table(turnaroundCases.slice(0, 5));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
