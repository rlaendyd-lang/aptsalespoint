import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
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
          'expectedScore',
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
          expectedScore: {
            type: 'number',
            description: '예상 분양성 점수 (0~100)',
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

    const ai = new GoogleGenAI({ apiKey });
    const prompt = `당신은 대한민국 부동산 개발·토지 투자·분양성 전문 애널리스트입니다.
대상 권역: "${areaScope}"
탐색 전략: "${focus}"

Google Search를 사용하여 2026년 12월 현재 기준, 아직 대형 아파트 개발 계획이 포화되지 않았거나 미개발·저평가 상태이지만 앞으로 아파트를 개발하면 분양 성공 가능성이 높을 것으로 예상되는 **대한민국 내 유망 후보지 5곳**을 추천하세요.

[선정 기준]
1. 대단지 규모 확보 가능성: 반드시 **1,000세대 이상 대단지(부지 약 15,000~20,000평 이상)** 개발이 가능한 저밀도·미개발 가용지(농지·임야·구도심 외곽 등) 일대를 선정하세요.
2. 중심 대표 지번 제시: 사용자가 토지이음(eum.go.kr)에서 그 일대 용도지역·건폐율·용적률을 바로 펼쳐볼 수 있도록 해당 가용지의 중심부 실제 리/동 대표 지번(representativeLot, 예: "칠곡리 285")을 함께 제시하세요.
3. 공급 공백: 향후 2~3년 입주 물량이 적정 수요 대비 부족하거나 미분양이 빠르게 감소 중인 곳
4. 인프라·일자리 수혜: 확정된 국가산단·대기업 투자·고속도로 IC·철도역 신설 예정지에서 10~20분 내 배후지
5. 가격 갭: 인접 신도시 대비 1억 원 이상 합리적인 분양가 책정이 가능한 지역
6. 반드시 실제 존재하는 대한민국 시/도 시/군/구 읍/면/동 명칭으로 작성하세요.`;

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
        input: `${prompt}\n\n5곳의 후보지를 상세한 한국어 보고서로 정리하세요.`,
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
