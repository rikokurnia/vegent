// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/// @title VegentBatchLedger
/// @notice Immutable on-chain settlement proof ledger for Vegent A2A batch audits on HSK Chain Mainnet (Chain ID 177).
/// @dev Enforces strict anti-double-close idempotency per batchHash and emits BatchSettled events for Blockscout indexing.
contract VegentBatchLedger {
    struct BatchRecord {
        bytes32 batchHash;
        address buyer;
        address seller;
        uint256 acceptedCount;
        uint256 rejectedCount;
        uint256 netAmount;
        uint256 savedAmount;
        string hspFlowId;
        uint256 settledAt;
        address recorder;
    }

    address public owner;
    bool public paused;

    uint256 public totalBatchesSettled;
    uint256 public totalNetSettled;
    uint256 public totalSaved;

    mapping(bytes32 => bool) public settledBatches;
    mapping(bytes32 => BatchRecord) private _batchRecords;
    mapping(address => bool) public authorizedRecorders;

    error Unauthorized();
    error ContractPaused();
    error ZeroAddress();
    error InvalidBatchHash();
    error InvalidFlowId();
    error BatchAlreadySettled();

    event BatchSettled(
        bytes32 indexed batchHash,
        address indexed buyer,
        address indexed seller,
        uint256 acceptedCount,
        uint256 rejectedCount,
        uint256 netAmount,
        uint256 savedAmount,
        string hspFlowId,
        uint256 settledAt
    );

    event AuthorizedRecorderUpdated(address indexed recorder, bool authorized);
    event PausedStateChanged(bool paused);
    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier onlyAuthorizedRecorder() {
        if (msg.sender != owner && !authorizedRecorders[msg.sender]) revert Unauthorized();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert ContractPaused();
        _;
    }

    constructor(address initialOwner, address initialRecorder) {
        if (initialOwner == address(0)) revert ZeroAddress();
        owner = initialOwner;
        emit OwnershipTransferred(address(0), initialOwner);

        if (initialRecorder != address(0)) {
            authorizedRecorders[initialRecorder] = true;
            emit AuthorizedRecorderUpdated(initialRecorder, true);
        }
    }

    /// @notice Records a settled A2A batch audit proof. Reverts with BatchAlreadySettled() on duplicate batchHash.
    function recordBatchSettlement(
        bytes32 batchHash,
        address buyer,
        address seller,
        uint256 acceptedCount,
        uint256 rejectedCount,
        uint256 netAmount,
        uint256 savedAmount,
        string calldata hspFlowId
    ) external onlyAuthorizedRecorder whenNotPaused {
        if (batchHash == bytes32(0)) revert InvalidBatchHash();
        if (buyer == address(0) || seller == address(0)) revert ZeroAddress();
        if (bytes(hspFlowId).length == 0) revert InvalidFlowId();
        if (settledBatches[batchHash]) revert BatchAlreadySettled();

        settledBatches[batchHash] = true;

        uint256 settledAt = block.timestamp;
        _batchRecords[batchHash] = BatchRecord({
            batchHash: batchHash,
            buyer: buyer,
            seller: seller,
            acceptedCount: acceptedCount,
            rejectedCount: rejectedCount,
            netAmount: netAmount,
            savedAmount: savedAmount,
            hspFlowId: hspFlowId,
            settledAt: settledAt,
            recorder: msg.sender
        });

        totalBatchesSettled += 1;
        totalNetSettled += netAmount;
        totalSaved += savedAmount;

        emit BatchSettled(
            batchHash,
            buyer,
            seller,
            acceptedCount,
            rejectedCount,
            netAmount,
            savedAmount,
            hspFlowId,
            settledAt
        );
    }

    function getBatchRecord(bytes32 batchHash) external view returns (BatchRecord memory) {
        return _batchRecords[batchHash];
    }

    function isBatchSettled(bytes32 batchHash) external view returns (bool) {
        return settledBatches[batchHash];
    }

    function setAuthorizedRecorder(address recorder, bool authorized) external onlyOwner {
        if (recorder == address(0)) revert ZeroAddress();
        authorizedRecorders[recorder] = authorized;
        emit AuthorizedRecorderUpdated(recorder, authorized);
    }

    function setPaused(bool _paused) external onlyOwner {
        paused = _paused;
        emit PausedStateChanged(_paused);
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert ZeroAddress();
        address previousOwner = owner;
        owner = newOwner;
        emit OwnershipTransferred(previousOwner, newOwner);
    }
}
