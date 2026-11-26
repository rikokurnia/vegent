// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Script, console2} from "forge-std/Script.sol";
import {VegentBatchLedger} from "../src/VegentBatchLedger.sol";

/// @notice Deploy VegentBatchLedger to HashKey Chain Mainnet (Chain ID 177).
/// @dev Usage:
///   forge script script/DeployVegentBatchLedger.s.sol:DeployVegentBatchLedger \
///     --rpc-url hsk_mainnet --broadcast --private-key $VEGENT_AGENT_PRIVATE_KEY
contract DeployVegentBatchLedger is Script {
    uint256 internal constant HSK_MAINNET_CHAIN_ID = 177;

    function run() external returns (VegentBatchLedger ledger) {
        address initialOwner = vm.envOr("VEGENT_LEDGER_OWNER", msg.sender);
        address initialRecorder = vm.envOr("VEGENT_AGENT_WALLET_ADDRESS", initialOwner);

        if (block.chainid != HSK_MAINNET_CHAIN_ID) {
            console2.log("Warning: deploying outside HSK Mainnet (177). Current chainId:", block.chainid);
        }

        vm.startBroadcast();
        ledger = new VegentBatchLedger(initialOwner, initialRecorder);
        vm.stopBroadcast();

        console2.log("VegentBatchLedger deployed at:", address(ledger));
        console2.log("Owner:", initialOwner);
        console2.log("Authorized recorder:", initialRecorder);
    }
}
