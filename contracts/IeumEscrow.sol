// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IeumEscrow — 이음 안전거래
/// @notice 구매자가 IEUM을 맡기고(create), 받으면 구매확정(release)해 판매자에게 보냅니다.
///  - 판매자는 언제든 환불(refund)하거나 구매확정 기한을 늘릴(extend) 수 있습니다.
///  - 기한이 지나도록 구매확정·분쟁이 없으면 판매자가 대금을 받아 갑니다(claim, 자동 구매확정).
///  - 중재자를 정했다면 구매자는 기한 전에 분쟁을 걸 수 있고(dispute), 중재자가 금액을 나눕니다(resolve).
///  - 받는 쪽 송금이 실패하면 금액을 쌓아 두고 나중에 직접 찾아갑니다(withdraw).
contract IeumEscrow {
    enum State { None, Funded, Disputed, Released, Refunded, Resolved }

    struct Deal {
        address buyer;
        address seller;
        address arbiter; // 0 이면 분쟁 없음
        uint64 created;
        uint64 deadline; // 자동 구매확정 시각(유닉스 초)
        uint64 closed;
        State state;
        uint256 amount;
        uint256 toSeller; // 끝난 뒤 판매자에게 간 금액
        string title;     // 공개 기록이라 개인정보 X
    }

    uint64 public constant MIN_DURATION = 1 hours;
    uint64 public constant MAX_DURATION = 365 days;
    uint256 public constant MAX_TITLE = 80;
    uint256 public constant MAX_PAGE = 100;

    uint256 public count;
    mapping(uint256 => Deal) private deals;
    mapping(address => uint256[]) private partyDeals;
    mapping(address => uint256) public pending;

    event Created(uint256 indexed id, address indexed buyer, address indexed seller, address arbiter, uint256 amount, uint64 deadline, string title);
    event Released(uint256 indexed id, address by);
    event Refunded(uint256 indexed id, address by);
    event Disputed(uint256 indexed id);
    event Resolved(uint256 indexed id, uint256 toSeller, uint256 toBuyer);
    event Extended(uint256 indexed id, uint64 deadline);
    event Pending(address indexed to, uint256 amount);
    event Withdrawn(address indexed to, uint256 amount);

    error NoValue();
    error BadParty();
    error BadDuration();
    error TitleTooLong();
    error NotFound();
    error NotAllowed();
    error WrongState();
    error TooEarly();
    error TooLate();
    error BadAmount();
    error NothingToWithdraw();
    error TransferFailed();

    bool private locked;
    modifier nonReentrant() { if (locked) revert NotAllowed(); locked = true; _; locked = false; }

    function create(address seller, address arbiter, uint64 duration, string calldata title) external payable returns (uint256 id) {
        if (msg.value == 0) revert NoValue();
        if (seller == address(0) || seller == msg.sender || arbiter == msg.sender || arbiter == seller) revert BadParty();
        if (duration < MIN_DURATION || duration > MAX_DURATION) revert BadDuration();
        if (bytes(title).length > MAX_TITLE) revert TitleTooLong();
        id = ++count;
        uint64 deadline = uint64(block.timestamp) + duration;
        deals[id] = Deal(msg.sender, seller, arbiter, uint64(block.timestamp), deadline, 0, State.Funded, msg.value, 0, title);
        partyDeals[msg.sender].push(id);
        partyDeals[seller].push(id);
        if (arbiter != address(0)) partyDeals[arbiter].push(id);
        emit Created(id, msg.sender, seller, arbiter, msg.value, deadline, title);
    }

    /// 구매확정: 구매자(분쟁 중에도 가능)
    function release(uint256 id) external nonReentrant {
        Deal storage d = _open(id);
        if (msg.sender != d.buyer) revert NotAllowed();
        _close(d, State.Released, d.amount);
        emit Released(id, msg.sender);
    }

    /// 환불: 판매자(분쟁 중에도 가능)
    function refund(uint256 id) external nonReentrant {
        Deal storage d = _open(id);
        if (msg.sender != d.seller) revert NotAllowed();
        _close(d, State.Refunded, 0);
        emit Refunded(id, msg.sender);
    }

    /// 자동 구매확정: 기한이 지났고 분쟁이 없으면 판매자가 받아 갑니다.
    function claim(uint256 id) external nonReentrant {
        Deal storage d = _open(id);
        if (msg.sender != d.seller) revert NotAllowed();
        if (d.state != State.Funded) revert WrongState();
        if (block.timestamp < d.deadline) revert TooEarly();
        _close(d, State.Released, d.amount);
        emit Released(id, msg.sender);
    }

    function dispute(uint256 id) external {
        Deal storage d = _open(id);
        if (msg.sender != d.buyer || d.arbiter == address(0)) revert NotAllowed();
        if (d.state != State.Funded) revert WrongState();
        if (block.timestamp >= d.deadline) revert TooLate();
        d.state = State.Disputed;
        emit Disputed(id);
    }

    /// 중재: 판매자 몫을 정하면 나머지는 구매자에게 돌아갑니다.
    function resolve(uint256 id, uint256 toSeller) external nonReentrant {
        Deal storage d = _open(id);
        if (msg.sender != d.arbiter) revert NotAllowed();
        if (d.state != State.Disputed) revert WrongState();
        if (toSeller > d.amount) revert BadAmount();
        uint256 toBuyer = d.amount - toSeller;
        _close(d, State.Resolved, toSeller);
        emit Resolved(id, toSeller, toBuyer);
    }

    /// 판매자가 구매확정 기한을 늘려 줍니다(줄일 수는 없음).
    function extend(uint256 id, uint64 more) external {
        Deal storage d = _open(id);
        if (msg.sender != d.seller) revert NotAllowed();
        if (d.state != State.Funded) revert WrongState();
        uint64 base = d.deadline > block.timestamp ? d.deadline : uint64(block.timestamp);
        if (more < MIN_DURATION || base + more > block.timestamp + MAX_DURATION) revert BadDuration();
        d.deadline = base + more;
        emit Extended(id, d.deadline);
    }

    function withdraw() external nonReentrant {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert NothingToWithdraw();
        pending[msg.sender] = 0;
        (bool ok, ) = msg.sender.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Withdrawn(msg.sender, amount);
    }

    function get(uint256 id) external view returns (Deal memory) {
        if (id == 0 || id > count) revert NotFound();
        return deals[id];
    }

    /// 지갑이 구매자·판매자·중재자로 참여한 거래(오래된 순)
    function dealsOf(address who, uint256 start, uint256 limit) external view returns (uint256[] memory ids, Deal[] memory items, uint256 total) {
        uint256[] storage all = partyDeals[who];
        total = all.length;
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        uint256 n = start >= total ? 0 : (total - start < limit ? total - start : limit);
        ids = new uint256[](n);
        items = new Deal[](n);
        for (uint256 i = 0; i < n; i++) { ids[i] = all[start + i]; items[i] = deals[ids[i]]; }
    }

    function _open(uint256 id) private view returns (Deal storage d) {
        if (id == 0 || id > count) revert NotFound();
        d = deals[id];
        if (d.state != State.Funded && d.state != State.Disputed) revert WrongState();
    }

    function _close(Deal storage d, State state, uint256 toSeller) private {
        uint256 toBuyer = d.amount - toSeller;
        d.state = state;
        d.closed = uint64(block.timestamp);
        d.toSeller = toSeller;
        if (toSeller > 0) _pay(d.seller, toSeller);
        if (toBuyer > 0) _pay(d.buyer, toBuyer);
    }

    // 받는 쪽이 거절해도 거래가 막히지 않게, 실패하면 pending 에 쌓습니다.
    function _pay(address to, uint256 amount) private {
        (bool ok, ) = to.call{value: amount, gas: 50_000}("");
        if (!ok) { pending[to] += amount; emit Pending(to, amount); }
    }
}
