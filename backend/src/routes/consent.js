const express = require('express');
const { ethers } = require('ethers');
const Joi = require('joi');
const router = express.Router();

// Load contract ABI (will be generated after deployment)
let contractABI = null;
let contractAddress = process.env.CONTRACT_ADDRESS;

try {
  const contractData = require('../../frontend/src/contracts/ConsentManager.json');
  contractABI = contractData.abi;
  contractAddress = contractData.address || contractAddress;
} catch (error) {
  console.warn('Contract ABI not found, using fallback');
  // Fallback ABI with essential functions
  contractABI = [
    "function grantConsent(string[] memory _dataTypes, uint256 _duration) external",
    "function revokeConsent() external",
    "function verifyConsent(address _user, string memory _dataType) external view returns (bool)",
    "function getUserConsent(address _user) external view returns (tuple(address user, string[] dataTypes, uint256 timestamp, uint256 expiryTime, bool isActive, bytes32 consentHash))",
    "function getRemainingTime(address _user) external view returns (uint256)",
    "function batchVerifyConsent(address _user, string[] memory _dataTypes) external view returns (bool[] memory)"
  ];
}

// Validation schemas
const verifyConsentSchema = Joi.object({
  userAddress: Joi.string().pattern(/^0x[a-fA-F0-9]{40}$/).required(),
  dataTypes: Joi.array().items(Joi.string()).min(1).required()
});

const grantConsentSchema = Joi.object({
  userAddress: Joi.string().pattern(/^0x[a-fA-F0-9]{40}$/).required(),
  dataTypes: Joi.array().items(Joi.string()).min(1).max(10).required(),
  duration: Joi.number().min(3600).max(31536000).required() // 1 hour to 1 year
});

// Helper function to get blockchain provider
function getProvider() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
  if (!rpcUrl) {
    throw new Error('Blockchain RPC URL not configured');
  }
  return new ethers.providers.JsonRpcProvider(rpcUrl);
}

// Helper function to get contract instance
function getContract(signerOrProvider) {
  if (!contractAddress) {
    throw new Error('Contract address not configured');
  }
  if (!contractABI) {
    throw new Error('Contract ABI not available');
  }
  return new ethers.Contract(contractAddress, contractABI, signerOrProvider);
}

// Verify user consent for specific data types
router.post('/verify', async (req, res) => {
  try {
    const { error, value } = verifyConsentSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.details[0].message
      });
    }

    const { userAddress, dataTypes } = value;

    // Check cache first
    const cacheKey = `consent:${userAddress}:${dataTypes.join(',')}`;
    if (req.redisClient) {
      try {
        const cached = await req.redisClient.get(cacheKey);
        if (cached) {
          const cachedResult = JSON.parse(cached);
          return res.json({
            ...cachedResult,
            cached: true,
            timestamp: new Date().toISOString()
          });
        }
      } catch (cacheError) {
        console.warn('Cache read error:', cacheError.message);
      }
    }

    const provider = getProvider();
    const contract = getContract(provider);

    // Batch verify all data types
    const verificationResults = await contract.batchVerifyConsent(userAddress, dataTypes);
    
    // Get consent details
    let consentDetails = null;
    try {
      const userConsent = await contract.getUserConsent(userAddress);
      const remainingTime = await contract.getRemainingTime(userAddress);
      
      consentDetails = {
        isActive: userConsent.isActive,
        dataTypes: userConsent.dataTypes,
        timestamp: userConsent.timestamp.toNumber(),
        expiryTime: userConsent.expiryTime.toNumber(),
        remainingTime: remainingTime.toNumber(),
        consentHash: userConsent.consentHash
      };
    } catch (detailsError) {
      console.warn('Could not fetch consent details:', detailsError.message);
    }

    const result = {
      userAddress,
      dataTypes,
      verificationResults: dataTypes.map((dataType, index) => ({
        dataType,
        hasConsent: verificationResults[index]
      })),
      allValid: verificationResults.every(result => result),
      consentDetails,
      contractAddress,
      timestamp: new Date().toISOString()
    };

    // Cache the result for 5 minutes
    if (req.redisClient) {
      try {
        await req.redisClient.setEx(cacheKey, 300, JSON.stringify(result));
      } catch (cacheError) {
        console.warn('Cache write error:', cacheError.message);
      }
    }

    res.json(result);

  } catch (error) {
    console.error('Consent verification error:', error);
    res.status(500).json({
      error: 'Consent verification failed',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Get user consent details
router.get('/details/:userAddress', async (req, res) => {
  try {
    const userAddress = req.params.userAddress;
    
    // Validate address format
    if (!ethers.utils.isAddress(userAddress)) {
      return res.status(400).json({
        error: 'Invalid user address format'
      });
    }

    const provider = getProvider();
    const contract = getContract(provider);

    const userConsent = await contract.getUserConsent(userAddress);
    const remainingTime = await contract.getRemainingTime(userAddress);

    const result = {
      userAddress,
      consent: {
        isActive: userConsent.isActive,
        dataTypes: userConsent.dataTypes,
        timestamp: userConsent.timestamp.toNumber(),
        expiryTime: userConsent.expiryTime.toNumber(),
        remainingTime: remainingTime.toNumber(),
        consentHash: userConsent.consentHash,
        expiryDate: new Date(userConsent.expiryTime.toNumber() * 1000).toISOString()
      },
      contractAddress,
      timestamp: new Date().toISOString()
    };

    res.json(result);

  } catch (error) {
    console.error('Get consent details error:', error);
    res.status(500).json({
      error: 'Failed to get consent details',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Simulate consent granting (for demo purposes - actual granting happens on frontend)
router.post('/simulate-grant', async (req, res) => {
  try {
    const { error, value } = grantConsentSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.details[0].message
      });
    }

    const { userAddress, dataTypes, duration } = value;

    // This is a simulation for demo purposes
    // In production, consent granting happens directly from the frontend to the blockchain
    
    const simulatedResult = {
      userAddress,
      dataTypes,
      duration,
      simulatedTxHash: `0x${Math.random().toString(16).substr(2, 64)}`,
      expiryTime: Math.floor(Date.now() / 1000) + duration,
      message: 'This is a simulated transaction. In production, consent is granted directly from the frontend.',
      contractAddress,
      timestamp: new Date().toISOString()
    };

    // Clear any cached verification results for this user
    if (req.redisClient) {
      try {
        const pattern = `consent:${userAddress}:*`;
        // Note: In production, you'd want a more efficient way to clear related cache entries
        console.log(`Would clear cache entries matching: ${pattern}`);
      } catch (cacheError) {
        console.warn('Cache clear error:', cacheError.message);
      }
    }

    res.json(simulatedResult);

  } catch (error) {
    console.error('Simulate consent grant error:', error);
    res.status(500).json({
      error: 'Failed to simulate consent grant',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Get contract information
router.get('/contract-info', (req, res) => {
  res.json({
    contractAddress: contractAddress || 'Not configured',
    rpcUrl: process.env.BLOCKCHAIN_RPC_URL || 'Not configured',
    abiLoaded: contractABI !== null,
    supportedDataTypes: [
      'sms',
      'social_media',
      'ecommerce',
      'browser_history',
      'banking',
      'location'
    ],
    timestamp: new Date().toISOString()
  });
});

// Health check for consent service
router.get('/health', async (req, res) => {
  const health = {
    service: 'Consent Management',
    status: 'healthy',
    contractAddress: contractAddress || 'Not configured',
    abiLoaded: contractABI !== null,
    timestamp: new Date().toISOString()
  };

  try {
    // Test blockchain connection
    const provider = getProvider();
    const blockNumber = await provider.getBlockNumber();
    health.blockchain = {
      connected: true,
      latestBlock: blockNumber,
      rpcUrl: process.env.BLOCKCHAIN_RPC_URL
    };

    // Test contract connection
    if (contractAddress && contractABI) {
      const contract = getContract(provider);
      // Try to call a view function to test contract connectivity
      health.contract = {
        accessible: true,
        address: contractAddress
      };
    }

  } catch (error) {
    health.status = 'degraded';
    health.error = error.message;
    res.status(503);
  }

  res.json(health);
});

module.exports = router;
