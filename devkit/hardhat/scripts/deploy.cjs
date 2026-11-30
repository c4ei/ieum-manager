// 사용법:
//   CONTRACT=Escrow npm run deploy:local
//   CONTRACT=IeumToken ARGS='["Study Coin","STC",1000]' IEUM_DEPLOYER_KEY=0x... npm run deploy:ieum
const hre = require('hardhat');
const { ethers } = require('ethers');

async function main() {
  const name = process.env.CONTRACT || 'Escrow';
  const args = JSON.parse(process.env.ARGS || '[]');
  const provider = new ethers.BrowserProvider(hre.network.provider, undefined, { cacheTimeout: -1 });
  const signer = await provider.getSigner();
  const art = await hre.artifacts.readArtifact(name);
  const { chainId } = await provider.getNetwork();
  console.log(`네트워크 ${hre.network.name} (chainId ${chainId}) · 배포 지갑 ${signer.address}`);
  console.log(`잔액 ${ethers.formatEther(await provider.getBalance(signer.address))} IEUM · ${name}(${args.map(String).join(', ')})`);

  const factory = new ethers.ContractFactory(art.abi, art.bytecode, signer);
  // IEUM 은 legacy(type 0) 거래와 gasPrice 1 wei 를 권장합니다.
  const overrides = hre.network.name === 'ieum' ? { type: 0, gasPrice: 1n } : {};
  const contract = await factory.deploy(...args, overrides);
  const tx = contract.deploymentTransaction();
  console.log(`거래 ${tx.hash} · 블록 대기 중…`);
  await contract.waitForDeployment();
  console.log(`배포 완료: ${await contract.getAddress()}`);
}

main().catch((e) => {
  console.error(e.shortMessage || e.message);
  process.exitCode = 1;
});
