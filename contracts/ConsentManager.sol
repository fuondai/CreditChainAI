// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title ConsentManager
 * @dev Smart contract for managing user data consent on-chain
 * @author CreditChain AI Team
 */
contract ConsentManager {
    
    struct DataConsent {
        address user;
        string[] dataTypes;
        uint256 timestamp;
        uint256 expiryTime;
        bool isActive;
        bytes32 consentHash;
    }
    
    // Mappings
    mapping(address => DataConsent) public userConsents;
    mapping(address => mapping(string => bool)) public specificConsents;
    mapping(address => uint256) public consentCount;
    
    // Events
    event ConsentGranted(
        address indexed user, 
        string[] dataTypes, 
        uint256 timestamp, 
        uint256 expiryTime,
        bytes32 consentHash
    );
    
    event ConsentRevoked(
        address indexed user, 
        uint256 timestamp
    );
    
    event ConsentExpired(
        address indexed user, 
        uint256 timestamp
    );
    
    // Modifiers
    modifier onlyUser() {
        require(msg.sender != address(0), "Invalid user address");
        _;
    }
    
    modifier validDuration(uint256 _duration) {
        require(_duration > 0 && _duration <= 365 days, "Invalid duration");
        _;
    }
    
    modifier validDataTypes(string[] memory _dataTypes) {
        require(_dataTypes.length > 0, "At least one data type required");
        require(_dataTypes.length <= 10, "Too many data types");
        _;
    }
    
    /**
     * @dev Grant consent for specific data types
     * @param _dataTypes Array of data types user consents to
     * @param _duration Duration of consent in seconds
     */
    function grantConsent(
        string[] memory _dataTypes, 
        uint256 _duration
    ) 
        external 
        onlyUser 
        validDuration(_duration) 
        validDataTypes(_dataTypes) 
    {
        // Generate consent hash for integrity
        bytes32 consentHash = keccak256(
            abi.encodePacked(
                msg.sender, 
                _dataTypes, 
                block.timestamp,
                _duration
            )
        );
        
        // Store consent data
        userConsents[msg.sender] = DataConsent({
            user: msg.sender,
            dataTypes: _dataTypes,
            timestamp: block.timestamp,
            expiryTime: block.timestamp + _duration,
            isActive: true,
            consentHash: consentHash
        });
        
        // Update specific consent mappings
        for (uint i = 0; i < _dataTypes.length; i++) {
            specificConsents[msg.sender][_dataTypes[i]] = true;
        }
        
        // Increment consent count
        consentCount[msg.sender]++;
        
        emit ConsentGranted(
            msg.sender, 
            _dataTypes, 
            block.timestamp, 
            block.timestamp + _duration,
            consentHash
        );
    }
    
    /**
     * @dev Revoke all consents for the user
     */
    function revokeConsent() external onlyUser {
        require(userConsents[msg.sender].isActive, "No active consent found");
        
        DataConsent storage consent = userConsents[msg.sender];
        consent.isActive = false;
        
        // Clear specific consents
        for (uint i = 0; i < consent.dataTypes.length; i++) {
            specificConsents[msg.sender][consent.dataTypes[i]] = false;
        }
        
        emit ConsentRevoked(msg.sender, block.timestamp);
    }
    
    /**
     * @dev Verify if user has valid consent for specific data type
     * @param _user User address to check
     * @param _dataType Data type to verify
     * @return bool True if consent is valid and active
     */
    function verifyConsent(
        address _user, 
        string memory _dataType
    ) 
        external 
        view 
        returns (bool) 
    {
        DataConsent memory consent = userConsents[_user];
        
        // Check if consent exists and is active
        if (!consent.isActive) {
            return false;
        }
        
        // Check if consent has expired
        if (block.timestamp > consent.expiryTime) {
            return false;
        }
        
        // Check specific data type consent
        return specificConsents[_user][_dataType];
    }
    
    /**
     * @dev Check if consent has expired (can be called by anyone)
     * @param _user User address to check
     * @return bool True if consent has expired
     */
    function isConsentExpired(address _user) external view returns (bool) {
        DataConsent memory consent = userConsents[_user];
        return consent.isActive && block.timestamp > consent.expiryTime;
    }
    
    /**
     * @dev Get user consent details
     * @param _user User address
     * @return DataConsent struct with consent details
     */
    function getUserConsent(address _user) 
        external 
        view 
        returns (DataConsent memory) 
    {
        return userConsents[_user];
    }
    
    /**
     * @dev Get remaining time for consent
     * @param _user User address
     * @return uint256 Remaining seconds (0 if expired or inactive)
     */
    function getRemainingTime(address _user) external view returns (uint256) {
        DataConsent memory consent = userConsents[_user];
        
        if (!consent.isActive || block.timestamp >= consent.expiryTime) {
            return 0;
        }
        
        return consent.expiryTime - block.timestamp;
    }
    
    /**
     * @dev Batch verify multiple data types for a user
     * @param _user User address
     * @param _dataTypes Array of data types to verify
     * @return bool[] Array of verification results
     */
    function batchVerifyConsent(
        address _user, 
        string[] memory _dataTypes
    ) 
        external 
        view 
        returns (bool[] memory) 
    {
        bool[] memory results = new bool[](_dataTypes.length);
        
        for (uint i = 0; i < _dataTypes.length; i++) {
            results[i] = this.verifyConsent(_user, _dataTypes[i]);
        }
        
        return results;
    }
    
    /**
     * @dev Update consent expiry (extend or reduce)
     * @param _newDuration New duration from current time
     */
    function updateConsentDuration(uint256 _newDuration) 
        external 
        onlyUser 
        validDuration(_newDuration) 
    {
        require(userConsents[msg.sender].isActive, "No active consent found");
        
        DataConsent storage consent = userConsents[msg.sender];
        consent.expiryTime = block.timestamp + _newDuration;
        
        // Update consent hash
        consent.consentHash = keccak256(
            abi.encodePacked(
                msg.sender, 
                consent.dataTypes, 
                consent.timestamp,
                _newDuration
            )
        );
        
        emit ConsentGranted(
            msg.sender, 
            consent.dataTypes, 
            consent.timestamp, 
            consent.expiryTime,
            consent.consentHash
        );
    }
    
    /**
     * @dev Emergency function to mark expired consents (can be called by anyone)
     * @param _user User address to check and update
     */
    function markExpiredConsent(address _user) external {
        DataConsent storage consent = userConsents[_user];
        
        require(consent.isActive, "Consent already inactive");
        require(block.timestamp > consent.expiryTime, "Consent not yet expired");
        
        consent.isActive = false;
        
        // Clear specific consents
        for (uint i = 0; i < consent.dataTypes.length; i++) {
            specificConsents[_user][consent.dataTypes[i]] = false;
        }
        
        emit ConsentExpired(_user, block.timestamp);
    }
    
    /**
     * @dev Get contract statistics
     * @return totalUsers Total number of users who have granted consent
     * @return activeConsents Number of currently active consents
     */
    function getContractStats() 
        external 
        view 
        returns (uint256 totalUsers, uint256 activeConsents) 
    {
        // Note: This is a simplified version. In production, you'd want to track these more efficiently
        totalUsers = 0;
        activeConsents = 0;
        
        // This would require additional state variables to track efficiently
        // For demo purposes, returning placeholder values
        return (totalUsers, activeConsents);
    }
    
    /**
     * @dev Verify consent hash integrity
     * @param _user User address
     * @return bool True if consent hash is valid
     */
    function verifyConsentHash(address _user) external view returns (bool) {
        DataConsent memory consent = userConsents[_user];
        
        if (!consent.isActive) {
            return false;
        }
        
        bytes32 expectedHash = keccak256(
            abi.encodePacked(
                _user, 
                consent.dataTypes, 
                consent.timestamp,
                consent.expiryTime - consent.timestamp
            )
        );
        
        return consent.consentHash == expectedHash;
    }
}
