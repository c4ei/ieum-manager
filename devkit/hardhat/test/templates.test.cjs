const { ethers, E, signers, deploy, balance, now, increaseTime, reverts, assert } = require('./helpers.cjs');

describe('IeumToken', () => {
  it('발행·전송·위임 전송', async () => {
    const [own, a, b, c] = await signers();
    const t = await deploy('IeumToken', ['Study Coin', 'STC', 1000]);
    assert.equal(await t.totalSupply(), E('1000'));
    await (await t.transfer(a.address, E('10'))).wait();
    await reverts(t, t.connect(a).mint.staticCall(a.address, 1), 'NotOwner');
    await (await t.connect(a).approve(b.address, E('3'))).wait();
    await (await t.connect(b).transferFrom(a.address, c.address, E('3'))).wait();
    await reverts(t, t.connect(b).transferFrom.staticCall(a.address, c.address, 1), 'InsufficientAllowance');
  });
});

describe('IeumBadge', () => {
  it('발급·양도 불가·본인 소각', async () => {
    const [, a, b] = await signers();
    const g = await deploy('IeumBadge', ['IEUM Quest', 'IQB']);
    await reverts(g, g.award.staticCall(a.address, 1), 'UnknownKind');
    await (await g.setKind(1, 'ipfs://quest-1')).wait();
    await (await g.award(a.address, 1)).wait();
    assert.equal(await g.hasBadge(a.address, 1), true);
    await reverts(g, g.award.staticCall(a.address, 1), 'AlreadyHasBadge');
    await reverts(g, g.connect(a).transferFrom.staticCall(a.address, b.address, 1), 'Soulbound');
    await reverts(g, g.connect(b).burn.staticCall(1), 'NotHolder');
    await (await g.connect(a).burn(1)).wait();
    assert.equal(await g.balanceOf(a.address), 0n);
  });
});

describe('GameItems', () => {
  it('공급 한도·귀속템·승인 거래', async () => {
    const [, a, b] = await signers();
    const gi = await deploy('GameItems', ['https://game.example/items/{id}.json']);
    await (await gi.createItem(1, true, 100)).wait(); // 거래 가능, 최대 100개
    await (await gi.createItem(2, false, 0)).wait(); // 귀속템, 무제한
    await (await gi.mint(a.address, 1, 5)).wait();
    await (await gi.mint(a.address, 2, 1)).wait();
    await reverts(gi, gi.mint.staticCall(a.address, 1, 96), 'SupplyExceeded');
    await reverts(gi, gi.connect(a).mint.staticCall(a.address, 1, 1), 'NotMinter');
    await (await gi.connect(a).safeTransferFrom(a.address, b.address, 1, 2, '0x')).wait();
    assert.equal(await gi.balanceOf(b.address, 1), 2n);
    await reverts(gi, gi.connect(a).safeTransferFrom.staticCall(a.address, b.address, 2, 1, '0x'), 'NotTradable');
    await reverts(gi, gi.connect(b).safeTransferFrom.staticCall(a.address, b.address, 1, 1, '0x'), 'NotAuthorized');
  });
});

describe('Escrow', () => {
  it('구매 확정·분쟁 중재·기한 환불', async () => {
    const [, a, b, c] = await signers();
    const es = await deploy('Escrow');
    const deadline = (await now()) + 3600;
    await (await es.connect(a).create(b.address, c.address, deadline, ethers.id('order-1'), { value: E('1') })).wait();
    const b0 = await balance(b);
    await (await es.connect(a).release(1)).wait();
    assert.equal((await balance(b)) - b0, E('1'));

    await (await es.connect(a).create(b.address, c.address, deadline, ethers.ZeroHash, { value: E('2') })).wait();
    await (await es.connect(b).dispute(2)).wait();
    const a1 = await balance(a);
    await (await es.connect(c).resolve(2, 2500)).wait(); // 판매자 25%
    assert.equal((await balance(a)) - a1, E('1.5'));

    await (await es.connect(a).create(b.address, ethers.ZeroAddress, deadline, ethers.ZeroHash, { value: E('1') })).wait();
    await reverts(es, es.expire.staticCall(3), 'TooEarly');
    await increaseTime(3700);
    const a2 = await balance(a);
    await (await es.connect(c).expire(3)).wait();
    assert.equal((await balance(a)) - a2, E('1'));
  });
});

describe('MatchEscrow', () => {
  it('게임 서버 서명으로 승자 지급·무승부·만료', async () => {
    const [, a, b, c] = await signers();
    const referee = ethers.Wallet.createRandom(); // 실제로는 게임 서버 지갑
    const m = await deploy('MatchEscrow', [referee.address, c.address, 500]);
    const sign = async (id, w, key = referee) => key.signMessage(ethers.getBytes(await m.resultHash(id, w)));

    const id = ethers.id('match-1');
    await (await m.connect(a).open(id, ethers.ZeroAddress, (await now()) + 600, { value: E('1') })).wait();
    await reverts(m, m.connect(b).join.staticCall(id, { value: E('0.5') }), 'BadInput');
    await (await m.connect(b).join(id, { value: E('1') })).wait();
    await reverts(m, m.settle.staticCall(id, b.address, await sign(id, b.address, ethers.Wallet.createRandom())), 'BadSignature');
    const bb = await balance(b);
    await (await m.connect(a).settle(id, b.address, await sign(id, b.address))).wait();
    assert.equal((await balance(b)) - bb, E('1.9')); // 수수료 5%

    const draw = ethers.id('match-2');
    await (await m.connect(a).open(draw, b.address, (await now()) + 600, { value: E('1') })).wait();
    await (await m.connect(b).join(draw, { value: E('1') })).wait();
    const b2 = await balance(b);
    await (await m.connect(c).settle(draw, ethers.ZeroAddress, await sign(draw, ethers.ZeroAddress))).wait();
    assert.equal((await balance(b)) - b2, E('1'));

    const late = ethers.id('match-3');
    await (await m.connect(a).open(late, ethers.ZeroAddress, (await now()) + 600, { value: E('1') })).wait();
    await (await m.connect(b).join(late, { value: E('1') })).wait();
    await reverts(m, m.expire.staticCall(late), 'TooEarly');
    await increaseTime(700);
    await (await m.expire(late)).wait();
  });
});
