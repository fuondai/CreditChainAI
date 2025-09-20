# CreditChainAI

CreditChainAI is a consent-driven, AI-powered alternative credit scoring platform. It enables users to grant transparent, revocable consent for analyzing off-chain data (e.g., SMS transactions, social posts, e-commerce orders) to produce an explainable credit score.

## Features
- Consent-first design with on-chain consent tracking
- Explainable AI scoring service
- Modern React frontend with wallet integration
- Secure Node.js backend with caching and rate limiting
- Optional demo mode for rapid showcasing

## Architecture
- `frontend/`: React app (TypeScript, Tailwind)
- `backend/`: Express API (Node.js) for consent, scoring, and caching
- `ai/`: FastAPI service for feature engineering and predictions
- `contracts/`: Hardhat project for on-chain consent management
- `docker-compose.yml`: Local development stack

## Quick Start (Docker)
1. Prepare environment variables (example):
   - Minimal required for demo:
     - `CONTRACT_ADDRESS` 
     - `BLOCKCHAIN_RPC_URL` 
     - `POLYGONSCAN_API_KEY` 

2. Start services:
   ```bash
   docker compose up --build
   ```
   - Frontend: http://localhost:3000
   - Backend API: http://localhost:5000
   - AI Service: http://localhost:8000

## Configuration
- Frontend
  - `REACT_APP_API_URL`: Backend base URL (defaults to `http://localhost:5000`)
  - `REACT_APP_CONTRACT_ADDRESS`: Consent contract address (required for non-demo)
  - `REACT_APP_NETWORK_ID`: EVM chain ID (e.g., `80002` for Polygon Amoy)
  - `REACT_APP_DEMO_MODE`: Enable frontend demo helpers (non-production only)
- Backend
  - `AI_SERVICE_URL`: URL to AI service (default `http://ai:8000`)
  - `DEMO_MODE`: Enable backend demo handling
  - `CONTRACT_ADDRESS`, `BLOCKCHAIN_RPC_URL`: Blockchain integration (non-demo)
  - `REDIS_HOST`, `REDIS_PORT` or `REDIS_URL`: Caching
- AI Service
  - `ALLOWED_ORIGINS`: CSV whitelist of origins for CORS
  - `NODE_ENV` / `PY_ENV`: Controls logging level

## API (Brief)
- `POST /api/score` – Generate score for a JSON payload
- `POST /api/score/upload` – Upload JSON file for scoring
- `GET /api/score/sample` – Retrieve sample data for testing
- `GET /api/consent/health` – Consent route health
- `GET /api/health` – Overall service health


## License
This project is provided for demonstration and evaluation.
