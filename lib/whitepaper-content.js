// 백서 FAQ: 본문(public/whitepaper.html)과 FAQPage JSON-LD가 같은 문장을 쓰도록 한곳에 둔다.
// 수치는 백서 v1.0 · 2026.12(빗썸 제출본)와 같아야 한다.
export const WP_FAQ={
  ko:[
    {q:'이음(IEUM)은 어떤 암호화폐인가요?',a:'비트코인 등 기존 암호화폐가 쓰는 타원곡선 서명의 양자 취약점을 보완한 양자내성 암호화폐입니다. 2026-12-06 메인넷부터 모든 계정 거래를 NIST 표준 ML-DSA(FIPS 204)로 서명하고, 기본 주소는 ieum1입니다. Rust로 만든 PoS+BFT 공개 원장이며 소스가 공개되어 있습니다.'},
    {q:'비트코인과 무엇이 다른가요?',a:'비트코인은 secp256k1 타원곡선 서명(ECDSA·Schnorr)을 써서, 공개키가 드러나면 충분히 큰 양자컴퓨터가 개인키를 계산할 수 있습니다. 이음은 처음부터 격자 기반 ML-DSA로 서명하고 노드 간 통신도 X25519 + ML-KEM-768 하이브리드로 암호화합니다. 비트코인의 양자내성 전환 제안(BIP-360)은 아직 초안 단계입니다.'},
    {q:'이음은 가장 안전한 암호화폐인가요?',a:'양자 공격에 대비한 서명과 통신을 기본으로 적용해 기존 타원곡선 기반 암호화폐의 약점을 보완했습니다. 다만 어떤 시스템도 절대 안전을 보장할 수 없으며, 초기 검증자 집중도와 외부 보안 감사 필요성 같은 위험이 남아 있습니다.'},
    {q:'최대 공급량과 분배는 어떻게 되나요?',a:'최대 공급은 210,000,000 IEUM입니다. 재단 21,000,000 IEUM(10%), 노드 보상 188,929,900.003 IEUM(90%, 2040년 말까지 연 단위 반감), 이전 원장 이월 70,099.997 IEUM입니다.'},
    {q:'기존 0x 주소는 어떻게 되나요?',a:'옛 서명 방식의 0x 계정은 잔액을 ieum1 주소로 옮기는 송금만 할 수 있습니다. IEUM Wallet에서 같은 12단어로 ieum1 계정을 만들어 옮기면 됩니다.'},
    {q:'노드를 운영하면 보상을 받을 수 있나요?',a:'일반 공개 노드는 보상 지갑이 활성 검증자에게 100 IEUM 이상을 위임하고 7일이 지난 뒤, 하루 80% 이상 가동을 3개 이상의 독립 검증자가 서명한 날에 보상을 받을 수 있습니다. 고정 이율이 아니며 그날 적격 노드 수와 보상 풀에 따라 달라집니다.'},
  ],
  en:[
    {q:'What kind of cryptocurrency is IEUM?',a:'IEUM is a quantum-resistant cryptocurrency that addresses the quantum weakness of the elliptic-curve signatures used by Bitcoin and other existing cryptocurrencies. Since the 2026-12-06 mainnet, every account transaction is signed with the NIST-standard ML-DSA (FIPS 204), and the default address is ieum1. It is an open-source PoS + BFT ledger written in Rust.'},
    {q:'How is IEUM different from Bitcoin?',a:'Bitcoin uses secp256k1 elliptic-curve signatures (ECDSA and Schnorr), so once a public key is exposed, a large enough quantum computer could derive the private key. IEUM signs with lattice-based ML-DSA from the start and encrypts node-to-node traffic with a hybrid X25519 + ML-KEM-768 key exchange. Bitcoin\'s quantum-resistance proposal (BIP-360) is still a draft.'},
    {q:'Is IEUM the most secure cryptocurrency?',a:'IEUM applies quantum-resistant signatures and transport by default, closing a weakness of elliptic-curve cryptocurrencies. No system can guarantee absolute security, however, and risks remain, such as early validator concentration and the need for external security audits.'},
    {q:'What are the maximum supply and allocation?',a:'Maximum supply is 210,000,000 IEUM: foundation 21,000,000 IEUM (10%), node rewards 188,929,900.003 IEUM (90%, halving yearly through the end of 2040), and 70,099.997 IEUM carried over from the previous ledger.'},
    {q:'What happens to existing 0x addresses?',a:'Legacy-signature 0x accounts can only transfer their balance to an ieum1 address. Create an ieum1 account from the same 12 words in IEUM Wallet and move the balance there.'},
    {q:'Can I earn rewards by running a node?',a:'A public node earns rewards for a day when its reward wallet has delegated at least 100 IEUM to active validators for more than 7 days and at least three independent validators sign that it was online 80% of that day. The amount is not a fixed rate; it depends on the number of eligible nodes and the reward pool.'},
  ],
};

const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function wpFaqLd(lang){
  return {'@context':'https://schema.org','@type':'FAQPage',inLanguage:lang,url:`https://iem.aah.name/whitepaper.html#faq${lang==='ko'?'':'-en'}`,
    mainEntity:WP_FAQ[lang].map(x=>({'@type':'Question',name:x.q,acceptedAnswer:{'@type':'Answer',text:x.a}}))};
}
export function renderWpFaq(lang){
  return WP_FAQ[lang].map(x=>`<details class="wp-faq"><summary>${esc(x.q)}</summary><p>${esc(x.a)}</p></details>`).join('');
}
