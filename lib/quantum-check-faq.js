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
 ],
 "ja": [
  {
   "q": "この結果は信頼できますか？",
   "a": "公開されたブロックチェーン情報（取引履歴と残高）を読み、決まったルールで判断した推定です。ウォレットによってアドレスの使い方が違うため、実際のリスクとは異なる場合があります。投資助言ではありません。"
  },
  {
   "q": "今すぐビットコインを移すべきですか？",
   "a": "いいえ。現在公開されている量子コンピュータでビットコインの署名を破ることはできず、いつ可能になるかは専門家の間でも意見が分かれています。このツールは理解と備えのためのものです。"
  },
  {
   "q": "送金したことのあるアドレスはなぜ危険度が高いのですか？",
   "a": "送金すると、署名とともに公開鍵がブロックチェーンに永久に残ります。十分に大きな量子コンピュータはそこから秘密鍵を計算できると考えられています。"
  },
  {
   "q": "Taproot（bc1p）アドレスはなぜ危険度が高く出るのですか？",
   "a": "Taprootアドレスはアドレス自体に公開鍵が含まれているため、一度も送金していなくても公開鍵が露出しています。"
  },
  {
   "q": "入力したアドレスは保存されますか？",
   "a": "いいえ。同じ問い合わせに素早く答えるため、結果をサーバーのメモリに5分間だけ置き、その後破棄します。"
  }
 ],
 "zh": [
  {
   "q": "这个结果可信吗？",
   "a": "这是根据公开的区块链数据（交易记录和余额）按固定规则得出的估计。不同钱包使用地址的方式不同，实际风险可能有所不同。这不是投资建议。"
  },
  {
   "q": "我需要马上转移比特币吗？",
   "a": "不需要。目前公开的量子计算机都无法破解比特币签名，至于何时可能做到，专家意见不一。这个工具帮助你了解并提前做好准备。"
  },
  {
   "q": "为什么发送过币的地址风险更高？",
   "a": "发送时，公钥会随签名永久留在区块链上。足够大的量子计算机预计能够从中推算出私钥。"
  },
  {
   "q": "为什么Taproot（bc1p）地址显示高风险？",
   "a": "Taproot地址本身就包含公钥，所以即使从未发送过，公钥也是暴露的。"
  },
  {
   "q": "你们会保存我输入的地址吗？",
   "a": "不会。为了快速回答重复查询，结果只在服务器内存中保留5分钟，然后丢弃。"
  }
 ]
};
