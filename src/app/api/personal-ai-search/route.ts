import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { PersonalAssetType, TransactionType } from '@/types/analysis';

export const preferredRegion = 'icn1';

export interface PersonalAiSearchHistoryItem {
  query: string;
  summary?: string;
}

export interface PersonalAiRecommendation {
  region: string;
  assetType: PersonalAssetType;
  transactionType: TransactionType;
  estimatedScore: number;
  priceRange: string;
  matchBadges: string[];
  reason: string;
  caution: string;
}

export interface PersonalAiSearchResponse {
  answerSummary: string;
  parsedCriteria: string[];
  recommendations: PersonalAiRecommendation[];
  followUpSuggestions: string[];
}

const PERSONAL_AI_SCHEMA = {
  type: 'object',
  required: ['answerSummary', 'parsedCriteria', 'recommendations', 'followUpSuggestions'],
  properties: {
    answerSummary: {
      type: 'string',
      description: '사용자 조건을 종합해 1~2문장으로 친절하고 명확하게 답하는 한국어 요약',
    },
    parsedCriteria: {
      type: 'array',
      items: { type: 'string' },
      description: '현재까지 누적 반영된 핵심 조건 태그 3~6개 (예: 서울권, 5인 가족(84㎡+), 예산 8억 내외, 역세권, 초중고 도보권)',
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'region',
          'assetType',
          'transactionType',
          'estimatedScore',
          'priceRange',
          'matchBadges',
          'reason',
          'caution',
        ],
        properties: {
          region: {
            type: 'string',
            description: '정확한 시·구·동 행정구역명 (예: 서울특별시 성북구 길음동, 서울특별시 노원구 중계동)',
          },
          assetType: {
            type: 'string',
            enum: ['apt', 'officetel', 'villa', 'commercial', 'house', 'land'],
            description: '조건에 가장 적합한 부동산 자산 유형',
          },
          transactionType: {
            type: 'string',
            enum: ['presale', 'purchase', 'rent'],
            description: '조건에 가장 적합한 거래 방식 (분양/매매/전월세)',
          },
          estimatedScore: {
            type: 'number',
            description: '조건 적합도 및 입지·생활·가성비 종합 예상 점수 (55~92 사이 현실적 점수)',
          },
          priceRange: {
            type: 'string',
            description: '조건 평형·유형 기준 현실 시세/전세가/분양가 범위 (예: 매매 7.8억~8.9억 · 84㎡)',
          },
          matchBadges: {
            type: 'array',
            items: { type: 'string' },
            description: '사용자 조건과 맞물리는 핵심 포인트 3개 (짧은 키워드)',
          },
          reason: {
            type: 'string',
            description: '역세권·학군·예산·가족수 등 조건에 왜 맞는지 구체적 근거 1~2문장',
          },
          caution: {
            type: 'string',
            description: '실거주·계약 전 꼭 체크할 유의점 1문장 (연식, 경사, 전세가율, 공실 등)',
          },
        },
      },
    },
    followUpSuggestions: {
      type: 'array',
      items: { type: 'string' },
      description: '사용자가 바로 눌러 이어서 좁혀볼 수 있는 추가 검색 질문 3개 (예: "예산 1억 낮춰서 다시 찾아줘")',
    },
  },
};

function parseJsonSafely<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      query?: string;
      history?: PersonalAiSearchHistoryItem[];
      currentAssetType?: PersonalAssetType;
      currentTransactionType?: TransactionType;
      annualIncomeManwon?: number;
      cashManwon?: number;
    };

    const query = (body.query || '').trim();
    if (!query) {
      return NextResponse.json({ error: '검색 조건을 입력하거나 말씀해 주세요.' }, { status: 400 });
    }

    const history = Array.isArray(body.history) ? body.history.slice(-6) : [];
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY가 설정되지 않아 AI 자연어 검색을 실행할 수 없습니다.' },
        { status: 500 }
      );
    }

    const historyBlock =
      history.length > 0
        ? `[이전 대화 누적 조건 — 반드시 모두 유지하면서 새 조건을 반영·수정하세요]\n${history
            .map((h, i) => `${i + 1}. 사용자: "${h.query}"${h.summary ? ` → 해석: ${h.summary}` : ''}`)
            .join('\n')}`
        : '[첫 번째 검색 요청입니다]';

    const userContextBlock = [
      body.currentAssetType ? `현재 선택 자산유형 참고: ${body.currentAssetType}` : '',
      body.currentTransactionType ? `현재 선택 거래유형 참고: ${body.currentTransactionType}` : '',
      body.annualIncomeManwon ? `참고 연소득: ${body.annualIncomeManwon.toLocaleString('ko-KR')}만원` : '',
      body.cashManwon ? `참고 보유현금: ${body.cashManwon.toLocaleString('ko-KR')}만원` : '',
    ]
      .filter(Boolean)
      .join(' / ');

    const prompt = `당신은 대한민국 실수요자·일반 개인을 위한 부동산 AI 맞춤 추천 전문가입니다.
${historyBlock}

[이번 사용자 요청]
"${query}"

${userContextBlock ? `[사용자 기본 참고 정보] ${userContextBlock}` : ''}

위 조건(가족 구성원 수, 필요한 방/평형, 예산, 희망 지역, 지하철역 접근성, 초·중·고 도보 통학권, 학원가, 아파트/빌라/오피스텔/상가/단독/토지 여부, 매매/전월세/분양 여부 등)을 꼼꼼히 해석하고,
Google Search로 최신 실거래·시세·교통·학군 현황을 확인해 **조건에 가장 잘 맞는 대한민국 실제 행정구역(시·구·동 단위) 4곳**을 추천하세요.

[필수 준수 사항]
1. 이전 대화 히스토리가 있다면, 앞선 조건(예: 가족수, 지역, 역세권, 학군 등)을 절대 잊지 말고 이번 요청으로 추가·수정된 조건만 덧입혀 좁혀주세요.
2. 사용자가 "아파트/빌라/오피스텔/상가/단독/토지" 중 특정 유형을 말하지 않았다면 주거 조건(예: 4~5인 가족, 초중고 학군)일 경우 'apt' 또는 예산에 따라 'villa'를 적절히 고르고, 상가·창업이면 'commercial', 수익형 원룸·투룸이면 'officetel'을 선택하세요.
3. 거래 방식(presale/purchase/rent)도 발화에 맞게 선택하세요 (전세·월세 언급 시 'rent', 청약·분양 언급 시 'presale', 일반 매수·예산 언급 시 'purchase').
4. region은 반드시 "서울특별시 노원구 중계동"처럼 시/도 + 시/군/구 + 읍/면/동의 정확한 행정구역명으로 적으세요. (바로 동네 분석 검색에 연결됩니다)
5. 현실에 맞지 않는 과장된 시세(예: 강남구 개포동을 5억으로 추천)는 절대 금지합니다. 예산이 빠듯하면 현실적으로 가능한 동네·평형·유형을 솔직하게 추천하세요.
6. 모든 설명은 초보자도 바로 이해할 수 있는 쉬운 한국어 존댓말로 간결하게 작성하세요.`;

    const ai = new GoogleGenAI({ apiKey });
    let result: PersonalAiSearchResponse | null = null;

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: prompt,
        tools: [{ type: 'google_search' }],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PERSONAL_AI_SCHEMA,
        },
        store: false,
      });

      if (interaction.output_text) {
        result = parseJsonSafely<PersonalAiSearchResponse>(interaction.output_text);
      }
    } catch {
      const research = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `${prompt}\n\n조건에 맞는 4곳의 동네와 가격대, 추천 이유, 유의점을 정리하세요.`,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      const structured = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: `다음 부동산 맞춤 추천 결과를 JSON 스키마에 맞춰 변환하세요:\n\n${research.output_text || ''}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PERSONAL_AI_SCHEMA,
        },
        store: false,
      });
      if (structured.output_text) {
        result = parseJsonSafely<PersonalAiSearchResponse>(structured.output_text);
      }
    }

    if (!result || !Array.isArray(result.recommendations)) {
      return NextResponse.json(
        { error: 'AI 추천 결과를 생성하지 못했습니다. 조건을 조금 다르게 입력해 주세요.' },
        { status: 502 }
      );
    }

    return NextResponse.json(result);
  } catch (err) {
    console.error('personal-ai-search error:', err);
    return NextResponse.json(
      { error: 'AI 맞춤 검색 처리 중 일시적인 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}
