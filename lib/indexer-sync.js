// 인덱서가 블록이 없을 때 같은 데이터를 반복 조회·기록하지 않도록 하는 판단 로직입니다.
export const BALANCE_REFRESH_MS = Number(process.env.INDEX_BALANCE_REFRESH_MS || 300000);
export const NODE_STATUS_MS = Number(process.env.INDEX_NODE_STATUS_MS || 30000);

export function shouldRefreshBalances({tip,lastTip,lastRefreshAt,now,refreshMs=BALANCE_REFRESH_MS}) {
  return lastTip===null || tip!==lastTip || now-lastRefreshAt>=refreshMs;
}

export function isDue(lastAt,now,intervalMs) { return now-lastAt>=intervalMs; }

// cache: Map(address -> "balance|locked"). 바뀐 항목만 돌려주고 cache를 갱신합니다.
export function diffBalances(cache,accounts) {
  const changed=[];
  for (const item of accounts) {
    const balance=String(item.balance), locked=Boolean(item.locked), key=`${balance}|${locked}`;
    if (cache.get(item.address)===key) continue;
    cache.set(item.address,key); changed.push({address:item.address,balance,locked});
  }
  return changed;
}

// 계약 배포 거래는 to가 null이라 영수증의 contractAddress를 받는 쪽으로 기록합니다.
export function transactionRecipient(tx,receipt){
  const recipient=tx?.to||receipt?.contractAddress;
  if(!recipient)throw new Error(`거래 ${tx?.hash} 받는 주소와 생성 계약 주소가 모두 없습니다.`);
  return recipient;
}
