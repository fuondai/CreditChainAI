const express = require('express');
const axios = require('axios');
const multer = require('multer');
const Joi = require('joi');
const { ethers } = require('ethers');
const router = express.Router();
const crypto = require('crypto');

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/json') {
      cb(null, true);
    } else {
      cb(new Error('Only JSON files are allowed'), false);
    }
  }
});

// Validation schemas
const scoreRequestSchema = Joi.object({
  userAddress: Joi.string().pattern(/^0x[a-fA-F0-9]{40}$/).required(),
  dataTypes: Joi.array().items(Joi.string()).min(1).required(),
  userData: Joi.object({
    sms_transactions: Joi.array().items(Joi.object()).required(),
    social_posts: Joi.array().items(Joi.object()).required(),
    ecommerce_orders: Joi.array().items(Joi.object()).required(),
    user_id: Joi.string().optional(),
    wallet_address: Joi.string().optional()
  }).required(),
  explain: Joi.boolean().default(true)
});

// Helper function to verify consent
async function verifyUserConsent(userAddress, dataTypes) {
  try {
    const response = await axios.post('http://localhost:5000/api/consent/verify', {
      userAddress,
      dataTypes
    }, {
      timeout: 5000
    });
    
    return response.data.allValid;
  } catch (error) {
    console.warn('Consent verification failed:', error.message);
    // In demo mode, allow if consent service is unavailable
    return process.env.DEMO_MODE === 'true';
  }
}

// Helper function to call AI service
async function callAIService(endpoint, data) {
  const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://ai:8000';
  
  try {
    const response = await axios.post(`${aiServiceUrl}${endpoint}`, data, {
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
    
    return response.data;
  } catch (error) {
    if (error.response) {
      throw new Error(`AI Service Error: ${error.response.data.detail || error.response.statusText}`);
    } else if (error.request) {
      throw new Error('AI Service unavailable');
    } else {
      throw new Error(`AI Service request failed: ${error.message}`);
    }
  }
}

// Generate credit score
router.post('/', async (req, res) => {
  const startTime = Date.now();
  
  try {
    const { error, value } = scoreRequestSchema.validate(req.body, { allowUnknown: true, stripUnknown: true });
    if (error) {
      return res.status(400).json({
        error: 'Validation failed',
        details: error.details[0].message,
        timestamp: new Date().toISOString()
      });
    }

    const { userAddress, dataTypes, userData, explain } = value;
    const bypassCache = req.body.bypassCache === true || req.query.bypassCache === 'true';

    // Step 1: Verify consent for each data type
    const DEMO_MODE = process.env.DEMO_MODE === 'true';
    
    if (DEMO_MODE) {
      console.log('Demo mode: Skipping consent verification');
    } else {
      const hasConsent = await verifyUserConsent(userAddress, dataTypes);
      if (!hasConsent) {
        return res.status(403).json({
          error: 'Consent verification failed',
          message: 'User has not granted consent for all required data types'
        });
      }
    }

    // Step 2: Check cache (hash full payload for correctness)
    const hash = crypto.createHash('sha256').update(
      JSON.stringify({ userAddress, dataTypes, userData, explain })
    ).digest('hex');
    const cacheKey = `score:${hash}`;
    if (req.redisClient && !bypassCache) {
      try {
        const cached = await req.redisClient.get(cacheKey);
        if (cached) {
          const cachedResult = JSON.parse(cached);
          return res.json({
            ...cachedResult,
            cached: true,
            processing_time_ms: Date.now() - startTime,
            timestamp: new Date().toISOString()
          });
        }
      } catch (cacheError) {
        console.warn('Cache read error:', cacheError.message);
      }
    }

    // Step 3: Call AI service for prediction
    console.log('Calling AI service for prediction');
    const aiRequest = {
      user_data: userData,
      explain: explain
    };

    const aiResponse = await callAIService('/predict', aiRequest);

    // Step 4: Prepare response
    const result = {
      userAddress,
      creditScore: aiResponse.credit_score,
      confidence: aiResponse.confidence,
      riskCategory: aiResponse.risk_category,
      topFeatures: aiResponse.top_features,
      explanation: aiResponse.explanation,
      processingTimeMs: aiResponse.processing_time_ms,
      consentVerified: true,
      dataTypes,
      timestamp: new Date().toISOString()
    };

    // Step 5: Cache the result for 1 hour
    if (req.redisClient) {
      try {
        await req.redisClient.setEx(cacheKey, 3600, JSON.stringify(result));
      } catch (cacheError) {
        console.warn('Cache write error:', cacheError.message);
      }
    }

    // Step 6: Log for analytics
    console.log(`Credit score generated: ${result.creditScore} for user ${userAddress}`);

    result.processing_time_ms = Date.now() - startTime;
    res.json(result);

  } catch (error) {
    console.error('Score generation error:', error);
    
    const errorResponse = {
      error: 'Score generation failed',
      message: error.message,
      processing_time_ms: Date.now() - startTime,
      timestamp: new Date().toISOString()
    };

    // Return appropriate status code
    if (error.message.includes('consent')) {
      res.status(403).json(errorResponse);
    } else if (error.message.includes('Validation')) {
      res.status(400).json(errorResponse);
    } else {
      res.status(500).json(errorResponse);
    }
  }
});

// Upload and score from JSON file
router.post('/upload', upload.single('userData'), async (req, res) => {
  const startTime = Date.now();
  
  try {
    if (!req.file) {
      return res.status(400).json({
        error: 'No file uploaded',
        message: 'Please upload a JSON file containing user data'
      });
    }

    // Parse uploaded JSON
    let userData;
    try {
      userData = JSON.parse(req.file.buffer.toString());
    } catch (parseError) {
      return res.status(400).json({
        error: 'Invalid JSON file',
        message: 'The uploaded file is not valid JSON'
      });
    }

    // Extract parameters from request body or use defaults
    const userAddress = req.body.userAddress || userData.wallet_address;
    const dataTypes = req.body.dataTypes ? 
      JSON.parse(req.body.dataTypes) : 
      ['sms', 'social_media', 'ecommerce'];
    const explain = req.body.explain !== 'false';

    if (!userAddress) {
      return res.status(400).json({
        error: 'Missing user address',
        message: 'User address must be provided in request body or JSON file'
      });
    }

    // Validate user address
    if (!ethers.utils.isAddress(userAddress)) {
      return res.status(400).json({
        error: 'Invalid user address format'
      });
    }

    // Create score request
    const scoreRequest = {
      userAddress,
      dataTypes,
      userData,
      explain
    };

    // Validate the constructed request
    const { error, value } = scoreRequestSchema.validate(scoreRequest);
    if (error) {
      return res.status(400).json({
        error: 'Invalid user data structure',
        details: error.details[0].message
      });
    }

    // Process the request using the same logic as the main score endpoint
    req.body = value;
    
    // Call the main scoring logic
    const hasConsent = await verifyUserConsent(userAddress, dataTypes);
    
    if (!hasConsent) {
      return res.status(403).json({
        error: 'Insufficient consent',
        message: 'User has not granted consent for the required data types',
        userAddress,
        dataTypes,
        timestamp: new Date().toISOString()
      });
    }

    const aiRequest = {
      user_data: userData,
      explain: explain
    };

    const aiResponse = await callAIService('/predict', aiRequest);

    const result = {
      userAddress,
      creditScore: aiResponse.credit_score,
      confidence: aiResponse.confidence,
      riskCategory: aiResponse.risk_category,
      topFeatures: aiResponse.top_features,
      explanation: aiResponse.explanation,
      processingTimeMs: aiResponse.processing_time_ms,
      consentVerified: true,
      dataTypes,
      uploadedFile: req.file.originalname,
      fileSize: req.file.size,
      processing_time_ms: Date.now() - startTime,
      timestamp: new Date().toISOString()
    };

    res.json(result);

  } catch (error) {
    console.error('Upload and score error:', error);
    
    res.status(500).json({
      error: 'Upload and score failed',
      message: error.message,
      processing_time_ms: Date.now() - startTime,
      timestamp: new Date().toISOString()
    });
  }
});

// Get sample user data for testing
router.get('/sample', async (req, res) => {
  try {
    // Try to load sample data from AI service
    const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://ai:8000';
    
    try {
      // Check if sample data exists on AI service
      const response = await axios.get(`${aiServiceUrl}/`, { timeout: 3000 });
      
      // Return a mock sample if AI service is available
      const sampleData = {
        user_id: "sample_user_001",
        wallet_address: "0x742d35Cc6634C0532925a3b8D0Ac6bc4ab5c0000",
        sms_transactions: [
          {
            date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
            amount: 25000000,
            type: "salary",
            description: "SMS: Salary - 25,000,000 VND"
          },
          {
            date: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
            amount: -500000,
            type: "expense",
            description: "SMS: Expense - 500,000 VND"
          },
          {
            date: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
            amount: -1200000,
            type: "bill_payment",
            description: "SMS: Bill Payment - 1,200,000 VND"
          }
        ],
        social_posts: [
          {
            date: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
            content: "Just got my salary! Time to save for the future",
            sentiment: "positive",
            platform: "facebook"
          },
          {
            date: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
            content: "Planning my monthly budget",
            sentiment: "neutral",
            platform: "twitter"
          }
        ],
        ecommerce_orders: [
          {
            date: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
            amount: 800000,
            category: "groceries",
            payment_method: "debit_card",
            merchant: "Groceries Store 45"
          },
          {
            date: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
            amount: 2500000,
            category: "electronics",
            payment_method: "credit_card",
            merchant: "Electronics Store 12"
          }
        ]
      };

      res.json({
        sampleData,
        usage: {
          endpoint: "POST /api/score",
          requiredFields: ["userAddress", "dataTypes", "userData"],
          dataTypes: ["sms", "social_media", "ecommerce"]
        },
        timestamp: new Date().toISOString()
      });

    } catch (aiError) {
      // Return basic sample if AI service is not available
      res.json({
        message: "AI service not available, returning basic sample",
        sampleData: {
          user_id: "demo_user",
          wallet_address: "0x742d35Cc6634C0532925a3b8D0Ac6bc4ab5c0000",
          sms_transactions: [],
          social_posts: [],
          ecommerce_orders: []
        },
        timestamp: new Date().toISOString()
      });
    }

  } catch (error) {
    console.error('Sample data error:', error);
    res.status(500).json({
      error: 'Failed to generate sample data',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Health check for scoring service
router.get('/health', async (req, res) => {
  const health = {
    service: 'Credit Scoring',
    status: 'healthy',
    timestamp: new Date().toISOString()
  };

  try {
    // Test AI service connection
    const aiServiceUrl = process.env.AI_SERVICE_URL || 'http://ai:8000';
    const aiResponse = await axios.get(`${aiServiceUrl}/health`, { timeout: 3000 });
    
    health.ai_service = {
      status: 'healthy',
      url: aiServiceUrl,
      model_loaded: aiResponse.data.model_loaded || false
    };

    // Test consent service connection
    try {
      const consentResponse = await axios.get('http://localhost:5000/api/consent/health', { timeout: 3000 });
      health.consent_service = {
        status: 'healthy',
        contract_configured: consentResponse.data.contractAddress !== 'Not configured'
      };
    } catch (consentError) {
      health.consent_service = {
        status: 'degraded',
        error: consentError.message
      };
    }

  } catch (error) {
    health.status = 'degraded';
    health.ai_service = {
      status: 'unhealthy',
      error: error.message
    };
    res.status(503);
  }

  res.json(health);
});

// Error handling middleware for multer
router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'File too large',
        message: 'File size must be less than 10MB'
      });
    }
  }
  
  if (error.message === 'Only JSON files are allowed') {
    return res.status(400).json({
      error: 'Invalid file type',
      message: 'Only JSON files are allowed'
    });
  }
  
  next(error);
});

module.exports = router;
