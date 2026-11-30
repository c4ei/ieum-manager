// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title IeumBadge — 양도할 수 없는 배지(소울바운드, ERC-5192)
/// @notice 발급자가 주소에 배지를 주고, 받은 사람은 옮길 수 없습니다. 본인은 버릴(burn) 수 있습니다.
/// @dev 개인정보는 넣지 마세요. tokenURI 에는 배지 종류·설명 같은 공개 정보만 둡니다.
contract IeumBadge {
    string public name;
    string public symbol;
    address public issuer;
    uint256 public nextId = 1;

    mapping(uint256 => address) public ownerOf;
    mapping(address => uint256) public balanceOf;
    mapping(uint256 => uint256) public kindOf;          // 토큰 → 배지 종류
    mapping(address => mapping(uint256 => uint256)) public badgeOf; // 주소·종류 → 토큰(0이면 없음)
    mapping(uint256 => string) public kindURI;           // 종류별 메타데이터 URI

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);
    event Locked(uint256 tokenId);
    event KindSet(uint256 indexed kind, string uri);
    event IssuerChanged(address indexed previousIssuer, address indexed newIssuer);

    error NotIssuer();
    error NotHolder();
    error ZeroAddress();
    error AlreadyHasBadge();
    error UnknownKind();
    error Soulbound();

    modifier onlyIssuer() {
        if (msg.sender != issuer) revert NotIssuer();
        _;
    }

    constructor(string memory _name, string memory _symbol) {
        name = _name;
        symbol = _symbol;
        issuer = msg.sender;
        emit IssuerChanged(address(0), msg.sender);
    }

    function setKind(uint256 kind, string calldata uri) external onlyIssuer {
        if (kind == 0) revert UnknownKind();
        kindURI[kind] = uri;
        emit KindSet(kind, uri);
    }

    /// @notice 같은 종류 배지는 주소당 하나만 줄 수 있습니다.
    function award(address to, uint256 kind) external onlyIssuer returns (uint256 tokenId) {
        if (to == address(0)) revert ZeroAddress();
        if (bytes(kindURI[kind]).length == 0) revert UnknownKind();
        if (badgeOf[to][kind] != 0) revert AlreadyHasBadge();
        tokenId = nextId++;
        ownerOf[tokenId] = to;
        kindOf[tokenId] = kind;
        badgeOf[to][kind] = tokenId;
        balanceOf[to] += 1;
        emit Transfer(address(0), to, tokenId);
        emit Locked(tokenId);
    }

    function burn(uint256 tokenId) external {
        address holder = ownerOf[tokenId];
        if (holder != msg.sender && msg.sender != issuer) revert NotHolder();
        delete badgeOf[holder][kindOf[tokenId]];
        delete ownerOf[tokenId];
        delete kindOf[tokenId];
        balanceOf[holder] -= 1;
        emit Transfer(holder, address(0), tokenId);
    }

    function hasBadge(address who, uint256 kind) external view returns (bool) {
        return badgeOf[who][kind] != 0;
    }

    function tokenURI(uint256 tokenId) external view returns (string memory) {
        if (ownerOf[tokenId] == address(0)) revert UnknownKind();
        return kindURI[kindOf[tokenId]];
    }

    function locked(uint256 tokenId) external view returns (bool) {
        if (ownerOf[tokenId] == address(0)) revert UnknownKind();
        return true;
    }

    function setIssuer(address newIssuer) external onlyIssuer {
        if (newIssuer == address(0)) revert ZeroAddress();
        emit IssuerChanged(issuer, newIssuer);
        issuer = newIssuer;
    }

    // 옮기는 함수는 모두 막습니다.
    function transferFrom(address, address, uint256) external pure { revert Soulbound(); }
    function safeTransferFrom(address, address, uint256) external pure { revert Soulbound(); }
    function approve(address, uint256) external pure { revert Soulbound(); }
    function setApprovalForAll(address, bool) external pure { revert Soulbound(); }
    function getApproved(uint256) external pure returns (address) { return address(0); }
    function isApprovedForAll(address, address) external pure returns (bool) { return false; }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == 0x01ffc9a7 // ERC-165
            || id == 0x80ac58cd // ERC-721
            || id == 0x5b5e139f // ERC-721 Metadata
            || id == 0xb45a3c0e; // ERC-5192
    }
}
