#!/usr/bin/env node
/**
 * 공공데이터포털(data.go.kr) 한국부동산원 청약홈 API 연동용
 * 1,000건 이상 과거 분양 단지 실데이터 수집 및 백테스팅 파이프라인 스크립트
 *
 * 사용법:
 *   DATA_GO_KR_API_KEY="발급받은_서비스키" node scripts/collect-applyhome.mjs
 */

import fs from 'fs';
import path from 'path';

const API_KEY = process.env.DATA_GO_KR_API_KEY;
const ENDPOINT =
  'https://api.odcloud.kr/api/ApplyhomeInfoDetailSvc/v1/getAPTLttotPblancDetail';

async function main() {
  if (!API_KEY) {
    console.error(
      '오류: DATA_GO_KR_API_KEY 환경변수가 필요합니다.\n' +
        '공공데이터포털(data.go.kr)에서 "한국부동산원_청약홈 분양정보 조회 서비스" 키를 발급받아 실행하세요.'
    );
    process.exit(1);
  }

  const targetCount = 1000;
  const perPage = 100;
  const totalPages = Math.ceil(targetCount / perPage);
  const collected = [];

  console.log(`[청약홈 API] 최근 분양 단지 ${targetCount}건 이상 수집 시작...`);

  for (let page = 1; page <= totalPages; page++) {
    const url = `${ENDPOINT}?page=${page}&perPage=${perPage}&serviceKey=${encodeURIComponent(
      API_KEY
    )}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`API 요청 실패 (page=${page}): HTTP ${res.status}`);
    }
    const json = await res.json();
    const rows = json.data || [];
    if (rows.length === 0) break;

    for (const row of rows) {
      collected.push({
        houseManageNo: row.HOUSE_MANAGE_NO,
        name: row.HOUSE_NM,
        region: row.SUBSCRPT_AREA_CODE_NM,
        address: row.HSSPLY_ADRES,
        supplyCount: row.TOT_SUPLY_HSHLDCO,
        announceDate: row.RCRIT_PBLANC_DE,
        moveInMonth: row.MVN_PREARNGE_YM,
      });
    }
    console.log(`  - ${page}/${totalPages} 페이지 수집 완료 (누적 ${collected.length}건)`);
  }

  const outPath = path.join(process.cwd(), 'tmp-applyhome-1000.json');
  fs.writeFileSync(outPath, JSON.stringify(collected, null, 2), 'utf-8');
  console.log(`완료: ${collected.length}건 저장 -> ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
