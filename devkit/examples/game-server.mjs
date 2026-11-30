// 게임 서버 예제: 대전 결과 서명(MatchEscrow) · 아이템 지급(GameItems)
//   npm i ethers
//   IEUM_REFEREE_KEY=0x... node game-server.mjs sign <MatchEscrow 주소> <matchId 글자> <승자 주소|draw>
//   IEUM_MINTER_KEY=0x...  node game-server.mjs mint <GameItems 주소> <받는 주소> <아이템 id> <개수>
// 키는 환경 변수로만 넘기고, 실제 서비스에서는 서버 보안 저장소(KMS 등)에 두세요.
import { AbiCoder, Contract, JsonRpcProvider, Wallet, getAddress, getBytes, id as textHash, keccak256, ZeroAddress } from 'ethers';

const CHAIN_ID = 21004;
const RPC = process.env.IEUM_RPC_URL || 'https://iem.aah.name/rpc';

/** MatchEscrow.resultHash 와 같은 값을 서버에서 직접 계산합니다(체인 조회 불필요). */
export function resultHash(contract, matchId, winner, chainId = CHAIN_ID) {
  return keccak256(AbiCoder.defaultAbiCoder().encode(['uint256', 'address', 'bytes32', 'address'], [chainId, getAddress(contract), matchId, winner]));
}

/** 심판(게임 서버) 서명. 플레이어 누구나 이 서명으로 settle 을 제출할 수 있습니다. */
export async function signResult(refereeKey, contract, matchIdText, winner, chainId = CHAIN_ID) {
  const matchId = /^0x[0-9a-fA-F]{64}$/.test(matchIdText) ? matchIdText : textHash(matchIdText);
  const w = !winner || winner === 'draw' ? ZeroAddress : getAddress(winner);
  const signature = await new Wallet(refereeKey).signMessage(getBytes(resultHash(contract, matchId, w, chainId)));
  return { matchId, winner: w, signature };
}

/** 퀘스트 보상 등으로 아이템을 지급합니다(지급 지갑은 GameItems.setMinter 로 등록돼 있어야 함). */
export async function mintItem(minterKey, contract, to, itemId, amount, rpcUrl = RPC) {
  const provider = new JsonRpcProvider(rpcUrl, CHAIN_ID, { staticNetwork: true, cacheTimeout: -1 });
  const signer = new Wallet(minterKey, provider);
  const items = new Contract(contract, ['function mint(address to,uint256 id,uint256 value)'], signer);
  const tx = await items.mint(getAddress(to), BigInt(itemId), BigInt(amount), { type: 0, gasPrice: 1n });
  return tx.wait();
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'sign') {
  const key = process.env.IEUM_REFEREE_KEY;
  if (!key || rest.length < 3) throw new Error('IEUM_REFEREE_KEY 와 <계약> <matchId> <승자|draw> 가 필요합니다.');
  console.log(JSON.stringify(await signResult(key, rest[0], rest[1], rest[2]), null, 2));
} else if (cmd === 'mint') {
  const key = process.env.IEUM_MINTER_KEY;
  if (!key || rest.length < 4) throw new Error('IEUM_MINTER_KEY 와 <계약> <받는 주소> <id> <개수> 가 필요합니다.');
  const r = await mintItem(key, ...rest);
  console.log(`지급 완료 · 거래 ${r.hash}`);
} else if (cmd) {
  console.error('명령: sign | mint');
  process.exitCode = 1;
}
