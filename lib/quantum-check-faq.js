// /quantum/check FAQ. 본문(public/*quantum-check.html)과 FAQPage JSON-LD가 같은 문장을 쓴다. 바꾸면 두 HTML도 같이 고친다.
export const QC_FAQ={
 "ko": [
  {
   "q": "이 결과를 믿어도 되나요?",
   "a": "공개된 블록체인 정보(거래 내역·잔액)를 읽어 정해진 규칙으로 판단한 추정이에요. 지갑마다 주소를 쓰는 방식이 달라 실제 위험과 다를 수 있고, 투자 조언이 아니에요."
  },
  {
   "q": "지금 당장 비트코인을 옮겨야 하나요?",
   "a": "아니요. 지금 공개된 양자컴퓨터로는 비트코인 서명을 깰 수 없어요. 언제 가능해질지는 전문가마다 의견이 달라요. 미리 알고 대비하자는 도구예요."
  },
  {
   "q": "왜 보낸 적이 있으면 위험한가요?",
   "a": "보낼 때 서명과 함께 공개키가 블록체인에 영구히 남아요. 충분히 큰 양자컴퓨터가 생기면 그 공개키로 개인키를 계산할 수 있다고 알려져 있어요."
  },
  {
   "q": "Taproot(bc1p) 주소는 왜 위험이 높게 나오나요?",
   "a": "Taproot 주소는 주소 자체에 공개키가 들어 있어서, 보낸 적이 없어도 공개키가 드러나 있어요."
  },
  {
   "q": "입력한 주소를 저장하나요?",
   "a": "저장하지 않아요. 같은 주소를 짧은 시간 다시 물으면 빠르게 답하려고 서버 메모리에 5분만 두고 지워요."
  }
 ],
 "en": [
  {
   "q": "Can I trust this result?",
   "a": "It is an estimate made with fixed rules from public blockchain data (transactions and balances). Wallets use addresses differently, so real risk may differ. It is not investment advice."
  },
  {
   "q": "Do I need to move my bitcoin right now?",
   "a": "No. No publicly known quantum computer can break Bitcoin signatures today, and experts disagree on when one could. This tool helps you understand and prepare."
  },
  {
   "q": "Why is an address that has sent coins riskier?",
   "a": "Sending puts the public key on the blockchain permanently with the signature. A large enough quantum computer is expected to be able to derive the private key from it."
  },
  {
   "q": "Why do Taproot (bc1p) addresses show high risk?",
   "a": "A Taproot address contains a public key in the address itself, so the key is exposed even if nothing has been sent from it."
  },
  {
   "q": "Do you store the addresses I enter?",
   "a": "No. To answer repeat questions quickly, a result is kept in server memory for 5 minutes and then discarded."
  }
 ]
};
