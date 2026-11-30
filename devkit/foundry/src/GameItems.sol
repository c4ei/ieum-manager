// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC1155Receiver {
    function onERC1155Received(address operator, address from, uint256 id, uint256 value, bytes calldata data) external returns (bytes4);
    function onERC1155BatchReceived(address operator, address from, uint256[] calldata ids, uint256[] calldata values, bytes calldata data) external returns (bytes4);
}

/// @title GameItems — 게임 아이템(ERC-1155)
/// @notice 게임사가 아이템 종류를 만들고(공급 한도 포함) 플레이어에게 지급합니다.
///         플레이어는 아이템을 서로 주고받을 수 있고, tradable=false 인 아이템(귀속템)은 옮길 수 없습니다.
contract GameItems {
    struct Item {
        bool exists;
        bool tradable;   // false = 귀속 아이템
        uint256 maxSupply; // 0 = 무제한
        uint256 minted;
    }

    address public owner;
    string private baseURI; // 예: https://game.example/items/{id}.json
    mapping(uint256 => Item) public items;
    mapping(address => bool) public isMinter;  // 게임 서버 지갑
    mapping(uint256 => mapping(address => uint256)) private balances;
    mapping(address => mapping(address => bool)) public isApprovedForAll;

    event TransferSingle(address indexed operator, address indexed from, address indexed to, uint256 id, uint256 value);
    event TransferBatch(address indexed operator, address indexed from, address indexed to, uint256[] ids, uint256[] values);
    event ApprovalForAll(address indexed account, address indexed operator, bool approved);
    event URI(string value, uint256 indexed id);
    event ItemCreated(uint256 indexed id, bool tradable, uint256 maxSupply);
    event MinterSet(address indexed minter, bool allowed);

    error NotOwner();
    error NotMinter();
    error NotAuthorized();
    error ZeroAddress();
    error ItemExists();
    error UnknownItem();
    error NotTradable();
    error SupplyExceeded();
    error InsufficientBalance();
    error LengthMismatch();
    error UnsafeRecipient();

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyMinter() {
        if (!isMinter[msg.sender]) revert NotMinter();
        _;
    }

    constructor(string memory _baseURI) {
        owner = msg.sender;
        baseURI = _baseURI;
        isMinter[msg.sender] = true;
        emit MinterSet(msg.sender, true);
    }

    // ---- 운영 ----
    function createItem(uint256 id, bool tradable, uint256 maxSupply) external onlyOwner {
        if (items[id].exists) revert ItemExists();
        items[id] = Item(true, tradable, maxSupply, 0);
        emit ItemCreated(id, tradable, maxSupply);
    }

    function setMinter(address minter, bool allowed) external onlyOwner {
        if (minter == address(0)) revert ZeroAddress();
        isMinter[minter] = allowed;
        emit MinterSet(minter, allowed);
    }

    function setBaseURI(string calldata newURI) external onlyOwner {
        baseURI = newURI;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        owner = newOwner;
    }

    /// @notice 퀘스트 보상·상점 구매 등으로 아이템을 지급합니다.
    function mint(address to, uint256 id, uint256 value) external onlyMinter {
        if (to == address(0)) revert ZeroAddress();
        Item storage it = items[id];
        if (!it.exists) revert UnknownItem();
        if (it.maxSupply != 0 && it.minted + value > it.maxSupply) revert SupplyExceeded();
        it.minted += value;
        balances[id][to] += value;
        emit TransferSingle(msg.sender, address(0), to, id, value);
        _checkSingle(msg.sender, address(0), to, id, value, "");
    }

    /// @notice 아이템 사용·강화 재료 소모. 본인 또는 승인된 운영자(게임 서버)가 태웁니다.
    function burn(address from, uint256 id, uint256 value) external {
        if (from != msg.sender && !isApprovedForAll[from][msg.sender]) revert NotAuthorized();
        if (balances[id][from] < value) revert InsufficientBalance();
        balances[id][from] -= value;
        emit TransferSingle(msg.sender, from, address(0), id, value);
    }

    // ---- ERC-1155 ----
    function balanceOf(address account, uint256 id) external view returns (uint256) {
        return balances[id][account];
    }

    function balanceOfBatch(address[] calldata accounts, uint256[] calldata ids) external view returns (uint256[] memory out) {
        if (accounts.length != ids.length) revert LengthMismatch();
        out = new uint256[](accounts.length);
        for (uint256 i; i < accounts.length; i++) out[i] = balances[ids[i]][accounts[i]];
    }

    function setApprovalForAll(address operator, bool approved) external {
        if (operator == address(0)) revert ZeroAddress();
        isApprovedForAll[msg.sender][operator] = approved;
        emit ApprovalForAll(msg.sender, operator, approved);
    }

    function safeTransferFrom(address from, address to, uint256 id, uint256 value, bytes calldata data) external {
        _authorize(from);
        _move(from, to, id, value);
        emit TransferSingle(msg.sender, from, to, id, value);
        _checkSingle(msg.sender, from, to, id, value, data);
    }

    function safeBatchTransferFrom(address from, address to, uint256[] calldata ids, uint256[] calldata values, bytes calldata data) external {
        if (ids.length != values.length) revert LengthMismatch();
        _authorize(from);
        for (uint256 i; i < ids.length; i++) _move(from, to, ids[i], values[i]);
        emit TransferBatch(msg.sender, from, to, ids, values);
        if (to.code.length > 0) {
            try IERC1155Receiver(to).onERC1155BatchReceived(msg.sender, from, ids, values, data) returns (bytes4 r) {
                if (r != IERC1155Receiver.onERC1155BatchReceived.selector) revert UnsafeRecipient();
            } catch {
                revert UnsafeRecipient();
            }
        }
    }

    function uri(uint256) external view returns (string memory) {
        return baseURI;
    }

    function supportsInterface(bytes4 id) external pure returns (bool) {
        return id == 0x01ffc9a7 || id == 0xd9b67a26 || id == 0x0e89341c; // ERC-165, ERC-1155, MetadataURI
    }

    // ---- 내부 ----
    function _authorize(address from) private view {
        if (from != msg.sender && !isApprovedForAll[from][msg.sender]) revert NotAuthorized();
    }

    function _move(address from, address to, uint256 id, uint256 value) private {
        if (to == address(0)) revert ZeroAddress();
        if (!items[id].tradable) revert NotTradable();
        if (balances[id][from] < value) revert InsufficientBalance();
        balances[id][from] -= value;
        balances[id][to] += value;
    }

    function _checkSingle(address operator, address from, address to, uint256 id, uint256 value, bytes memory data) private {
        if (to.code.length == 0) return;
        try IERC1155Receiver(to).onERC1155Received(operator, from, id, value, data) returns (bytes4 r) {
            if (r != IERC1155Receiver.onERC1155Received.selector) revert UnsafeRecipient();
        } catch {
            revert UnsafeRecipient();
        }
    }
}
