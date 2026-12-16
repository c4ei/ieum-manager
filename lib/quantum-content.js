// /quantum, /en·ja·zh/quantum 페이지의 FAQ·구조화 데이터. 본문 FAQ와 FAQPage JSON-LD가 같은 문장을 쓰도록 한곳에 둔다.
export const QUANTUM_PUBLISHED='2026-12-08';
export const QUANTUM_MODIFIED='2026-12-08';
export const REPOS={
  chain:'https://github.com/c4ei/ieum-chain',
  wallet:'https://github.com/c4ei/ieum-wallet',
  manager:'https://github.com/c4ei/ieum-manager',
};
export const WALLET_DOWNLOAD='https://github.com/c4ei/ieum-wallet/releases/tag/wallet-light-latest';
export const RPC_GATEWAY='https://irpc.aah.name';
export const RPC_KEY_APPLY='https://irpca.aah.name/api-key/apply';
export const AAH_GUIDE='https://aah.name/ieum/quantum-safe';

export const QUANTUM_FAQ={
  ko:[
    {q:'양자컴퓨터가 정말 비트코인을 깰 수 있나요?',a:'지금 있는 양자컴퓨터로는 깰 수 없습니다. 다만 2026년 3월 구글 양자 AI는 비트코인 서명(secp256k1 타원곡선)을 푸는 데 필요한 물리 큐비트를 50만 개 미만으로 추정해, 이전 추정보다 약 20배 낮췄습니다. 언제 가능해질지는 전문가마다 의견이 다릅니다.'},
    {q:'어떤 비트코인 주소가 먼저 위험한가요?',a:'공개키가 이미 블록체인에 드러난 주소입니다. 옛 P2PK 출력, 한 번 보낸 뒤 다시 쓰는 주소, Taproot 주소가 해당합니다. 공개키가 드러나면 양자컴퓨터가 그 공개키로 개인키를 계산할 수 있기 때문입니다.'},
    {q:'이음 체인은 어떤 암호를 쓰나요?',a:'계정 거래 서명은 NIST FIPS 204 표준 ML-DSA-44, 검증자 블록 서명은 ML-DSA-65를 씁니다. 노드 간 통신은 X25519와 ML-KEM-768을 함께 쓰는 하이브리드 키 교환으로 보호합니다.'},
    {q:'기존 0x(메타마스크) 주소는 어떻게 되나요?',a:'0x 주소는 선셋 정책에 따라 옛 서명으로 다른 0x 주소에 보낼 수 없고, 양자내성 ieum1 주소로 잔액을 옮기는 송금만 할 수 있습니다. IEUM Wallet에서 ieum1 계정을 만든 뒤 옮기면 됩니다.'},
    {q:'노드를 내 PC에서 직접 돌릴 수 있나요?',a:'네. ieum-chain 소스를 받아 Rust로 빌드(cargo build --release --locked)하거나 릴리스 파일을 받아 실행합니다. Ubuntu와 Windows 안내가 저장소 README에 있고, RPC는 기본으로 내 PC(127.0.0.1:8989)에서만 열립니다.'},
    {q:'API 키 없이도 RPC를 쓸 수 있나요?',a:'공개 게이트웨이 https://irpc.aah.name 은 키 없이 5초에 5 weight까지 쓸 수 있습니다. 더 많이 쓰려면 API 키를 신청해 X-API-Key 헤더로 보내면 됩니다.'},
    {q:'이음 체인은 절대 안전한가요?',a:'어떤 시스템도 절대 안전을 보장할 수는 없습니다. 이음 체인은 표준화된 양자내성 암호를 쓰고, 남은 전환 항목과 소스를 공개해 누구나 확인할 수 있게 합니다.'},
  ],
  en:[
    {q:'Can a quantum computer really break Bitcoin?',a:'Not with any quantum computer that exists today. In March 2026, Google Quantum AI estimated that breaking Bitcoin signatures (the secp256k1 elliptic curve) could take fewer than 500,000 physical qubits, about 20 times fewer than earlier estimates. Experts disagree on when such a machine could exist.'},
    {q:'Which Bitcoin addresses are at risk first?',a:'Addresses whose public key is already visible on chain: old P2PK outputs, reused addresses that have already sent coins, and Taproot addresses. A quantum computer could derive the private key from an exposed public key.'},
    {q:'What cryptography does IEUM Chain use?',a:'Account transactions are signed with ML-DSA-44 (NIST FIPS 204) and validator blocks with ML-DSA-65. Node-to-node traffic uses a hybrid key exchange that combines X25519 with ML-KEM-768.'},
    {q:'What happens to existing 0x (MetaMask) addresses?',a:'Under the 0x sunset policy, legacy signatures can no longer send to other 0x addresses. They can only move their balance to a quantum-resistant ieum1 address, which you create in IEUM Wallet.'},
    {q:'Can I run an IEUM node on my own PC?',a:'Yes. Build ieum-chain from source with Rust (cargo build --release --locked) or download a release. The repository README covers Ubuntu and Windows, and RPC listens only on your own PC (127.0.0.1:8989) by default.'},
    {q:'Can I use the RPC without an API key?',a:'The public gateway https://irpc.aah.name allows 5 weight per 5 seconds without a key. For more, apply for an API key and send it in the X-API-Key header.'},
    {q:'Is IEUM Chain absolutely secure?',a:'No system can guarantee absolute security. IEUM Chain uses standardized post-quantum cryptography and publishes its source and its remaining migration items so anyone can check them.'},
  ],
  ja:[
    {q:'量子コンピュータは本当にビットコインを破れるのですか？',a:'現在存在する量子コンピュータでは破れません。ただし2026年3月、Google Quantum AIはビットコインの署名（secp256k1楕円曲線）を破るのに必要な物理量子ビットを50万個未満と見積もり、従来の推定より約20分の1に下げました。そのような機械がいつ実現するかは専門家の間でも意見が分かれています。'},
    {q:'どのビットコインアドレスが最初に危険になりますか？',a:'公開鍵がすでにブロックチェーン上に見えているアドレスです。初期のP2PK出力、すでに送金したことのある再利用アドレス、Taprootアドレスが該当します。量子コンピュータは露出した公開鍵から秘密鍵を計算できる可能性があります。'},
    {q:'IEUM Chainはどの暗号を使っていますか？',a:'アカウントの取引はML-DSA-44（NIST FIPS 204）、バリデータのブロックはML-DSA-65で署名します。ノード間の通信はX25519とML-KEM-768を組み合わせたハイブリッド鍵交換を使います。'},
    {q:'既存の0x（MetaMask）アドレスはどうなりますか？',a:'0x廃止ポリシーにより、旧来の署名では他の0xアドレスへ送金できません。残高を耐量子のieum1アドレスへ移すことだけができます。ieum1アドレスはIEUM Walletで作成します。'},
    {q:'自分のPCでIEUMノードを動かせますか？',a:'はい。Rustでieum-chainをソースからビルドする（cargo build --release --locked）か、リリース版をダウンロードします。リポジトリのREADMEにUbuntuとWindowsの手順があり、RPCは初期設定で自分のPC（127.0.0.1:8989）でのみ待ち受けます。'},
    {q:'APIキーなしでRPCを使えますか？',a:'公開ゲートウェイ https://irpc.aah.name はキーなしで5秒あたり重み5まで使えます。それ以上はAPIキーを申請し、X-API-Keyヘッダーで送ってください。'},
    {q:'IEUM Chainは絶対に安全ですか？',a:'絶対の安全を保証できるシステムはありません。IEUM Chainは標準化された耐量子暗号を使い、ソースコードと残りの移行項目を公開して誰でも確認できるようにしています。'},
  ],
  zh:[
    {q:'量子计算机真的能破解比特币吗？',a:'目前现有的量子计算机都做不到。不过在2026年3月，Google Quantum AI估计破解比特币签名（secp256k1椭圆曲线）所需的物理量子比特少于50万个，比以前的估计少了约20倍。至于这样的机器何时出现，专家意见不一。'},
    {q:'哪些比特币地址最先面临风险？',a:'公钥已经在链上可见的地址：早期的P2PK输出、已经发送过币的重复使用地址，以及Taproot地址。量子计算机可能从暴露的公钥推算出私钥。'},
    {q:'IEUM Chain使用什么密码技术？',a:'账户交易用ML-DSA-44（NIST FIPS 204）签名，验证者区块用ML-DSA-65签名。节点之间的通信使用X25519与ML-KEM-768结合的混合密钥交换。'},
    {q:'现有的0x（MetaMask）地址会怎样？',a:'根据0x退役政策，旧签名不能再向其他0x地址转账，只能把余额转到抗量子的ieum1地址。ieum1地址可以在IEUM Wallet中创建。'},
    {q:'可以在自己的电脑上运行IEUM节点吗？',a:'可以。用Rust从源码构建ieum-chain（cargo build --release --locked），或下载发布版本。仓库README包含Ubuntu和Windows的步骤，RPC默认只在你自己的电脑（127.0.0.1:8989）上监听。'},
    {q:'没有API密钥可以使用RPC吗？',a:'公共网关 https://irpc.aah.name 无需密钥即可每5秒使用5个权重。需要更多时请申请API密钥，并放在X-API-Key请求头中发送。'},
    {q:'IEUM Chain绝对安全吗？',a:'没有任何系统能保证绝对安全。IEUM Chain使用标准化的抗量子密码，并公开源码和剩余的迁移事项，任何人都可以查验。'},
  ],
};

export const QUANTUM_SOURCES=[
  {date:'2024-08-13',title:'NIST FIPS 204 · Module-Lattice-Based Digital Signature Standard (ML-DSA)',url:'https://csrc.nist.gov/pubs/fips/204/final'},
  {date:'2026-02-11',title:'Bitcoin BIP-360 (P2MR, Draft) · bitcoin/bips',url:'https://github.com/bitcoin/bips/blob/master/bip-0360.mediawiki'},
  {date:'2026-02-12',title:'Bitcoin Magazine · BIP 360 merged into the BIP repository',url:'https://bitcoinmagazine.com/news/bitcoin-advances-toward-quantum-resistance'},
  {date:'2026-03-31',title:'Google Research · Safeguarding cryptocurrency by disclosing quantum vulnerabilities responsibly',url:'https://research.google/blog/safeguarding-cryptocurrency-by-disclosing-quantum-vulnerabilities-responsibly/'},
  {date:'2026-10-22',title:'FXStreet · The estimates keep falling: why Bitcoin’s quantum countdown is accelerating',url:'https://www.fxstreet.com/cryptocurrencies/news/the-estimates-keep-falling-why-bitcoins-quantum-countdown-is-accelerating-202610221331'},
  {date:'2026-12-04',title:'Securities.io · Bitcoin sell-off and quantum risk warnings',url:'https://www.securities.io/bitcoin-selloff-quantum-risk/'},
];

export function faqLd(lang){
  return {'@context':'https://schema.org','@type':'FAQPage',inLanguage:lang,mainEntity:QUANTUM_FAQ[lang].map(x=>({'@type':'Question',name:x.q,acceptedAnswer:{'@type':'Answer',text:x.a}}))};
}

const ABOUT={ko:['비트코인 양자컴퓨터 위협(Q데이)','양자내성 블록체인'],en:['Bitcoin quantum threat (Q-Day)','Quantum-resistant blockchain'],ja:['ビットコインの量子コンピュータ脅威（Qデー）','耐量子ブロックチェーン'],zh:['比特币量子计算机威胁（Q日）','抗量子区块链']};
export function articleLd(lang,url,headline,description){
  return {'@context':'https://schema.org','@type':'TechArticle',headline,description,inLanguage:lang,url,mainEntityOfPage:url,
    datePublished:QUANTUM_PUBLISHED,dateModified:QUANTUM_MODIFIED,image:'https://iem.aah.name/og-quantum.png',
    author:{'@type':'Organization',name:'C4EI',url:'https://github.com/c4ei'},publisher:{'@type':'Organization',name:'C4EI',url:'https://github.com/c4ei'},
    about:[{'@type':'Thing',name:ABOUT[lang]?.[0]||ABOUT.en[0]},{'@type':'Thing',name:'ML-DSA (FIPS 204)'},{'@type':'Thing',name:ABOUT[lang]?.[1]||ABOUT.en[1]}],
    citation:QUANTUM_SOURCES.map(s=>s.url)};
}

export const SOURCE_CODE_LD={'@context':'https://schema.org','@type':'SoftwareSourceCode',name:'IEUM Chain',codeRepository:REPOS.chain,programmingLanguage:'Rust',license:'https://github.com/c4ei/ieum-chain/blob/main/LICENSE',description:'Quantum-resistant blockchain node (ML-DSA, ML-KEM hybrid) for IEUM Chain, chainId 21004.'};

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function renderFaq(lang){
  return QUANTUM_FAQ[lang].map(x=>`<details class="q-faq"><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('\n');
}
export function renderSources(lang){
  return `<ol class="q-sources">${QUANTUM_SOURCES.map(s=>`<li><time datetime="${s.date}">${s.date}</time> <a href="${s.url}" rel="noopener noreferrer" target="_blank">${esc(s.title)}</a></li>`).join('')}</ol>`;
}
