import React, { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import LoadingSpinner from './LoadingSpinner';

interface WalletState {
  address: string | null;
  provider: ethers.providers.Web3Provider | null;
  signer: ethers.Signer | null;
  connected: boolean;
}

interface ConsentManagerProps {
  wallet: WalletState;
  onConsentGranted: (consentData: {
    dataTypes: string[];
    expiryTime: number;
    transactionHash: string;
  }) => void;
  onError: (error: string) => void;
}

// Contract configuration from environment
const CONTRACT_ADDRESS = process.env.REACT_APP_CONTRACT_ADDRESS || '0x0000000000000000000000000000000000000000';
const NETWORK_ID = process.env.REACT_APP_NETWORK_ID || '80002'; // Polygon Amoy
// Demo mode is disabled in production; can be enabled explicitly via env for non-prod
const DEMO_MODE = (process.env.NODE_ENV !== 'production') && (process.env.REACT_APP_DEMO_MODE === 'true');

// Simplified ABI for ConsentManager
const CONSENT_ABI = [
  "function grantConsent(string[] memory _dataTypes, uint256 _duration) external",
  "function revokeConsent() external",
  "function verifyConsent(address _user, string memory _dataType) external view returns (bool)",
  "function getUserConsent(address _user) external view returns (tuple(address user, string[] dataTypes, uint256 timestamp, uint256 expiryTime, bool isActive, bytes32 consentHash))",
  "function getRemainingTime(address _user) external view returns (uint256)",
  "event ConsentGranted(address indexed user, string[] dataTypes, uint256 timestamp, uint256 expiryTime, bytes32 consentHash)"
];

const ConsentManager: React.FC<ConsentManagerProps> = ({
  wallet,
  onConsentGranted,
  onError
}) => {
  const [loading, setLoading] = useState(false);
  const [selectedDataTypes, setSelectedDataTypes] = useState<string[]>([
    'sms',
    'social_media',
    'ecommerce'
  ]);
  const [duration, setDuration] = useState(30); // days
  const [existingConsent, setExistingConsent] = useState<any>(null);

  const dataTypeOptions = [
    { id: 'sms', label: 'SMS Transactions', description: 'Financial transaction messages' },
    { id: 'social_media', label: 'Social Media', description: 'Financial sentiment from posts' },
    { id: 'ecommerce', label: 'E-commerce', description: 'Online purchase history' },
    { id: 'browser_history', label: 'Browser History', description: 'Financial website visits' },
    { id: 'banking', label: 'Banking Data', description: 'Account balance and transactions' },
    { id: 'location', label: 'Location Data', description: 'Geographic spending patterns' }
  ];

  // Check for existing consent
  useEffect(() => {
    checkExistingConsent();
  }, [wallet.address]);

  const checkExistingConsent = async () => {
    if (!wallet.provider || !wallet.address) return;

    try {
      if (DEMO_MODE) {
        // In demo mode, do not query blockchain
        return;
      }

      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONSENT_ABI, wallet.provider);
      const consentData = await contract.getUserConsent(wallet.address);
      
      if (consentData.isActive && consentData.expiryTime > Math.floor(Date.now() / 1000)) {
        setExistingConsent({
          dataTypes: consentData.dataTypes,
          expiryTime: consentData.expiryTime,
          transactionHash: 'existing'
        });
      }
    } catch (error) {
      console.error('Could not check existing consent:', error);
      // In demo mode, we'll assume no existing consent
    }
  };

  const handleDataTypeChange = (dataType: string, checked: boolean) => {
    if (checked) {
      setSelectedDataTypes(prev => [...prev, dataType]);
    } else {
      setSelectedDataTypes(prev => prev.filter(type => type !== dataType));
    }
  };

  const grantConsent = async () => {
    if (!wallet.provider || !wallet.signer || selectedDataTypes.length === 0) {
      onError('Please select data types and ensure wallet is connected');
      return;
    }

    if (DEMO_MODE) {
      // Demo mode: simulate successful consent
      setLoading(true);
      setTimeout(() => {
        const mockTxHash = '0x' + Math.random().toString(16).substr(2, 64);
        onConsentGranted({
          dataTypes: selectedDataTypes,
          expiryTime: Math.floor(Date.now() / 1000) + (duration * 24 * 60 * 60),
          transactionHash: mockTxHash
        });
        setLoading(false);
      }, 800);
      return;
    }

    try {
      setLoading(true);

      // Check network
      const network = await wallet.provider.getNetwork();
      if (network.chainId.toString() !== NETWORK_ID) {
        throw new Error(`Please switch to Polygon Amoy testnet (Chain ID: ${NETWORK_ID})`);
      }

      const contract = new ethers.Contract(CONTRACT_ADDRESS, CONSENT_ABI, wallet.signer);
      const durationInSeconds = duration * 24 * 60 * 60; // Convert days to seconds

      console.log('Granting consent for:', selectedDataTypes);
      console.log('Duration:', duration, 'days');

      const tx = await contract.grantConsent(selectedDataTypes, durationInSeconds, {
        gasLimit: 300000 // Set gas limit to avoid estimation issues
      });

      console.log('Transaction sent:', tx.hash);

      // Wait for confirmation
      const receipt = await tx.wait();
      console.log('Transaction confirmed:', receipt);

      const expiryTime = Math.floor(Date.now() / 1000) + durationInSeconds;

      onConsentGranted({
        dataTypes: selectedDataTypes,
        expiryTime,
        transactionHash: tx.hash
      });

    } catch (error: any) {
      console.error('Consent grant error:', error);
      
      let errorMessage = 'Failed to grant consent';
      if (error.message.includes('user rejected')) {
        errorMessage = 'Transaction was rejected by user';
      } else if (error.message.includes('insufficient funds')) {
        errorMessage = 'Insufficient funds for gas fees';
      } else if (error.message.includes('Chain ID')) {
        errorMessage = error.message;
      } else if (error.reason) {
        errorMessage = error.reason;
      }
      
      onError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const useExistingConsent = () => {
    if (existingConsent) {
      onConsentGranted({
        dataTypes: existingConsent.dataTypes,
        expiryTime: existingConsent.expiryTime,
        transactionHash: 'existing'
      });
    }
  };

  if (loading) {
    return (
      <div className="glass rounded-2xl p-8">
        <LoadingSpinner message="Processing consent transaction..." />
      </div>
    );
  }

  return (
    <div className="glass rounded-2xl p-8 md:p-10">
      <div className="mb-6">
        <h2 className="text-3xl md:text-4xl font-semibold text-white tracking-tight mb-2">Data Consent Management</h2>
        <p className="text-gray-200">
          Grant permission for CreditChain AI to analyze your data for credit scoring
        </p>
      </div>

      {existingConsent && (
        <div className="bg-green-500 bg-opacity-20 border border-green-500 rounded-lg p-4 mb-6">
          <div className="flex items-start">
            <svg className="w-5 h-5 text-green-400 mt-0.5 mr-3" fill="currentColor" viewBox="0 0 20 20">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            <div className="flex-1">
              <h3 className="text-green-200 font-semibold">Existing Consent Found</h3>
              <p className="text-green-100 text-sm mt-1">
                You have active consent for: {existingConsent.dataTypes.join(', ')}
              </p>
              <p className="text-green-100 text-sm">
                Expires: {new Date(existingConsent.expiryTime * 1000).toLocaleDateString()}
              </p>
              <button
                onClick={useExistingConsent}
                className="mt-2 px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm transition-colors"
              >
                Use Existing Consent
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-6">
        {/* Data Types Selection */}
        <div>
          <h3 className="text-xl font-semibold text-white mb-4">Select Data Types</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dataTypeOptions.map((option) => (
              <label
                key={option.id}
                className="flex items-start space-x-3 p-4 rounded-xl bg-gray-800/60 border border-white/10 cursor-pointer hover:bg-gray-800/80 transition-colors"
              >
                <input
                  type="checkbox"
                  checked={selectedDataTypes.includes(option.id)}
                  onChange={(e) => handleDataTypeChange(option.id, e.target.checked)}
                  className="mt-1 w-4 h-4 text-primary-500 bg-transparent border-gray-400 rounded focus:ring-primary-500"
                />
                <div className="flex-1">
                  <div className="text-white font-medium">{option.label}</div>
                  <div className="text-gray-300 text-sm">{option.description}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {/* Duration Selection */}
        <div>
          <h3 className="text-xl font-semibold text-white mb-4">Consent Duration</h3>
          <div className="flex items-center space-x-4">
            <input
              type="range"
              min="1"
              max="365"
              value={duration}
              onChange={(e) => setDuration(parseInt(e.target.value))}
              className="flex-1 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
            />
            <div className="text-white font-medium w-20 text-right">
              {duration} day{duration !== 1 ? 's' : ''}
            </div>
          </div>
          <div className="flex justify-between text-sm text-gray-400 mt-2">
            <span>1 day</span>
            <span>1 year</span>
          </div>
        </div>

        {/* Privacy Notice */}
        <div className="bg-blue-500 bg-opacity-20 border border-blue-500 rounded-lg p-4">
          <h4 className="text-blue-200 font-semibold mb-2">Privacy & Security</h4>
          <ul className="text-blue-100 text-sm space-y-1">
            <li>• Your consent is recorded on the blockchain for transparency</li>
            <li>• You can revoke consent at any time</li>
            <li>• Data is processed locally and not stored permanently</li>
            <li>• Only aggregated features are used for scoring</li>
          </ul>
        </div>

        {/* Action Buttons */}
        <div className="flex space-x-4">
          <button
            onClick={grantConsent}
            disabled={selectedDataTypes.length === 0 || loading}
            className="flex-1 px-6 py-3 bg-gradient-to-r from-primary-600 to-secondary-600 hover:from-primary-500 hover:to-secondary-500 text-white font-semibold rounded-xl shadow focus:outline-none focus:ring-2 focus:ring-primary-400/60 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Grant Consent
          </button>
          
          <button
            onClick={() => window.open('https://docs.creditchain.ai/privacy', '_blank')}
            className="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white font-semibold rounded-xl transition-colors border border-white/10"
          >
            Privacy Policy
          </button>
        </div>

        {/* Network Info */}
        <div className="text-center text-sm text-gray-400">
          <p>Contract: {CONTRACT_ADDRESS && CONTRACT_ADDRESS.length > 10 ? `${CONTRACT_ADDRESS.slice(0, 6)}...${CONTRACT_ADDRESS.slice(-4)}` : 'Not configured'}</p>
          <p>Network: {NETWORK_ID} {NETWORK_ID === '80002' ? '(Polygon Amoy Testnet)' : ''}</p>
        </div>
      </div>
    </div>
  );
};

export default ConsentManager;
