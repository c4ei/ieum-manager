// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title MatchEscrow — 게임 대전 판돈 에스크로
/// @notice 두 플레이어가 같은 금액을 걸고, 게임 서버(심판)의 서명으로 승자에게 지급합니다.
///  1) 방장이 open(matchId, 상대, 기한) + 판돈
///  2) 상대가 join(matchId) + 같은 판돈
///  3) 경기 후 누구나 settle(matchId, 승자, 심판서명) 제출 → 승자가 판돈 전부(수수료 제외)
///     승자 = address(0) 이면 무승부로 각자 환불
///  4) 기한까지 결과가 없으면 expire 로 각자 환불, 상대가 안 들어오면 방장이 cancel
/// @dev 심판 서명 내용: keccak256(abi.encode(chainid, 이 계약 주소, matchId, winner)) 에 EIP-191 접두어
contract MatchEscrow {
    enum State { None, Open, Live, Closed }

    struct Match {
        address p1;
        address p2;       // open 때 0 이면 아무나 참가
        uint96 deadline;
        uint256 stake;
        State state;
    }

    address public owner;
    address public referee;   // 게임 서버 서명 지갑
    address public feeTo;
    uint16 public feeBps;     // 최대 10%
    mapping(bytes32 => Match) public matches;
    mapping(address => uint256) public pending;

    event Opened(bytes32 indexed id, address indexed p1, address p2, uint256 stake, uint256 deadline);
    event Joined(bytes32 indexed id, address indexed p2);
    event Settled(bytes32 indexed id, address indexed winner, uint256 prize, uint256 fee);
    event Cancelled(bytes32 indexed id);
    event Expired(bytes32 indexed id);
    event Config(address referee, address feeTo, uint16 feeBps);

    error BadInput();
    error BadState();
    error NotAllowed();
    error TooEarly();
    error BadSignature();

    constructor(address _referee, address _feeTo, uint16 _feeBps) {
        owner = msg.sender;
        _config(_referee, _feeTo, _feeBps);
    }

    function setConfig(address _referee, address _feeTo, uint16 _feeBps) external {
        if (msg.sender != owner) revert NotAllowed();
        _config(_referee, _feeTo, _feeBps);
    }

    function open(bytes32 id, address opponent, uint256 deadline) external payable {
        if (matches[id].state != State.None) revert BadState();
        if (msg.value == 0 || opponent == msg.sender || deadline <= block.timestamp || deadline > type(uint96).max) revert BadInput();
        matches[id] = Match(msg.sender, opponent, uint96(deadline), msg.value, State.Open);
        emit Opened(id, msg.sender, opponent, msg.value, deadline);
    }

    function join(bytes32 id) external payable {
        Match storage m = matches[id];
        if (m.state != State.Open || block.timestamp > m.deadline) revert BadState();
        if (msg.sender == m.p1 || (m.p2 != address(0) && msg.sender != m.p2)) revert NotAllowed();
        if (msg.value != m.stake) revert BadInput();
        m.p2 = msg.sender;
        m.state = State.Live;
        emit Joined(id, msg.sender);
    }

    function cancel(bytes32 id) external {
        Match storage m = matches[id];
        if (m.state != State.Open) revert BadState();
        if (msg.sender != m.p1) revert NotAllowed();
        m.state = State.Closed;
        emit Cancelled(id);
        _pay(m.p1, m.stake);
    }

    function settle(bytes32 id, address winner, bytes calldata signature) external {
        Match storage m = matches[id];
        if (m.state != State.Live) revert BadState();
        if (winner != address(0) && winner != m.p1 && winner != m.p2) revert BadInput();
        if (_recover(resultHash(id, winner), signature) != referee) revert BadSignature();
        m.state = State.Closed;
        if (winner == address(0)) {
            emit Settled(id, address(0), 0, 0);
            _pay(m.p1, m.stake);
            _pay(m.p2, m.stake);
            return;
        }
        uint256 pot = m.stake * 2;
        uint256 fee = pot * feeBps / 10_000;
        emit Settled(id, winner, pot - fee, fee);
        if (fee > 0) _pay(feeTo, fee);
        _pay(winner, pot - fee);
    }

    function expire(bytes32 id) external {
        Match storage m = matches[id];
        if (m.state != State.Live) revert BadState();
        if (block.timestamp <= m.deadline) revert TooEarly();
        m.state = State.Closed;
        emit Expired(id);
        _pay(m.p1, m.stake);
        _pay(m.p2, m.stake);
    }

    function withdraw() external {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert NotAllowed();
        pending[msg.sender] = 0;
        (bool ok,) = msg.sender.call{value: amount}("");
        if (!ok) revert NotAllowed();
    }

    /// @notice 게임 서버가 서명할 해시(eth_sign / signMessage 에 32바이트 그대로 넣음)
    function resultHash(bytes32 id, address winner) public view returns (bytes32) {
        return keccak256(abi.encode(block.chainid, address(this), id, winner));
    }

    function _config(address _referee, address _feeTo, uint16 _feeBps) private {
        if (_referee == address(0) || _feeBps > 1_000 || (_feeBps > 0 && _feeTo == address(0))) revert BadInput();
        referee = _referee;
        feeTo = _feeTo;
        feeBps = _feeBps;
        emit Config(_referee, _feeTo, _feeBps);
    }

    function _recover(bytes32 hash, bytes calldata sig) private pure returns (address) {
        if (sig.length != 65) revert BadSignature();
        bytes32 r = bytes32(sig[0:32]);
        bytes32 s = bytes32(sig[32:64]);
        uint8 v = uint8(sig[64]);
        // 서명 변조(malleability) 방지
        if (uint256(s) > 0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0 || (v != 27 && v != 28)) revert BadSignature();
        address a = ecrecover(keccak256(abi.encodePacked("\x19Ethereum Signed Message:\n32", hash)), v, r, s);
        if (a == address(0)) revert BadSignature();
        return a;
    }

    function _pay(address to, uint256 amount) private {
        (bool ok,) = to.call{value: amount, gas: 30_000}("");
        if (!ok) pending[to] += amount;
    }
}
