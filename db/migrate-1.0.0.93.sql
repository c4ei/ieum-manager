-- 1.0.0.93 토큰·NFT 인덱싱: 같은 로그를 두 번 넣지 않도록 로그 순번을 둔다.
ALTER TABLE token_transfers ADD COLUMN IF NOT EXISTS log_index integer;
CREATE UNIQUE INDEX IF NOT EXISTS token_transfers_log_uniq ON token_transfers(tx_hash,log_index);
CREATE INDEX IF NOT EXISTS token_transfers_token_idx ON token_transfers(token_address,block_height DESC);
