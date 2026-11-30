// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";

/// @title IeumNames - 이음체인 이름 서비스(.ieum)
/// @notice 등록·갱신·주소 연결·역방향 이름을 한 계약에서 처리하는 ENS 축소판입니다.
///         이름 소유권은 ERC-721 토큰(tokenId = uint256(keccak256(이름)))이라 지갑에서 NFT처럼 보이고 옮길 수 있습니다.
/// @dev 이음체인은 거래가 없으면 블록이 생기지 않아 block.timestamp가 실제 시각보다 늦을 수 있습니다.
///      그래서 만료 뒤 유예기간(GRACE)을 두고, 유예기간에는 기존 소유자만 갱신할 수 있게 합니다.
contract IeumNames is ERC721 {
    struct Record { address addr; uint64 expires; }

    uint64 public constant YEAR = 365 days;
    uint64 public constant GRACE = 90 days;
    uint8 public constant MAX_YEARS = 10;

    address public admin;
    address public treasury;
    uint256[5] private yearlyPrice; // [3, 4, 5, 6, 7글자 이상] 짧을수록 비쌈

    mapping(bytes32 => Record) private records;
    mapping(bytes32 => string) private labels;
    mapping(bytes32 => mapping(string => string)) private texts; // 키: _textSlot(id)
    mapping(bytes32 => uint64) private generation; // 재등록 때마다 증가해 이전 텍스트를 무효화
    mapping(bytes32 => bool) public reserved;
    mapping(address => bytes32) private primary;

    event Registered(bytes32 indexed id, string name, address indexed owner, uint64 expires);
    event Renewed(bytes32 indexed id, uint64 expires);
    event AddrChanged(bytes32 indexed id, address addr);
    event TextChanged(bytes32 indexed id, string key, string value);
    event PrimaryChanged(address indexed account, bytes32 indexed id);
    event Reserved(bytes32 indexed id, bool reserved);
    event PricesChanged(uint256[5] prices);
    event AdminChanged(address admin, address treasury);

    error InvalidName();
    error Unavailable();
    error NotOwner();
    error NotAdmin();
    error Expired();
    error BadYears();
    error Underpaid(uint256 required);
    error TransferFailed();

    modifier onlyAdmin() { if (msg.sender != admin) revert NotAdmin(); _; }

    constructor(address treasury_, uint256[5] memory prices) ERC721("IEUM Names", "IEUMNAME") {
        admin = msg.sender;
        treasury = treasury_ == address(0) ? msg.sender : treasury_;
        yearlyPrice = prices;
    }

    // ---------- 조회 ----------

    function idOf(string calldata name) public pure returns (bytes32) { return keccak256(bytes(name)); }

    /// @notice 3~32자, 소문자·숫자·하이픈(처음/끝 제외)만 허용합니다.
    function valid(string calldata name) public pure returns (bool) {
        bytes calldata b = bytes(name);
        if (b.length < 3 || b.length > 32 || b[0] == "-" || b[b.length - 1] == "-") return false;
        for (uint256 i; i < b.length; ++i) {
            bytes1 c = b[i];
            if (!((c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c == "-")) return false;
        }
        return true;
    }

    function price(string calldata name, uint8 years_) public view returns (uint256) {
        if (years_ == 0 || years_ > MAX_YEARS) revert BadYears();
        uint256 len = bytes(name).length;
        return yearlyPrice[len >= 7 ? 4 : len < 3 ? 0 : len - 3] * years_;
    }

    function priceTable() external view returns (uint256[5] memory) { return yearlyPrice; }

    function ownerOfName(string calldata name) public view returns (address) {
        return _ownerOf(uint256(keccak256(bytes(name))));
    }

    function available(string calldata name) public view returns (bool) {
        bytes32 id = keccak256(bytes(name));
        return valid(name) && !reserved[id] && records[id].expires + GRACE <= block.timestamp;
    }

    /// @notice 만료 전이면 연결 주소를, 아니면 0을 돌려줍니다.
    function resolve(string calldata name) external view returns (address) {
        Record storage r = records[keccak256(bytes(name))];
        return r.expires > block.timestamp ? r.addr : address(0);
    }

    function recordOf(string calldata name)
        external view returns (address owner, address addr, uint64 expires, bool active)
    {
        bytes32 id = keccak256(bytes(name));
        Record storage r = records[id];
        return (_ownerOf(uint256(id)), r.addr, r.expires, r.expires > block.timestamp);
    }

    function text(string calldata name, string calldata key) external view returns (string memory) {
        bytes32 id = keccak256(bytes(name));
        return records[id].expires > block.timestamp ? texts[_textSlot(id)][key] : "";
    }

    /// @notice 역방향 이름. 이름이 만료됐거나 더 이상 그 주소를 가리키지 않으면 빈 문자열입니다.
    function nameOf(address account) external view returns (string memory) {
        bytes32 id = primary[account];
        Record storage r = records[id];
        if (id == bytes32(0) || r.expires <= block.timestamp || r.addr != account) return "";
        return labels[id];
    }

    // ---------- 등록·갱신 ----------

    function register(string calldata name, address owner, uint8 years_) external payable returns (uint64) {
        if (!valid(name)) revert InvalidName();
        if (!available(name)) revert Unavailable();
        uint256 cost = price(name, years_);
        if (msg.value < cost) revert Underpaid(cost);
        bytes32 id = keccak256(bytes(name));
        uint64 expires = _create(id, name, owner == address(0) ? msg.sender : owner, years_);
        _settle(cost);
        return expires;
    }

    /// @notice 누구나 대신 갱신할 수 있습니다. 유예기간까지만 가능합니다.
    function renew(string calldata name, uint8 years_) external payable returns (uint64) {
        bytes32 id = keccak256(bytes(name));
        Record storage r = records[id];
        if (_ownerOf(uint256(id)) == address(0) || r.expires + GRACE <= block.timestamp) revert Expired();
        uint256 cost = price(name, years_);
        if (msg.value < cost) revert Underpaid(cost);
        uint64 base = r.expires > block.timestamp ? r.expires : uint64(block.timestamp);
        r.expires = base + YEAR * years_;
        if (r.expires > uint64(block.timestamp) + YEAR * MAX_YEARS) revert BadYears();
        emit Renewed(id, r.expires);
        _settle(cost);
        return r.expires;
    }

    // ---------- 소유자 설정 ----------

    function setAddr(string calldata name, address addr) external {
        bytes32 id = _owned(name);
        records[id].addr = addr;
        emit AddrChanged(id, addr);
    }

    function setText(string calldata name, string calldata key, string calldata value) external {
        bytes32 id = _owned(name);
        if (bytes(key).length > 64 || bytes(value).length > 512) revert InvalidName();
        texts[_textSlot(id)][key] = value;
        emit TextChanged(id, key, value);
    }

    /// @notice 내 주소의 대표 이름을 정합니다. 그 이름의 연결 주소가 내 주소여야 합니다.
    function setPrimary(string calldata name) external {
        bytes32 id = keccak256(bytes(name));
        if (bytes(name).length != 0) {
            Record storage r = records[id];
            if (r.addr != msg.sender || r.expires <= block.timestamp) revert NotOwner();
        } else {
            id = bytes32(0);
        }
        primary[msg.sender] = id;
        emit PrimaryChanged(msg.sender, id);
    }

    // ---------- 관리자 ----------

    function setReserved(string[] calldata names, bool value) external onlyAdmin {
        for (uint256 i; i < names.length; ++i) {
            bytes32 id = keccak256(bytes(names[i]));
            reserved[id] = value;
            emit Reserved(id, value);
        }
    }

    /// @notice 예약어나 이전(마이그레이션) 대상 이름을 무료로 지정 주소에 등록합니다.
    function adminRegister(string calldata name, address owner, uint8 years_) external onlyAdmin returns (uint64) {
        if (!valid(name) || owner == address(0)) revert InvalidName();
        bytes32 id = keccak256(bytes(name));
        if (records[id].expires + GRACE > block.timestamp) revert Unavailable();
        if (years_ == 0 || years_ > MAX_YEARS) revert BadYears();
        return _create(id, name, owner, years_);
    }

    function setPrices(uint256[5] calldata prices) external onlyAdmin {
        yearlyPrice = prices;
        emit PricesChanged(prices);
    }

    function setAdmin(address admin_, address treasury_) external onlyAdmin {
        if (admin_ == address(0) || treasury_ == address(0)) revert NotAdmin();
        admin = admin_;
        treasury = treasury_;
        emit AdminChanged(admin_, treasury_);
    }

    // ---------- 내부 ----------

    function _create(bytes32 id, string calldata name, address owner, uint8 years_) private returns (uint64 expires) {
        ++generation[id]; // 이전 소유자의 텍스트가 새 소유자에게 남지 않도록
        expires = uint64(block.timestamp) + YEAR * years_;
        records[id] = Record(owner, expires);
        uint256 tokenId = uint256(id);
        if (_ownerOf(tokenId) != address(0)) _burn(tokenId); // 유예기간이 지난 이전 토큰 회수
        _mint(owner, tokenId);
        labels[id] = name;
        emit Registered(id, name, owner, expires);
    }

    function _textSlot(bytes32 id) private view returns (bytes32) { return keccak256(abi.encode(id, generation[id])); }

    function _owned(string calldata name) private view returns (bytes32 id) {
        id = keccak256(bytes(name));
        if (_ownerOf(uint256(id)) != msg.sender) revert NotOwner();
        if (records[id].expires <= block.timestamp) revert Expired();
    }

    /// @dev 만료된 이름은 옮길 수 없습니다(발행·회수는 허용).
    function _update(address to, uint256 tokenId, address auth) internal override returns (address from) {
        from = _ownerOf(tokenId);
        if (from != address(0) && to != address(0) && records[bytes32(tokenId)].expires <= block.timestamp) revert Expired();
        return super._update(to, tokenId, auth);
    }

    function tokenURI(uint256 tokenId) public view override returns (string memory) {
        _requireOwned(tokenId);
        string memory full = string.concat(labels[bytes32(tokenId)], ".ieum");
        return string.concat('data:application/json;utf8,{"name":"', full, '","description":"IEUM Name Service ', full, '"}');
    }

    function _settle(uint256 cost) private {
        if (cost > 0) {
            (bool ok, ) = treasury.call{value: cost}("");
            if (!ok) revert TransferFailed();
        }
        uint256 refund = msg.value - cost;
        if (refund > 0) {
            (bool ok, ) = msg.sender.call{value: refund}("");
            if (!ok) revert TransferFailed();
        }
    }
}
