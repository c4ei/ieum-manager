// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title Escrow — 구매자 보호 에스크로
/// @notice 구매자가 IEUM 을 맡기고(create), 물건·서비스를 받으면 판매자에게 풀어 줍니다(release).
///  - 판매자는 스스로 환불할 수 있습니다(refund).
///  - 중재자를 지정했다면 어느 쪽이든 분쟁을 걸 수 있고, 중재자가 비율로 나눕니다(resolve).
///  - 기한이 지나도록 release 되지 않으면(분쟁 중 제외) 누구나 구매자에게 돌려줄 수 있습니다(expire).
contract Escrow {
    enum State { None, Funded, Disputed, Closed }

    struct Deal {
        address buyer;
        address seller;
        address arbiter;   // 0 이면 분쟁 없음
        uint96 deadline;   // 유닉스 초
        uint256 amount;
        bytes32 memo;      // 주문 번호 해시 등(개인정보 X)
        State state;
    }

    uint256 public nextId = 1;
    mapping(uint256 => Deal) public deals;
    mapping(address => uint256) public pending; // 받는 쪽 송금이 실패했을 때 쌓아 두는 금액

    event Created(uint256 indexed id, address indexed buyer, address indexed seller, address arbiter, uint256 amount, uint256 deadline, bytes32 memo);
    event Released(uint256 indexed id);
    event Refunded(uint256 indexed id);
    event Disputed(uint256 indexed id, address by);
    event Resolved(uint256 indexed id, uint256 toSeller, uint256 toBuyer);
    event Expired(uint256 indexed id);
    event Withdrawn(address indexed to, uint256 amount);

    error BadInput();
    error BadState();
    error NotAllowed();
    error TooEarly();
    error NothingToWithdraw();

    function create(address seller, address arbiter, uint256 deadline, bytes32 memo) external payable returns (uint256 id) {
        if (msg.value == 0 || seller == address(0) || seller == msg.sender || arbiter == msg.sender || arbiter == seller) revert BadInput();
        if (deadline <= block.timestamp || deadline > type(uint96).max) revert BadInput();
        id = nextId++;
        deals[id] = Deal(msg.sender, seller, arbiter, uint96(deadline), msg.value, memo, State.Funded);
        emit Created(id, msg.sender, seller, arbiter, msg.value, deadline, memo);
    }

    function release(uint256 id) external {
        Deal storage d = deals[id];
        if (d.state != State.Funded) revert BadState();
        if (msg.sender != d.buyer) revert NotAllowed();
        d.state = State.Closed;
        emit Released(id);
        _pay(d.seller, d.amount);
    }

    function refund(uint256 id) external {
        Deal storage d = deals[id];
        if (d.state != State.Funded && d.state != State.Disputed) revert BadState();
        if (msg.sender != d.seller) revert NotAllowed();
        d.state = State.Closed;
        emit Refunded(id);
        _pay(d.buyer, d.amount);
    }

    function dispute(uint256 id) external {
        Deal storage d = deals[id];
        if (d.state != State.Funded) revert BadState();
        if (d.arbiter == address(0) || (msg.sender != d.buyer && msg.sender != d.seller)) revert NotAllowed();
        d.state = State.Disputed;
        emit Disputed(id, msg.sender);
    }

    /// @param sellerBps 판매자 몫(1만 분율). 10000 = 전부 판매자, 0 = 전부 구매자.
    function resolve(uint256 id, uint256 sellerBps) external {
        Deal storage d = deals[id];
        if (d.state != State.Disputed) revert BadState();
        if (msg.sender != d.arbiter) revert NotAllowed();
        if (sellerBps > 10_000) revert BadInput();
        d.state = State.Closed;
        uint256 toSeller = d.amount * sellerBps / 10_000;
        uint256 toBuyer = d.amount - toSeller;
        emit Resolved(id, toSeller, toBuyer);
        if (toSeller > 0) _pay(d.seller, toSeller);
        if (toBuyer > 0) _pay(d.buyer, toBuyer);
    }

    function expire(uint256 id) external {
        Deal storage d = deals[id];
        if (d.state != State.Funded) revert BadState();
        if (block.timestamp <= d.deadline) revert TooEarly();
        d.state = State.Closed;
        emit Expired(id);
        _pay(d.buyer, d.amount);
    }

    function withdraw() external {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pending[msg.sender] = 0;
        emit Withdrawn(msg.sender, amount);
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert NotAllowed();
    }

    // 상태를 먼저 바꾼 뒤 보내고, 실패하면 pending 에 쌓아 두어 거래가 막히지 않게 합니다.
    function _pay(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount, gas: 30_000}("");
        if (!ok) pending[to] += amount;
    }
}
