const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');
const redis = require('redis');

// Load environment variables
dotenv.config();

// Import routes
const consentRoutes = require('./routes/consent');
const scoreRoutes = require('./routes/score');
const healthRoutes = require('./routes/health');

const app = express();
const PORT = process.env.API_PORT || 5000;

// Redis client setup (Redis v4)
let redisClient;
const initRedis = async () => {
  try {
    const redisUrl = process.env.REDIS_URL || `redis://${process.env.REDIS_HOST || 'redis'}:${process.env.REDIS_PORT || 6379}`;
    redisClient = redis.createClient({ url: redisUrl });

    redisClient.on('error', (err) => {
      console.log('Redis Client Error', err);
    });

    await redisClient.connect();
    console.log('Connected to Redis at', redisUrl);
  } catch (error) {
    console.warn('Redis not available, running without cache:', error.message);
    redisClient = null;
  }
};

// Middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? ['https://creditchain-ai.vercel.app'] 
    : ['http://localhost:3000', 'http://frontend:3000', 'http://127.0.0.1:3000'],
  credentials: true
}));

app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.'
  }
});

app.use('/api/', limiter);

// Make Redis client available to routes
app.use((req, res, next) => {
  req.redisClient = redisClient;
  next();
});

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/consent', consentRoutes);
app.use('/api/score', scoreRoutes);

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    service: 'CreditChain AI Backend',
    version: '1.0.0',
    status: 'healthy',
    timestamp: new Date().toISOString(),
    endpoints: {
      health: '/api/health',
      consent: '/api/consent',
      score: '/api/score'
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  
  res.status(err.status || 500).json({
    error: {
      message: err.message || 'Internal server error',
      status: err.status || 500,
      timestamp: new Date().toISOString()
    }
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: {
      message: 'Endpoint not found',
      status: 404,
      path: req.originalUrl,
      timestamp: new Date().toISOString()
    }
  });
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down gracefully');
  
  if (redisClient) {
    await redisClient.quit();
  }
  
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down gracefully');
  
  if (redisClient) {
    await redisClient.quit();
  }
  
  process.exit(0);
});

// Start server
initRedis().finally(() => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CreditChain AI Backend running on port ${PORT}`);
    const env = process.env.NODE_ENV || 'development';
    console.log(`Environment: ${env}`);
    // Mask sensitive configs in production
    const mask = (val) => {
      if (!val) return 'Not set';
      try {
        // If URL, show origin only
        const url = new URL(val);
        return `${url.protocol}//${url.hostname}${url.port ? ':' + url.port : ''}`;
      } catch (_) {
        // Generic mask for non-URLs
        return val.length > 8 ? `${val.slice(0, 4)}...${val.slice(-4)}` : 'Set';
      }
    };
    const aiUrl = process.env.AI_SERVICE_URL || 'http://ai:8000';
    const contract = process.env.CONTRACT_ADDRESS || '';
    const rpc = process.env.BLOCKCHAIN_RPC_URL || '';
    if (env === 'production') {
      console.log(`AI Service URL: ${mask(aiUrl)}`);
      console.log(`Contract Address: ${mask(contract)}`);
      console.log(`Blockchain RPC: ${mask(rpc)}`);
    } else {
      console.log(`AI Service URL: ${aiUrl}`);
      console.log(`Contract Address: ${contract || 'Not set'}`);
      console.log(`Blockchain RPC: ${rpc || 'Not set'}`);
    }
  });
});

module.exports = app;
