const express = require('express');
const axios = require('axios');
const router = express.Router();

// Health check endpoint
router.get('/', async (req, res) => {
  const healthCheck = {
    service: 'CreditChain AI Backend',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    services: {}
  };

  // Check AI service
  try {
    const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://ai:8000';
    const aiResponse = await axios.get(`${aiServiceUrl}/health`, { timeout: 5000 });
    healthCheck.services.ai = {
      status: 'healthy',
      url: aiServiceUrl,
      response_time: aiResponse.headers['x-response-time'] || 'N/A'
    };
  } catch (error) {
    healthCheck.services.ai = {
      status: 'unhealthy',
      error: error.message,
      url: process.env.AI_SERVICE_URL || 'http://ai:8000'
    };
  }

  // Check Redis
  if (req.redisClient) {
    try {
      await req.redisClient.ping();
      healthCheck.services.redis = {
        status: 'healthy',
        connected: true
      };
    } catch (error) {
      healthCheck.services.redis = {
        status: 'unhealthy',
        connected: false,
        error: error.message
      };
    }
  } else {
    healthCheck.services.redis = {
      status: 'not_configured',
      connected: false
    };
  }

  // Check blockchain connection
  try {
    const { ethers } = require('ethers');
    const rpcUrl = process.env.BLOCKCHAIN_RPC_URL;
    
    if (rpcUrl) {
      const provider = new ethers.providers.JsonRpcProvider(rpcUrl);
      const blockNumber = await provider.getBlockNumber();
      
      healthCheck.services.blockchain = {
        status: 'healthy',
        rpc_url: rpcUrl,
        latest_block: blockNumber,
        contract_address: process.env.CONTRACT_ADDRESS || 'Not set'
      };
    } else {
      healthCheck.services.blockchain = {
        status: 'not_configured',
        rpc_url: 'Not set'
      };
    }
  } catch (error) {
    healthCheck.services.blockchain = {
      status: 'unhealthy',
      error: error.message,
      rpc_url: process.env.BLOCKCHAIN_RPC_URL || 'Not set'
    };
  }

  // Determine overall health
  const serviceStatuses = Object.values(healthCheck.services).map(s => s.status);
  const hasUnhealthy = serviceStatuses.includes('unhealthy');
  
  if (hasUnhealthy) {
    healthCheck.status = 'degraded';
    res.status(503);
  }

  res.json(healthCheck);
});

// Detailed system info
router.get('/system', (req, res) => {
  const systemInfo = {
    node_version: process.version,
    platform: process.platform,
    arch: process.arch,
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    cpu_usage: process.cpuUsage(),
    environment: {
      node_env: process.env.NODE_ENV || 'development',
      api_port: process.env.API_PORT || 5000,
      ai_service_url: process.env.AI_SERVICE_URL || 'http://ai:8000',
      contract_address: process.env.CONTRACT_ADDRESS ? 'Set' : 'Not set',
      blockchain_rpc: process.env.BLOCKCHAIN_RPC_URL ? 'Set' : 'Not set'
    }
  };

  res.json(systemInfo);
});

// Readiness probe
router.get('/ready', async (req, res) => {
  try {
    // Check if AI service is ready
    const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://ai:8000';
    await axios.get(`${aiServiceUrl}/health`, { timeout: 3000 });
    
    res.json({
      status: 'ready',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'not_ready',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Liveness probe
router.get('/live', (req, res) => {
  res.json({
    status: 'alive',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

module.exports = router;
