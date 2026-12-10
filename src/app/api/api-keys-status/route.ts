import { NextRequest, NextResponse } from 'next/server';
import {
  ApiKeyId,
  getApiKeyMonitorSummary,
  updateApiKeyExpiry,
} from '@/lib/apiKeyMonitor';

const VALID_KEY_IDS: ApiKeyId[] = ['data_go_kr', 'vworld', 'kosis', 'gemini'];

/**
 * 등록된 외부 API 키들의 유효기간, 남은 일수(D-day), 1개월 전 사전 경고 상태를 조회합니다.
 */
export async function GET() {
  try {
    const summary = await getApiKeyMonitorSummary();
    return NextResponse.json(summary);
  } catch {
    return NextResponse.json(
      { error: 'API 키 유효기간 정보를 불러오는 데 실패했습니다.' },
      { status: 500 }
    );
  }
}

/**
 * 사용자가 특정 API 키의 만료 예정일(또는 영구 여부)을 갱신·저장합니다.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      keyId?: unknown;
      expiresAt?: unknown;
    } | null;

    const keyId = typeof body?.keyId === 'string' ? (body.keyId as ApiKeyId) : null;
    if (!keyId || !VALID_KEY_IDS.includes(keyId)) {
      return NextResponse.json(
        { error: '올바른 API 키 식별자가 아닙니다.' },
        { status: 400 }
      );
    }

    let expiresAt: string | null = null;
    if (body?.expiresAt !== null && body?.expiresAt !== undefined && body?.expiresAt !== '') {
      if (typeof body.expiresAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(body.expiresAt.trim())) {
        return NextResponse.json(
          { error: '만료일은 YYYY-MM-DD 형식으로 입력해 주세요.' },
          { status: 400 }
        );
      }
      expiresAt = body.expiresAt.trim();
    }

    const summary = await updateApiKeyExpiry(keyId, expiresAt);
    return NextResponse.json(summary);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'API 키 만료일 저장 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
