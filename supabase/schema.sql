-- AI 부동산 분양성·입지 스코어링 웹 앱 영구 DB 스키마 (Supabase SQL Editor에서 1회 실행)

-- 1. 지역별 정밀 분석 결과 24시간 캐시 & 시계열 히스토리 영구 저장 테이블
CREATE TABLE IF NOT EXISTS region_analysis_cache (
  cache_key TEXT PRIMARY KEY,
  region TEXT NOT NULL,
  analysis_data JSONB NOT NULL,
  history_points JSONB NOT NULL DEFAULT '[]'::jsonb,
  cached_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_region_analysis_region
  ON region_analysis_cache (region);

-- 2. 매일 새벽 크론(청약홈 증분 수집) 영구 통계 저장 테이블
CREATE TABLE IF NOT EXISTS live_backtest_snapshots (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
