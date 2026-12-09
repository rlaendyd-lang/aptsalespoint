import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import {
  getRegionalPulseForRegion,
  loadLiveBacktestPayload,
  syncLatestApplyhomeStats,
} from '@/lib/liveMarketCalibration';
import { getCurrentPolicyPromptBlock } from '@/lib/policyTimeline';
import { RecommendedSite } from '@/types/analysis';

const RECOMMEND_SCHEMA = {
  type: 'object',
  required: ['sites'],
  properties: {
    sites: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'region',
          'sampleAreaHint',
          'representativeLot',
          'currentScore',
          'futureScore5Y',
          'scoreJumpReason',
          'recommendedPrice84',
          'catalystSummary',
          'supplyGapReason',
          'landCheckTip',
        ],
        properties: {
          region: {
            type: 'string',
            description: '정확한 행정구역명 (예: 경기도 안성시 원곡면)',
          },
          sampleAreaHint: {
            type: 'string',
            description: '1,000세대 이상(약 1.5만~2만평+) 확보 가능한 유망 일대 설명',
          },
          representativeLot: {
            type: 'string',
            description: '토지이음 지도 조회용 구역 중심 대표 지번 (예: 칠곡리 285)',
          },
          currentScore: {
            type: 'number',
            description: '현재 시점 엄격 루브릭(30/30/20/20) 기준 보수적 점수 (45~68점대)',
          },
          futureScore5Y: {
            type: 'number',
            description: '5년 뒤 공시·인프라·수급 개선 반영 예상 점수 (80~90점대)',
          },
          scoreJumpReason: {
            type: 'string',
            description: '지금은 점수가 낮지만 5년 뒤 80점 이상으로 급상승하는 정부 공시·정책·보도자료 근거',
          },
          recommendedPrice84: {
            type: 'string',
            description: '권장 84㎡ 분양가 밴드 (예: 4억 3,000만~4억 6,000만원)',
          },
          catalystSummary: {
            type: 'string',
            description: '핵심 인프라·산단·교통 수혜 요약',
          },
          supplyGapReason: {
            type: 'string',
            description: '공급 공백 및 가격 경쟁력 근거',
          },
          landCheckTip: {
            type: 'string',
            description: '토지이음 확인 시 유의할 용도지역/규제 체크포인트',
          },
        },
      },
    },
  },
};

function parseJsonSafely<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  return JSON.parse(fenced ? fenced[1].trim() : trimmed) as T;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      areaScope?: string;
      focus?: string;
    };

    const areaScope = body.areaScope || '전국';
    const focus = body.focus || '산단·교통망 수혜 및 공급 공백 저평가 지역';

    const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
    if (!apiKey || apiKey === 'your_gemini_api_key_here') {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY가 설정되지 않았습니다.' },
        { status: 503 }
      );
    }

    // 최신 청약홈 실데이터 온도 동기화
    let livePayload = loadLiveBacktestPayload();
    if (Object.keys(livePayload.regionalPulse || {}).length === 0 && process.env.DATA_GO_KR_API_KEY) {
      livePayload = await syncLatestApplyhomeStats();
    }
    const regionalPulse = getRegionalPulseForRegion(areaScope);
    const pulseNote = regionalPulse
      ? `[참고: ${regionalPulse.sido} 최신 청약홈 1순위 마감률 ${regionalPulse.rank1CloseRate}%, 평균 경쟁률 ${regionalPulse.avgCompetitionRate}:1]`
      : '';

    const ai = new GoogleGenAI({ apiKey });
    const prompt = `당신은 대한민국 부동산 개발·토지 투자·분양성 전문 애널리스트입니다.
대상 권역: "${areaScope}"
탐색 전략: "${focus}"
${pulseNote}

${getCurrentPolicyPromptBlock()}

Google Search를 사용하여 2026년 12월 현재 기준, **지금 당장은 남들 눈에 별 볼 일 없어 보이지만(현재 점수 45~68점 수준), 정부 공시·부동산 정책·보도자료·인프라 확충 계획을 분석해 보면 5년 뒤에는 반드시 80점 이상(최우수 흥행 지역)으로 도약할 개발 유망 후보지 5곳**을 추천하세요.

[핵심 선정 및 채점 기준]
1. currentScore (현재 점수): 메인 분석과 똑같은 엄격한 루브릭(입지30 + 가격수급30 + 정책20 + 심리20 = 100점)으로 현재 시점의 부족한 교통·상권·미분양·스트레스 DSR 감점을 냉정하게 반영해 45~68점대로 현실적으로 산출하세요. (절대 현재 점수를 80점대로 과장하지 마세요.)
2. futureScore5Y (5년 뒤 예상 점수): 확정된 국가산단·고속도로·철도망 개통, 입주물량 소화, 배후 주거수요 유입이 완료되는 5년 뒤 시점에 80점 이상(80~90점)이 될 수 있는 곳만 선정하세요.
3. scoreJumpReason: "현재는 ~해서 50점대이지만, ~정부 공시 및 ~인프라 개통으로 5년 뒤 80점 이상이 되는 이유"를 구체적 사실 기반으로 작성하세요.
4. 대단지 규모: 반드시 **1,000세대 이상 대단지(부지 약 15,000~20,000평 이상)** 개발이 가능한 저밀도·미개발 가용지 일대를 선정하고, 토지이음 조회용 중심 대표 지번(representativeLot, 예: "칠곡리 285")을 제시하세요.`;

    let sites: RecommendedSite[] = [];

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECOMMEND_SCHEMA,
        },
        store: false,
      });
      if (interaction.output_text) {
        const parsed = parseJsonSafely<{ sites: RecommendedSite[] }>(interaction.output_text);
        sites = parsed.sites || [];
      }
    } catch {
      const research = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `${prompt}\n\n5곳의 후보지를 현재 점수 vs 5년 뒤 예상 점수와 함께 상세한 한국어 보고서로 정리하세요.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const structured = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `다음 유망 개발 후보지 5곳 보고서를 JSON 스키마에 맞춰 변환하세요:\n\n${research.output_text || ''}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RECOMMEND_SCHEMA,
        },
        store: false,
      });
      if (structured.output_text) {
        const parsed = parseJsonSafely<{ sites: RecommendedSite[] }>(structured.output_text);
        sites = parsed.sites || [];
      }
    }

    return NextResponse.json({
      areaScope,
      focus,
      generatedAt: new Date().toISOString(),
      sites: sites.slice(0, 5),
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : '유망 후보지 추천 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
