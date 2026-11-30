// IEUM 스타터 킷(Hardhat). contracts/ 의 템플릿은 저장소 contracts/templates 와 같은 내용입니다.
// 비밀키는 절대 이 파일에 쓰지 말고 환경 변수로만 넘기세요.
const { subtask } = require('hardhat/config');
const { TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD } = require('hardhat/builtin-tasks/task-names');

const key = process.env.IEUM_DEPLOYER_KEY;

// 웹 놀이터와 같은 solc-js 0.8.28 을 씁니다(컴파일러 다운로드 없이 오프라인에서도 동작).
subtask(TASK_COMPILE_SOLIDITY_GET_SOLC_BUILD, async (args, hre, runSuper) => {
  if (args.solcVersion !== '0.8.28') return runSuper();
  return { compilerPath: require.resolve('solc/soljson.js'), isSolcJs: true, version: '0.8.28', longVersion: '0.8.28+commit.7893614a' };
});

module.exports = {
  solidity: {
    version: '0.8.28',
    settings: { evmVersion: 'cancun', optimizer: { enabled: true, runs: 200 } },
  },
  networks: {
    // 로컬 연습: IEUM 과 같은 chainId 로 띄웁니다.
    hardhat: { chainId: 21004, hardfork: 'cancun' },
    localIeum: { url: 'http://127.0.0.1:8545', chainId: 21004 },
    ieum: {
      url: process.env.IEUM_RPC_URL || 'https://iem.aah.name/rpc',
      chainId: 21004,
      gasPrice: 1,
      accounts: key ? [key] : [],
    },
  },
};
