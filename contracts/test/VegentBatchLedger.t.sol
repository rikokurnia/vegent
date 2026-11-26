// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Test} from "forge-std/Test.sol";
import {VegentBatchLedger} from "../src/VegentBatchLedger.sol";

contract VegentBatchLedgerTest is Test {
    VegentBatchLedger internal ledger;

    address internal owner = address(0xA11CE);
    address internal recorder = address(0xB0B);
    address internal buyer = address(0x1111);
    address internal seller = address(0x2222);
    address internal stranger = address(0xDEAD);

    bytes32 internal constant SAMPLE_HASH = keccak256("marketdata-batch-038");

    function setUp() public {
        vm.prank(owner);
        ledger = new VegentBatchLedger(owner, recorder);
    }

    function test_InitialState() public view {
        assertEq(ledger.owner(), owner);
        assertTrue(ledger.authorizedRecorders(recorder));
        assertFalse(ledger.paused());
        assertEq(ledger.totalBatchesSettled(), 0);
    }

    function test_RecordBatchSettlement_AsRecorder() public {
        vm.expectEmit(true, true, true, true);
        emit VegentBatchLedger.BatchSettled(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000, // 0.07 USDC (6 decimals)
            70_000,
            "hsp_qa_9f41c82e",
            block.timestamp
        );

        vm.prank(recorder);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000,
            70_000,
            "hsp_qa_9f41c82e"
        );

        assertTrue(ledger.settledBatches(SAMPLE_HASH));
        assertTrue(ledger.isBatchSettled(SAMPLE_HASH));
        assertEq(ledger.totalBatchesSettled(), 1);
        assertEq(ledger.totalNetSettled(), 70_000);
        assertEq(ledger.totalSaved(), 70_000);

        VegentBatchLedger.BatchRecord memory rec = ledger.getBatchRecord(SAMPLE_HASH);
        assertEq(rec.batchHash, SAMPLE_HASH);
        assertEq(rec.buyer, buyer);
        assertEq(rec.seller, seller);
        assertEq(rec.acceptedCount, 7);
        assertEq(rec.rejectedCount, 3);
        assertEq(rec.netAmount, 70_000);
        assertEq(rec.savedAmount, 70_000);
        assertEq(rec.hspFlowId, "hsp_qa_9f41c82e");
        assertEq(rec.recorder, recorder);
    }

    function test_RecordBatchSettlement_AsOwner() public {
        vm.prank(owner);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            8,
            2,
            160_000,
            60_000,
            "hsp_qa_7b29e410"
        );
        assertTrue(ledger.settledBatches(SAMPLE_HASH));
    }

    function test_RevertWhen_DoubleClose() public {
        vm.startPrank(recorder);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000,
            70_000,
            "hsp_qa_9f41c82e"
        );

        vm.expectRevert(VegentBatchLedger.BatchAlreadySettled.selector);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000,
            70_000,
            "hsp_qa_replay"
        );
        vm.stopPrank();
    }

    function test_RevertWhen_UnauthorizedCaller() public {
        vm.prank(stranger);
        vm.expectRevert(VegentBatchLedger.Unauthorized.selector);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000,
            70_000,
            "hsp_qa_9f41c82e"
        );
    }

    function test_PauseAndUnpause() public {
        vm.prank(stranger);
        vm.expectRevert(VegentBatchLedger.Unauthorized.selector);
        ledger.setPaused(true);

        vm.prank(owner);
        ledger.setPaused(true);
        assertTrue(ledger.paused());

        vm.prank(recorder);
        vm.expectRevert(VegentBatchLedger.ContractPaused.selector);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000,
            70_000,
            "hsp_qa_9f41c82e"
        );

        vm.prank(owner);
        ledger.setPaused(false);

        vm.prank(recorder);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            7,
            3,
            70_000,
            70_000,
            "hsp_qa_9f41c82e"
        );
        assertTrue(ledger.settledBatches(SAMPLE_HASH));
    }

    function test_ManageAuthorizedRecorders() public {
        address newRecorder = address(0xCAFE);

        vm.prank(owner);
        ledger.setAuthorizedRecorder(newRecorder, true);
        assertTrue(ledger.authorizedRecorders(newRecorder));

        vm.prank(owner);
        ledger.setAuthorizedRecorder(recorder, false);
        assertFalse(ledger.authorizedRecorders(recorder));

        vm.prank(recorder);
        vm.expectRevert(VegentBatchLedger.Unauthorized.selector);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            1,
            0,
            10_000,
            0,
            "hsp_qa_1"
        );

        vm.prank(newRecorder);
        ledger.recordBatchSettlement(
            SAMPLE_HASH,
            buyer,
            seller,
            1,
            0,
            10_000,
            0,
            "hsp_qa_1"
        );
        assertTrue(ledger.settledBatches(SAMPLE_HASH));
    }

    function test_TransferOwnership() public {
        address nextOwner = address(0x9999);
        vm.prank(owner);
        ledger.transferOwnership(nextOwner);
        assertEq(ledger.owner(), nextOwner);

        vm.prank(owner);
        vm.expectRevert(VegentBatchLedger.Unauthorized.selector);
        ledger.setPaused(true);

        vm.prank(nextOwner);
        ledger.setPaused(true);
        assertTrue(ledger.paused());
    }

    function test_RevertWhen_InvalidInputs() public {
        vm.startPrank(recorder);

        vm.expectRevert(VegentBatchLedger.InvalidBatchHash.selector);
        ledger.recordBatchSettlement(bytes32(0), buyer, seller, 1, 0, 10_000, 0, "hsp_qa_1");

        vm.expectRevert(VegentBatchLedger.ZeroAddress.selector);
        ledger.recordBatchSettlement(SAMPLE_HASH, address(0), seller, 1, 0, 10_000, 0, "hsp_qa_1");

        vm.expectRevert(VegentBatchLedger.ZeroAddress.selector);
        ledger.recordBatchSettlement(SAMPLE_HASH, buyer, address(0), 1, 0, 10_000, 0, "hsp_qa_1");

        vm.expectRevert(VegentBatchLedger.InvalidFlowId.selector);
        ledger.recordBatchSettlement(SAMPLE_HASH, buyer, seller, 1, 0, 10_000, 0, "");

        vm.stopPrank();
    }

    function testFuzz_RecordAndPreventDoubleClose(
        bytes32 batchHash,
        address fBuyer,
        address fSeller,
        uint64 acceptedCount,
        uint64 rejectedCount,
        uint128 netAmount,
        uint128 savedAmount,
        string calldata hspFlowId
    ) public {
        vm.assume(batchHash != bytes32(0));
        vm.assume(fBuyer != address(0));
        vm.assume(fSeller != address(0));
        vm.assume(bytes(hspFlowId).length > 0 && bytes(hspFlowId).length <= 128);

        vm.startPrank(recorder);
        ledger.recordBatchSettlement(
            batchHash,
            fBuyer,
            fSeller,
            acceptedCount,
            rejectedCount,
            netAmount,
            savedAmount,
            hspFlowId
        );

        assertTrue(ledger.settledBatches(batchHash));
        assertEq(ledger.totalBatchesSettled(), 1);
        assertEq(ledger.totalNetSettled(), netAmount);
        assertEq(ledger.totalSaved(), savedAmount);

        vm.expectRevert(VegentBatchLedger.BatchAlreadySettled.selector);
        ledger.recordBatchSettlement(
            batchHash,
            fBuyer,
            fSeller,
            acceptedCount,
            rejectedCount,
            netAmount,
            savedAmount,
            hspFlowId
        );
        vm.stopPrank();
    }
}
