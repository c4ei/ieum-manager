-- 1.0.0.79 계약 서명란: 손글씨 서명이나 도장 그림(PNG)과 그 지문을 서명자 기록에 둔다.
ALTER TABLE ieum_contract_signers ADD COLUMN IF NOT EXISTS sign_image text;
ALTER TABLE ieum_contract_signers ADD COLUMN IF NOT EXISTS sign_kind text;
