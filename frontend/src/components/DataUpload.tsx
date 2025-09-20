import React, { useState } from 'react';
import { ethers } from 'ethers';
import axios from 'axios';
import LoadingSpinner from './LoadingSpinner';

interface WalletState {
  address: string | null;
  provider: ethers.providers.Web3Provider | null;
  signer: ethers.Signer | null;
  connected: boolean;
}

interface ConsentState {
  granted: boolean;
  dataTypes: string[];
  expiryTime: number | null;
  transactionHash: string | null;
}

interface CreditScoreResult {
  creditScore: number;
  confidence: number;
  riskCategory: string;
  topFeatures: Array<{
    feature: string;
    value: number;
    importance: number;
  }>;
  explanation?: any;
  processingTimeMs: number;
}

interface DataUploadProps {
  wallet: WalletState;
  consent: ConsentState;
  onScoreGenerated: (scoreData: CreditScoreResult) => void;
  onError: (error: string) => void;
}

const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000';

const DataUpload: React.FC<DataUploadProps> = ({
  wallet,
  consent,
  onScoreGenerated,
  onError
}) => {
  const [loading, setLoading] = useState(false);
  const [uploadMethod, setUploadMethod] = useState<'file' | 'sample'>('sample');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [sampleData, setSampleData] = useState<any>(null);

  // Sample data for demo (add slight randomness so re-generate produces different scores)
  const generateSampleData = () => {
    const jitter = (value: number, pct: number = 0.2) => {
      const delta = (Math.random() * 2 - 1) * pct; // [-pct, +pct]
      return Math.round(value * (1 + delta));
    };

    const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

    const sampleUserData = {
      user_id: "demo_user_001",
      wallet_address: wallet.address,
      sms_transactions: [
        {
          date: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(25000000, 0.1),
          type: "salary",
          description: "SMS: Salary - 25,000,000 VND"
        },
        {
          date: new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString(),
          amount: -jitter(800000, 0.3),
          type: "expense",
          description: "SMS: Grocery shopping - 800,000 VND"
        },
        {
          date: new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString(),
          amount: -jitter(1200000, 0.25),
          type: "bill_payment",
          description: "SMS: Electricity bill - 1,200,000 VND"
        },
        {
          date: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(2000000, 0.3),
          type: "transfer_in",
          description: "SMS: Transfer from friend - 2,000,000 VND"
        },
        {
          date: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString(),
          amount: -jitter(500000, 0.35),
          type: "expense",
          description: "SMS: Restaurant - 500,000 VND"
        }
      ],
      social_posts: [
        {
          date: new Date(Date.now() - 18 * 24 * 60 * 60 * 1000).toISOString(),
          content: pick([
            "Just got my salary! Time to save for the future",
            "Saving up for a big goal",
            "Focus on financial health this month"
          ]),
          sentiment: pick(["positive", "neutral"]),
          platform: "facebook"
        },
        {
          date: new Date(Date.now() - 12 * 24 * 60 * 60 * 1000).toISOString(),
          content: pick([
            "Planning my monthly budget",
            "Reviewing expenses",
            "Setting up a savings plan"
          ]),
          sentiment: pick(["neutral", "positive"]),
          platform: "twitter"
        },
        {
          date: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString(),
          content: pick([
            "Paid off my credit card!",
            "Debt-free milestone reached",
            "Cleared a big payment today"
          ]),
          sentiment: pick(["positive", "neutral"]),
          platform: "instagram"
        },
        {
          date: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
          content: pick([
            "Looking into investment opportunities",
            "Learning about ETFs",
            "Exploring low-risk investments"
          ]),
          sentiment: pick(["neutral", "positive"]),
          platform: "twitter"
        }
      ],
      ecommerce_orders: [
        {
          date: new Date(Date.now() - 22 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(1500000, 0.3),
          category: "electronics",
          payment_method: "credit_card",
          merchant: "Electronics Store 45"
        },
        {
          date: new Date(Date.now() - 16 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(600000, 0.35),
          category: "groceries",
          payment_method: "debit_card",
          merchant: "Supermarket 12"
        },
        {
          date: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(2500000, 0.25),
          category: "clothing",
          payment_method: "credit_card",
          merchant: "Fashion Store 78"
        },
        {
          date: new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(300000, 0.4),
          category: "dining",
          payment_method: "debit_card",
          merchant: "Restaurant 34"
        },
        {
          date: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
          amount: jitter(800000, 0.35),
          category: "transportation",
          payment_method: "bank_transfer",
          merchant: "Taxi Service"
        }
      ]
    };

    setSampleData(sampleUserData);
    return sampleUserData;
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.type !== 'application/json') {
        onError('Please select a JSON file');
        return;
      }
      if (file.size > 10 * 1024 * 1024) { // 10MB limit
        onError('File size must be less than 10MB');
        return;
      }
      setSelectedFile(file);
    }
  };

  const generateCreditScore = async (userData: any) => {
    if (!wallet.address) {
      onError('Wallet not connected');
      return;
    }

    try {
      setLoading(true);

      const requestData = {
        userAddress: wallet.address,
        dataTypes: consent.dataTypes,
        userData: userData,
        explain: true,
        bypassCache: true
      };

      console.log('Sending score request:', requestData);

      const response = await axios.post(`${API_BASE_URL}/api/score`, requestData, {
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json'
        }
      });

      console.log('Score response:', response.data);

      onScoreGenerated({
        creditScore: response.data.creditScore,
        confidence: response.data.confidence,
        riskCategory: response.data.riskCategory,
        topFeatures: response.data.topFeatures || [],
        explanation: response.data.explanation,
        processingTimeMs: response.data.processing_time_ms || 0
      });

    } catch (error: any) {
      console.error('Score generation error:', error);
      
      let errorMessage = 'Failed to generate credit score';
      if (error.response) {
        errorMessage = error.response.data?.message || error.response.data?.error || errorMessage;
      } else if (error.request) {
        errorMessage = 'Unable to connect to scoring service';
      } else {
        errorMessage = error.message;
      }
      
      onError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleSampleDataGeneration = () => {
    const userData = generateSampleData();
    generateCreditScore(userData);
  };

  const handleFileUpload = async () => {
    if (!selectedFile) {
      onError('Please select a file');
      return;
    }

    try {
      const fileContent = await selectedFile.text();
      const userData = JSON.parse(fileContent);
      
      // Validate required fields
      const requiredFields = ['sms_transactions', 'social_posts', 'ecommerce_orders'];
      for (const field of requiredFields) {
        if (!userData[field] || !Array.isArray(userData[field])) {
          throw new Error(`Missing or invalid field: ${field}`);
        }
      }

      generateCreditScore(userData);

    } catch (error: any) {
      console.error('File processing error:', error);
      
      let errorMessage = 'Failed to process uploaded file';
      if (error instanceof SyntaxError) {
        errorMessage = 'Invalid JSON format';
      } else if (error.message.includes('Missing')) {
        errorMessage = error.message;
      }
      
      onError(errorMessage);
    }
  };

  const downloadSampleFile = () => {
    const sampleData = generateSampleData();
    const blob = new Blob([JSON.stringify(sampleData, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-user-data.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="glass rounded-2xl p-8">
        <LoadingSpinner message="Generating your credit score..." />
        <div className="mt-4 text-center text-gray-300">
          <p>This may take a few seconds...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl p-8">
      <div className="mb-6">
        <h2 className="text-3xl font-bold text-white mb-2">Upload Your Data</h2>
        <p className="text-gray-300">
          Provide your financial data to generate an AI-powered credit score
        </p>
      </div>

      {/* Consent Status */}
      <div className="bg-green-500 bg-opacity-20 border border-green-500 rounded-lg p-4 mb-6">
        <div className="flex items-center">
          <svg className="w-5 h-5 text-green-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
          </svg>
          <div>
            <p className="text-green-200 font-semibold">Consent Verified</p>
            <p className="text-green-100 text-sm">
              Authorized data types: {consent.dataTypes.join(', ')}
            </p>
          </div>
        </div>
      </div>

      {/* Upload Method Selection */}
      <div className="mb-6">
        <h3 className="text-xl font-semibold text-white mb-4">Choose Data Source</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            onClick={() => setUploadMethod('sample')}
            className={`p-4 rounded-lg border-2 transition-colors ${
              uploadMethod === 'sample'
                ? 'border-primary-500 bg-primary-500 bg-opacity-20'
                : 'border-gray-600 bg-white bg-opacity-10 hover:bg-opacity-20'
            }`}
          >
            <div className="text-left">
              <h4 className="text-white font-semibold mb-2">Use Sample Data</h4>
              <p className="text-gray-300 text-sm">
                Generate demo data for quick testing
              </p>
            </div>
          </button>

          <button
            onClick={() => setUploadMethod('file')}
            className={`p-4 rounded-lg border-2 transition-colors ${
              uploadMethod === 'file'
                ? 'border-primary-500 bg-primary-500 bg-opacity-20'
                : 'border-gray-600 bg-white bg-opacity-10 hover:bg-opacity-20'
            }`}
          >
            <div className="text-left">
              <h4 className="text-white font-semibold mb-2">Upload JSON File</h4>
              <p className="text-gray-300 text-sm">
                Upload your own data in JSON format
              </p>
            </div>
          </button>
        </div>
      </div>

      {/* Upload Content */}
      {uploadMethod === 'sample' ? (
        <div className="space-y-6">
          <div className="bg-blue-500 bg-opacity-20 border border-blue-500 rounded-lg p-4">
            <h4 className="text-blue-200 font-semibold mb-2">Sample Data Preview</h4>
            <div className="text-blue-100 text-sm space-y-1">
              <p>• 5 SMS transactions (salary, expenses, transfers)</p>
              <p>• 4 social media posts with financial sentiment</p>
              <p>• 5 e-commerce orders across different categories</p>
              <p>• Realistic Vietnamese financial patterns</p>
            </div>
          </div>

          <div className="flex space-x-4">
            <button
              onClick={handleSampleDataGeneration}
              className="flex-1 px-6 py-3 bg-gradient-to-r from-primary-500 to-secondary-500 hover:from-primary-600 hover:to-secondary-600 text-white font-semibold rounded-lg transition-all"
            >
              Generate Score with Sample Data
            </button>
            
            <button
              onClick={downloadSampleFile}
              className="px-6 py-3 bg-gray-600 hover:bg-gray-700 text-white font-semibold rounded-lg transition-colors"
            >
              Download Sample
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* File Upload */}
          <div className="border-2 border-dashed border-gray-600 rounded-lg p-8 text-center">
            <input
              type="file"
              accept=".json"
              onChange={handleFileSelect}
              className="hidden"
              id="file-upload"
            />
            <label htmlFor="file-upload" className="cursor-pointer">
              <svg className="w-12 h-12 text-gray-400 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              <p className="text-white font-semibold mb-2">
                {selectedFile ? selectedFile.name : 'Click to upload JSON file'}
              </p>
              <p className="text-gray-400 text-sm">
                Maximum file size: 10MB
              </p>
            </label>
          </div>

          {selectedFile && (
            <div className="bg-green-500 bg-opacity-20 border border-green-500 rounded-lg p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <svg className="w-5 h-5 text-green-400 mr-3" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                  <div>
                    <p className="text-green-200 font-semibold">{selectedFile.name}</p>
                    <p className="text-green-100 text-sm">
                      {(selectedFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedFile(null)}
                  className="text-green-400 hover:text-green-300"
                >
                  <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {/* Data Format Info */}
          <div className="bg-gray-500 bg-opacity-20 border border-gray-500 rounded-lg p-4">
            <h4 className="text-gray-200 font-semibold mb-2">Required JSON Format</h4>
            <pre className="text-gray-300 text-xs overflow-x-auto">
{`{
  "sms_transactions": [
    {
      "date": "2024-01-01T00:00:00Z",
      "amount": 25000000,
      "type": "salary",
      "description": "Salary payment"
    }
  ],
  "social_posts": [
    {
      "date": "2024-01-01T00:00:00Z",
      "content": "Financial post content",
      "sentiment": "positive",
      "platform": "facebook"
    }
  ],
  "ecommerce_orders": [
    {
      "date": "2024-01-01T00:00:00Z",
      "amount": 500000,
      "category": "groceries",
      "payment_method": "credit_card",
      "merchant": "Store name"
    }
  ]
}`}
            </pre>
          </div>

          <button
            onClick={handleFileUpload}
            disabled={!selectedFile}
            className="w-full px-6 py-3 bg-gradient-to-r from-primary-500 to-secondary-500 hover:from-primary-600 hover:to-secondary-600 text-white font-semibold rounded-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Generate Credit Score
          </button>
        </div>
      )}

      {/* Processing Info */}
      <div className="mt-6 text-center text-sm text-gray-400">
        <p>Your data is processed securely and not stored permanently</p>
        <p>Processing typically takes 3-10 seconds</p>
      </div>
    </div>
  );
};

export default DataUpload;
