// 테스트 공용: hardhat 내장 체인(chainId 21004)에 ethers 로 붙습니다.
const hre = require('hardhat');
const { ethers } = require('ethers');
const assert = require('node:assert/strict');

// cacheTimeout:-1 → 같은 요청을 잠깐 캐시하는 ethers 기본 동작을 꺼서 잔액·가스 예측이 항상 최신 상태로 나오게 합니다.
const provider = new ethers.BrowserProvider(hre.network.provider, undefined, { cacheTimeout: -1 });
const E = ethers.parseEther;

async function signers() {
  return provider.listAccounts();
}
async function deploy(name, args = [], signer) {
  const art = await hre.artifacts.readArtifact(name);
  const s = signer || (await signers())[0];
  const c = await new ethers.ContractFactory(art.abi, art.bytecode, s).deploy(...args);
  await c.waitForDeployment();
  return c;
}
const balance = (x) => provider.getBalance(x.address ?? x);
const now = async () => (await provider.getBlock('latest')).timestamp;
async function increaseTime(s) {
  await hre.network.provider.send('evm_increaseTime', [s]);
  await hre.network.provider.send('evm_mine');
}
// staticCall 로 되돌림 이유(커스텀 에러 이름)를 확인합니다.
async function reverts(contract, promise, errorName) {
  try {
    await promise;
  } catch (e) {
    const data = e.data || e.info?.error?.data;
    const parsed = data ? contract.interface.parseError(data) : null;
    assert.equal(parsed?.name, errorName, e.shortMessage);
    return;
  }
  assert.fail(`되돌려지지 않음: ${errorName}`);
}

module.exports = { hre, ethers, provider, E, signers, deploy, balance, now, increaseTime, reverts, assert };
