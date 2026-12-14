'use client';

import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  estimateLoanRate,
  getLoanProgramsForPropertyType,
  getPublicFundsForPropertyType,
} from '@/lib/loanPrograms';
import { getPropertyTypeMeta } from '@/lib/propertyTypes';
import { formatKoreanPrice } from '@/lib/scoring';
import { RegionAnalysisResult } from '@/types/analysis';

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 분석 결과의 모든 세부 항목(종합·4대 영역 점수/근거, 실측 공공데이터, 5·10년 미래 전망,
 * 과거 10년 변곡점, 경쟁 생활권, 학군, 가점/기피 인프라, 개발 전략, 현장 메모)을
 * A4 다중 페이지 PDF 파일로 생성합니다.
 */
export async function generateRegionReportPdfFile(
  data: RegionAnalysisResult,
  memoText?: string
): Promise<File> {
  const propMeta = getPropertyTypeMeta(data.propertyType);
  const official = data.officialData;
  const vworld = official?.vworldLandInfo;
  const onbid = official?.onbidAuction;
  const future = official?.futureIndicators;

  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-10000px';
  container.style.top = '0';
  container.style.width = '794px';
  container.style.backgroundColor = '#ffffff';
  container.style.color = '#0f172a';
  container.style.fontFamily =
    '"Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
  container.style.padding = '36px 40px';
  container.style.boxSizing = 'border-box';
  container.style.lineHeight = '1.55';

  const scoreCards = [
    { label: '입지·인프라', score: data.scores.locationInfra.score, max: 30, item: data.scores.locationInfra },
    { label: '가격·수급', score: data.scores.priceSupply.score, max: 30, item: data.scores.priceSupply },
    { label: '정책·개발', score: data.scores.policyDev.score, max: 20, item: data.scores.policyDev },
    { label: '시장 분위기·거래량', score: data.scores.sentimentMomentum.score, max: 20, item: data.scores.sentimentMomentum },
  ];

  const infraList = (data.positiveInfraFactors || [])
    .map(
      (f) =>
        `<li style="margin-bottom:4px;"><b>${escapeHtml(f.facilityName)}</b> (${escapeHtml(f.category)} · ${escapeHtml(f.distance)}) <span style="color:#059669;font-weight:700;">+${f.bonusPoints}점</span> — ${escapeHtml(f.reason)}</li>`
    )
    .join('');

  const nimbyList = (data.nimbyFactors || [])
    .map(
      (n) =>
        `<li style="margin-bottom:4px;"><b>${escapeHtml(n.facilityName)}</b> (${escapeHtml(n.distance)}) <span style="color:${n.deductionPoints < 0 ? '#dc2626' : '#059669'};font-weight:700;">${n.deductionPoints}점</span> — ${escapeHtml(n.reason)}</li>`
    )
    .join('');

  const competitorList = (data.crossBorderCompetitors || [])
    .map(
      (c) =>
        `<li style="margin-bottom:4px;"><b>${escapeHtml(c.complexName)}</b> (${escapeHtml(c.regionName)} · ${escapeHtml(c.distanceNote)}) — ${escapeHtml(propMeta.priceUnitLabel)} ${escapeHtml(formatKoreanPrice(c.price84))}: ${escapeHtml(c.competitiveness)}</li>`
    )
    .join('');

  const loanPrograms = getLoanProgramsForPropertyType(data.propertyType || 'apt_large');
  const repLoan = loanPrograms[0];
  const repRate = repLoan
    ? estimateLoanRate(repLoan, 'fixed', data.scores.totalScore)
    : null;
  const publicFundsList = getPublicFundsForPropertyType(data.propertyType || 'apt_large')
    .map(
      (f) =>
        `<li style="margin-bottom:3px;"><b>[${escapeHtml(f.agency)}] ${escapeHtml(f.name)}</b> — ${escapeHtml(f.benefit)} (${escapeHtml(f.url)}${f.phone ? ` · 상담 ${escapeHtml(f.phone)}` : ''})</li>`
    )
    .join('');

  const history10YList = (data.historicalEvents10Y || [])
    .map(
      (h) =>
        `<li style="margin-bottom:4px;"><b>[${h.year}년 · ${escapeHtml(h.eventType)}]</b> ${escapeHtml(h.title)} (${h.scoreImpact >= 0 ? `+${h.scoreImpact}` : h.scoreImpact}점)</li>`
    )
    .join('');

  const opportunitiesList = (data.tab3Strategy?.opportunities || [])
    .map((o) => `<li style="margin-bottom:3px;">[기회] ${escapeHtml(o)}</li>`)
    .join('');
  const risksList = (data.tab3Strategy?.risks || [])
    .map((r) => `<li style="margin-bottom:3px;">[리스크] ${escapeHtml(r)}</li>`)
    .join('');

  const analyzedDate = data.analyzedAt
    ? new Date(data.analyzedAt).toLocaleString('ko-KR')
    : new Date().toLocaleString('ko-KR');

  container.innerHTML = `
    <div style="border-bottom:2px solid #0f172a;padding-bottom:14px;margin-bottom:16px;display:flex;justify-content:space-between;align-items:flex-end;">
      <div>
        <div style="font-size:11px;font-weight:700;color:#059669;margin-bottom:4px;">랜드 인사이트 · 종합 입지·분양성·사업성 분석 보고서 (${escapeHtml(propMeta.label)})</div>
        <div style="font-size:22px;font-weight:900;color:#0f172a;">${escapeHtml(data.region)}${data.lotAddress ? ` <span style="font-size:15px;font-weight:700;color:#475569;">(${escapeHtml(data.lotAddress)})</span>` : ''}</div>
        <div style="font-size:11px;color:#64748b;margin-top:4px;">분석 기준일시: ${escapeHtml(analyzedDate)}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:28px;font-weight:900;color:#059669;line-height:1.1;">${data.scores.totalScore}점</div>
        <div style="font-size:12px;font-weight:800;color:#1e293b;margin-top:3px;">등급: ${escapeHtml(data.scores.grade)}</div>
        ${
          data.forecast5Y || data.forecast10Y
            ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${data.forecast5Y ? `5년 뒤 ${data.forecast5Y.targetScore}점` : ''}${data.forecast5Y && data.forecast10Y ? ' · ' : ''}${data.forecast10Y ? `10년 뒤 ${data.forecast10Y.targetScore}점` : ''}</div>`
            : ''
        }
      </div>
    </div>

    <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;margin-bottom:14px;font-size:12px;color:#1e293b;">
      <div style="font-weight:800;color:#0f172a;margin-bottom:4px;">AI 종합 요약</div>
      <div>${escapeHtml(data.summary)}</div>
      ${
        memoText && memoText.trim()
          ? `<div style="margin-top:8px;padding-top:8px;border-top:1px dashed #cbd5e1;color:#0f766e;"><b>현장 메모:</b> ${escapeHtml(memoText.trim())}</div>`
          : ''
      }
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:16px;">
      ${scoreCards
        .map(
          (c) => `
          <div style="border:1px solid #cbd5e1;border-radius:8px;padding:10px;text-align:center;background:#ffffff;">
            <div style="font-size:11px;color:#64748b;font-weight:700;">${escapeHtml(c.label)} (${c.max})</div>
            <div style="font-size:18px;font-weight:900;color:#0f172a;margin-top:2px;">${c.score}점</div>
          </div>`
        )
        .join('')}
    </div>

    <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:14px;">
      <div style="font-size:13px;font-weight:900;color:#0f172a;margin-bottom:8px;">1. 4대 영역별 세부 채점 근거</div>
      ${scoreCards
        .map(
          (c) => `
          <div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #f1f5f9;">
            <div style="font-size:12px;font-weight:800;color:#0f172a;">• ${escapeHtml(c.label)}: ${c.score}/${c.max}점</div>
            <div style="font-size:11.5px;color:#334155;margin-top:2px;">${escapeHtml(c.item.rationale)}</div>
            ${
              c.item.highlights?.length
                ? `<div style="font-size:11px;color:#475569;margin-top:3px;">핵심: ${c.item.highlights.map(escapeHtml).join(' / ')}</div>`
                : ''
            }
          </div>`
        )
        .join('')}
    </div>

    <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:14px;">
      <div style="font-size:13px;font-weight:900;color:#0f172a;margin-bottom:8px;">2. 공공데이터 실측 · 시세 벤치마크</div>
      <div style="font-size:11.5px;color:#334155;">
        <div>• 인근 신축 평균(${escapeHtml(propMeta.priceUnitLabel)}): <b>${escapeHtml(formatKoreanPrice(data.priceBenchmark.nearbyNewAvg84))}</b> · 기축 평균: <b>${escapeHtml(formatKoreanPrice(data.priceBenchmark.nearbyOldAvg84))}</b> · 권장 목표가: <b style="color:#059669;">${escapeHtml(formatKoreanPrice(data.priceBenchmark.defaultTargetPrice84))}</b></div>
        ${
          official?.landAvgPerPyeongManwon
            ? `<div>• 국토부 토지 실거래 기준가: <b>평당 ${official.landAvgPerPyeongManwon.toLocaleString('ko-KR')}만 원</b> (${escapeHtml(official.landFilterNote || '개발용지 우선')})</div>`
            : official?.aptTradeAvg84
            ? `<div>• 국토부 최근 실거래(${official.aptTradeCount}건): <b>${escapeHtml(formatKoreanPrice(official.aptTradeAvg84))}</b>${official.jeonseRatioPercent != null ? ` (전세가율 ${official.jeonseRatioPercent}%)` : ''}</div>`
            : ''
        }
        ${
          vworld
            ? `<div>• 브이월드 용도지역: <b>${escapeHtml(vworld.landUseZones.join(', ') || '미확인')}</b> · 규제: ${escapeHtml(vworld.regulatoryAlerts?.join(', ') || '특이 제한구역 미검출')}${vworld.officialLandPricePerPyeongManwon ? ` · 공시지가 평당 ${vworld.officialLandPricePerPyeongManwon.toLocaleString('ko-KR')}만 원` : ''}</div>`
            : ''
        }
        ${
          onbid && onbid.sampleCount > 0
            ? `<div>• 캠코 온비드 공매(${onbid.sampleCount}건): 평균 최저가율 <b>${onbid.avgMinBidRatePercent}%</b> (${escapeHtml(onbid.summaryNote)})</div>`
            : ''
        }
        ${
          future?.populationStatNote || future?.unsoldHousingNote || future?.supplyPressureStatus
            ? `<div>• 선행지표: ${[future.populationStatNote, future.unsoldHousingNote, future.supplyPressureStatus].filter(Boolean).map(escapeHtml).join(' / ')}</div>`
            : ''
        }
      </div>
    </div>

    ${
      data.forecast5Y || data.forecast10Y || history10YList
        ? `
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:14px;">
        <div style="font-size:13px;font-weight:900;color:#0f172a;margin-bottom:8px;">3. 향후 5년·10년 미래 전망 및 과거 10년 변곡점</div>
        <div style="font-size:11.5px;color:#334155;">
          ${data.forecast5Y ? `<div style="margin-bottom:4px;">• <b>5년 뒤 예상 (${data.forecast5Y.targetScore}점):</b> ${escapeHtml(data.forecast5Y.catalyst)}</div>` : ''}
          ${data.forecast10Y ? `<div style="margin-bottom:6px;">• <b>10년 뒤 예상 (${data.forecast10Y.targetScore}점):</b> ${escapeHtml(data.forecast10Y.catalyst)}</div>` : ''}
          ${history10YList ? `<ul style="margin:4px 0 0 16px;padding:0;">${history10YList}</ul>` : ''}
        </div>
      </div>`
        : ''
    }

    ${
      infraList || nimbyList || competitorList || data.schoolCapacity
        ? `
      <div style="border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px;margin-bottom:14px;">
        <div style="font-size:13px;font-weight:900;color:#0f172a;margin-bottom:8px;">4. 주변 인프라 · 기피시설 · 경쟁 생활권 · 학군 진단</div>
        <div style="font-size:11.5px;color:#334155;">
          ${infraList ? `<div style="font-weight:800;color:#059669;margin-bottom:3px;">[선호 인프라 가점]</div><ul style="margin:0 0 8px 16px;padding:0;">${infraList}</ul>` : ''}
          ${nimbyList ? `<div style="font-weight:800;color:#dc2626;margin-bottom:3px;">[기피·주의 시설]</div><ul style="margin:0 0 8px 16px;padding:0;">${nimbyList}</ul>` : ''}
          ${competitorList ? `<div style="font-weight:800;color:#0369a1;margin-bottom:3px;">[인접 경쟁 생활권]</div><ul style="margin:0 0 8px 16px;padding:0;">${competitorList}</ul>` : ''}
          ${data.schoolCapacity ? `<div>• <b>초등학교 배정 진단 (${escapeHtml(data.schoolCapacity.status)}):</b> ${escapeHtml(data.schoolCapacity.note)}</div>` : ''}
        </div>
      </div>`
        : ''
    }

    <div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;background:#f8fafc;margin-bottom:14px;">
      <div style="font-size:13px;font-weight:900;color:#0f172a;margin-bottom:8px;">5. 실전 분양·개발 전략</div>
      <div style="font-size:11.5px;color:#334155;">
        <div>• <b>권장 분양가대:</b> ${escapeHtml(data.tab3Strategy.strategy.recommendedPriceBand)}</div>
        <div>• <b>최적 추진 시기:</b> ${escapeHtml(data.tab3Strategy.strategy.optimalTiming)}</div>
        <div>• <b>상품·금융 전략:</b> ${escapeHtml(data.tab3Strategy.strategy.productAndFinance)}</div>
        ${opportunitiesList || risksList ? `<ul style="margin:6px 0 0 16px;padding:0;">${opportunitiesList}${risksList}</ul>` : ''}
      </div>
    </div>

    ${
      repLoan && repRate
        ? `
    <div style="border:1px solid #a7f3d0;border-radius:10px;padding:12px 14px;background:#ecfdf5;margin-bottom:14px;">
      <div style="font-size:13px;font-weight:900;color:#065f46;margin-bottom:8px;">6. 유형 맞춤 대출 프로그램 · 공적자금 안내</div>
      <div style="font-size:11.5px;color:#064e3b;">
        <div style="margin-bottom:6px;">• <b>추천 금융 상품:</b> ${escapeHtml(repLoan.label)} (기본 LTV ${repLoan.defaultLtvPercent}% · 예상 고정금리 연 ${repRate.estimatedRatePercent}% · ${escapeHtml(repRate.breakdownNote)})</div>
        ${publicFundsList ? `<div style="font-weight:800;margin-bottom:3px;">[연계 가능한 공적자금 · 정책금융]</div><ul style="margin:0 0 0 16px;padding:0;">${publicFundsList}</ul>` : ''}
      </div>
    </div>`
        : ''
    }

    ${(() => {
      const isMetro = /서울|경기|인천/.test(data.region);
      const stressRate = (4.2 + (isMetro ? 1.5 : 0.75)) / 100 / 12;
      const factor = (Math.pow(1 + stressRate, 360) - 1) / (stressRate * Math.pow(1 + stressRate, 360));
      const dsr8000 = Math.round((8000 * 0.4 / 12) * factor);
      const dsr12000 = Math.round((12000 * 0.4 / 12) * factor);
      const target84 = data.priceBenchmark.defaultTargetPrice84 || 45000;
      const baseBep = target84 >= 55000 ? 64 : target84 >= 42000 ? 71 : 78;
      return `
      <div style="border:1px solid #bae6fd;border-radius:10px;padding:12px 14px;background:#f0f9ff;">
        <div style="font-size:13px;font-weight:900;color:#0369a1;margin-bottom:8px;">7. 스트레스 DSR 한도 · 3×3 PF 민감도(BEP) 정량 분석</div>
        <div style="font-size:11.5px;color:#0c4a6e;margin-bottom:8px;">
          • <b>수분양자 스트레스 DSR(${isMetro ? '수도권 +1.5%p' : '비수도권 +0.75%p'}):</b> 연소득 8,000만 원 약 <b>${dsr8000.toLocaleString('ko-KR')}만 원</b> / 연소득 1.2억 원 약 <b>${dsr12000.toLocaleString('ko-KR')}만 원</b> (30년 만기·신용대출 1억 이하 가정)
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:11px;text-align:center;background:#fff;">
          <thead>
            <tr style="background:#e0f2fe;color:#0369a1;">
              <th style="padding:5px;border:1px solid #bae6fd;">분양가 \\ PF 금리</th>
              <th style="padding:5px;border:1px solid #bae6fd;">연 5.5% (하향)</th>
              <th style="padding:5px;border:1px solid #bae6fd;">연 7.0% (기준)</th>
              <th style="padding:5px;border:1px solid #bae6fd;">연 8.5% (스트레스)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="padding:5px;border:1px solid #bae6fd;font-weight:700;">분양가 +5%</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.max(45, baseBep - 7)}%</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.max(48, baseBep - 4)}%</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.max(52, baseBep - 1)}%</td>
            </tr>
            <tr>
              <td style="padding:5px;border:1px solid #bae6fd;font-weight:700;">기준 분양가</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.max(50, baseBep - 3)}%</td>
              <td style="padding:5px;border:1px solid #bae6fd;font-weight:800;color:#0369a1;">BEP ${baseBep}%</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.min(95, baseBep + 4)}%</td>
            </tr>
            <tr>
              <td style="padding:5px;border:1px solid #bae6fd;font-weight:700;">분양가 -5% (할인)</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.min(92, baseBep + 3)}%</td>
              <td style="padding:5px;border:1px solid #bae6fd;">BEP ${Math.min(95, baseBep + 7)}%</td>
              <td style="padding:5px;border:1px solid #bae6fd;color:#dc2626;font-weight:700;">BEP ${Math.min(98, baseBep + 11)}%</td>
            </tr>
          </tbody>
        </table>
      </div>`;
    })()}
  `;

  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      onclone: (clonedDoc) => {
        // Tailwind v4 oklch CSS 파싱 에러 방지를 위해 복제 문서의 외부 스타일시트 제거
        clonedDoc.querySelectorAll('style, link[rel="stylesheet"]').forEach((el) => {
          el.remove();
        });
      },
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
    });

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const imgWidth = pageWidth;
    const imgHeight = (canvas.height * imgWidth) / canvas.width;
    const imgData = canvas.toDataURL('image/jpeg', 0.92);

    let heightLeft = imgHeight;
    let position = 0;

    pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
    heightLeft -= pageHeight;

    while (heightLeft > 2) {
      position -= pageHeight;
      pdf.addPage();
      pdf.addImage(imgData, 'JPEG', 0, position, imgWidth, imgHeight);
      heightLeft -= pageHeight;
    }

    const blob = pdf.output('blob');
    const safeRegionName = data.region.replace(/[^\w가-힣]+/g, '_');
    return new File([blob], `랜드인사이트_${safeRegionName}_분석보고서.pdf`, {
      type: 'application/pdf',
    });
  } finally {
    document.body.removeChild(container);
  }
}
