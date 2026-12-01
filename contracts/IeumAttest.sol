// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title IeumAttest - 이음체인 증명 기록(파일 공증·신원 확인)
/// @notice "누가(attester) 무엇(dataHash)을 언제 증명했나"만 남깁니다. 파일 내용이나 개인정보는 올리지 않습니다.
///         파일 공증은 schema = FILE, subject = 공증한 사람 자신입니다.
/// @dev 이음체인은 거래가 없으면 블록이 생기지 않아 block.timestamp가 실제 시각보다 늦을 수 있습니다.
///      기록 시각은 그 거래가 담긴 블록 시각이라 정확합니다.
contract IeumAttest {
    struct Attestation {
        bytes32 schema;
        address attester;
        address subject;
        bytes32 dataHash;
        uint64 time;
        uint64 expires;   // 0 = 만료 없음
        uint64 revokedAt; // 0 = 유효
    }

    bytes32 public constant FILE = keccak256("ieum.file.v1");
    uint256 public constant MAX_PAGE = 100;

    address public admin;
    uint256 public count;

    mapping(bytes32 => Attestation) private items;
    mapping(bytes32 => bytes32[]) private byHashIndex;
    mapping(address => bytes32[]) private byAttesterIndex;
    mapping(address => bytes32[]) private bySubjectIndex;
    mapping(address => string) public issuerLabel; // 공식 발급자 표시 이름(빈 값 = 일반 사용자)

    event Attested(bytes32 indexed uid, bytes32 indexed schema, address indexed attester, address subject, bytes32 dataHash, uint64 expires);
    event Revoked(bytes32 indexed uid, address indexed attester);
    event IssuerChanged(address indexed issuer, string label);
    event AdminChanged(address admin);

    error EmptyHash();
    error BadExpiry();
    error NotFound();
    error NotAttester();
    error AlreadyRevoked();
    error NotAdmin();
    error LabelTooLong();

    modifier onlyAdmin() { if (msg.sender != admin) revert NotAdmin(); _; }

    constructor() { admin = msg.sender; }

    // ---------- 쓰기 ----------

    function attest(bytes32 schema, address subject, bytes32 dataHash, uint64 expires) public returns (bytes32 uid) {
        if (dataHash == bytes32(0) && schema == FILE) revert EmptyHash();
        if (expires != 0 && expires <= block.timestamp) revert BadExpiry();
        uid = keccak256(abi.encode(block.chainid, address(this), ++count));
        items[uid] = Attestation(schema, msg.sender, subject, dataHash, uint64(block.timestamp), expires, 0);
        if (dataHash != bytes32(0)) byHashIndex[dataHash].push(uid);
        byAttesterIndex[msg.sender].push(uid);
        if (subject != address(0) && subject != msg.sender) bySubjectIndex[subject].push(uid);
        emit Attested(uid, schema, msg.sender, subject, dataHash, expires);
    }

    /// @notice 파일 공증 단축 함수: 내 이름으로 파일 해시를 기록합니다.
    function notarize(bytes32 fileHash) external returns (bytes32) { return attest(FILE, msg.sender, fileHash, 0); }

    function revoke(bytes32 uid) external {
        Attestation storage a = items[uid];
        if (a.attester == address(0)) revert NotFound();
        if (a.attester != msg.sender) revert NotAttester();
        if (a.revokedAt != 0) revert AlreadyRevoked();
        a.revokedAt = uint64(block.timestamp);
        emit Revoked(uid, msg.sender);
    }

    // ---------- 조회 ----------

    function get(bytes32 uid) external view returns (Attestation memory a) {
        a = items[uid];
        if (a.attester == address(0)) revert NotFound();
    }

    function isValid(bytes32 uid) external view returns (bool) {
        Attestation storage a = items[uid];
        return a.attester != address(0) && a.revokedAt == 0 && (a.expires == 0 || a.expires > block.timestamp);
    }

    function byHash(bytes32 dataHash, uint256 start, uint256 limit) external view returns (bytes32[] memory, uint256) { return _page(byHashIndex[dataHash], start, limit); }
    function byAttester(address who, uint256 start, uint256 limit) external view returns (bytes32[] memory, uint256) { return _page(byAttesterIndex[who], start, limit); }
    function bySubject(address who, uint256 start, uint256 limit) external view returns (bytes32[] memory, uint256) { return _page(bySubjectIndex[who], start, limit); }

    function _page(bytes32[] storage list, uint256 start, uint256 limit) private view returns (bytes32[] memory out, uint256 total) {
        total = list.length;
        if (start >= total) return (new bytes32[](0), total);
        if (limit > MAX_PAGE) limit = MAX_PAGE;
        uint256 n = total - start < limit ? total - start : limit;
        out = new bytes32[](n);
        for (uint256 i = 0; i < n; i++) out[i] = list[start + i];
    }

    // ---------- 관리자 ----------

    function setIssuer(address issuer, string calldata label) external onlyAdmin {
        if (bytes(label).length > 64) revert LabelTooLong();
        issuerLabel[issuer] = label;
        emit IssuerChanged(issuer, label);
    }

    function setAdmin(address next) external onlyAdmin {
        admin = next;
        emit AdminChanged(next);
    }
}
