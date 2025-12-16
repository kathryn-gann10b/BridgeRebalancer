pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract BridgeRebalancer is ZamaEthereumConfig {
    
    struct RebalanceData {
        string chainId;                    
        euint32 encryptedAmount;            
        uint256 publicRate;                
        uint256 publicFee;                 
        string targetChain;                
        address initiator;                 
        uint256 timestamp;                 
        uint32 decryptedAmount;            
        bool isExecuted;                   
    }
    
    mapping(string => RebalanceData) public rebalanceData;
    string[] public rebalanceIds;
    
    event RebalanceInitiated(string indexed rebalanceId, address indexed initiator);
    event RebalanceExecuted(string indexed rebalanceId, uint32 decryptedAmount);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function initiateRebalance(
        string calldata rebalanceId,
        string calldata chainId,
        externalEuint32 encryptedAmount,
        bytes calldata inputProof,
        uint256 publicRate,
        uint256 publicFee,
        string calldata targetChain
    ) external {
        require(bytes(rebalanceData[rebalanceId].chainId).length == 0, "Rebalance data already exists");
        require(FHE.isInitialized(FHE.fromExternal(encryptedAmount, inputProof)), "Invalid encrypted input");
        
        rebalanceData[rebalanceId] = RebalanceData({
            chainId: chainId,
            encryptedAmount: FHE.fromExternal(encryptedAmount, inputProof),
            publicRate: publicRate,
            publicFee: publicFee,
            targetChain: targetChain,
            initiator: msg.sender,
            timestamp: block.timestamp,
            decryptedAmount: 0,
            isExecuted: false
        });
        
        FHE.allowThis(rebalanceData[rebalanceId].encryptedAmount);
        FHE.makePubliclyDecryptable(rebalanceData[rebalanceId].encryptedAmount);
        
        rebalanceIds.push(rebalanceId);
        emit RebalanceInitiated(rebalanceId, msg.sender);
    }
    
    function executeRebalance(
        string calldata rebalanceId, 
        bytes memory abiEncodedClearAmount,
        bytes memory decryptionProof
    ) external {
        require(bytes(rebalanceData[rebalanceId].chainId).length > 0, "Rebalance data does not exist");
        require(!rebalanceData[rebalanceId].isExecuted, "Rebalance already executed");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(rebalanceData[rebalanceId].encryptedAmount);
        
        FHE.checkSignatures(cts, abiEncodedClearAmount, decryptionProof);
        
        uint32 decodedAmount = abi.decode(abiEncodedClearAmount, (uint32));
        
        rebalanceData[rebalanceId].decryptedAmount = decodedAmount;
        rebalanceData[rebalanceId].isExecuted = true;
        
        emit RebalanceExecuted(rebalanceId, decodedAmount);
    }
    
    function getEncryptedAmount(string calldata rebalanceId) external view returns (euint32) {
        require(bytes(rebalanceData[rebalanceId].chainId).length > 0, "Rebalance data does not exist");
        return rebalanceData[rebalanceId].encryptedAmount;
    }
    
    function getRebalanceData(string calldata rebalanceId) external view returns (
        string memory chainId,
        uint256 publicRate,
        uint256 publicFee,
        string memory targetChain,
        address initiator,
        uint256 timestamp,
        bool isExecuted,
        uint32 decryptedAmount
    ) {
        require(bytes(rebalanceData[rebalanceId].chainId).length > 0, "Rebalance data does not exist");
        RebalanceData storage data = rebalanceData[rebalanceId];
        
        return (
            data.chainId,
            data.publicRate,
            data.publicFee,
            data.targetChain,
            data.initiator,
            data.timestamp,
            data.isExecuted,
            data.decryptedAmount
        );
    }
    
    function getAllRebalanceIds() external view returns (string[] memory) {
        return rebalanceIds;
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}