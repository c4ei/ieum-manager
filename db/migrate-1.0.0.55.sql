-- 1.0.0.55 웹 지갑 ieum1: 웹 지갑 주소와 첫 IEUM 지급 주소에 ieum1(bech32m 64자)을 허용한다.
ALTER TABLE ieum_web_wallets DROP CONSTRAINT IF EXISTS ieum_web_wallets_address_check;
ALTER TABLE ieum_web_wallets ADD CONSTRAINT ieum_web_wallets_address_check CHECK(address ~ '^0x[0-9a-f]{40}$' OR address ~ '^ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59}$');
ALTER TABLE ieum_faucet_claims DROP CONSTRAINT IF EXISTS ieum_faucet_claims_address_check;
ALTER TABLE ieum_faucet_claims ADD CONSTRAINT ieum_faucet_claims_address_check CHECK(address ~ '^0x[0-9a-f]{40}$' OR address ~ '^ieum1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{59}$');
