const { ethers } = require("hardhat");
const fs = require("fs");
const path = require("path");

async function main() {
  console.log("Deploying ConsentManager contract...");

  // Get the ContractFactory and Signers
  const [deployer] = await ethers.getSigners();
  
  console.log("Deploying contracts with the account:", deployer.address);
  console.log("Account balance:", (await deployer.getBalance()).toString());

  // Deploy ConsentManager
  const ConsentManager = await ethers.getContractFactory("ConsentManager");
  const consentManager = await ConsentManager.deploy();

  await consentManager.deployed();

  console.log("ConsentManager deployed to:", consentManager.address);
  console.log("Transaction hash:", consentManager.deployTransaction.hash);

  // Save deployment info
  const deploymentInfo = {
    contractAddress: consentManager.address,
    deployerAddress: deployer.address,
    transactionHash: consentManager.deployTransaction.hash,
    network: hre.network.name,
    timestamp: new Date().toISOString(),
    blockNumber: consentManager.deployTransaction.blockNumber
  };

  // Save to file
  const deploymentPath = path.join(__dirname, "../deployments.json");
  let deployments = {};
  
  if (fs.existsSync(deploymentPath)) {
    deployments = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  }
  
  deployments[hre.network.name] = deploymentInfo;
  fs.writeFileSync(deploymentPath, JSON.stringify(deployments, null, 2));

  console.log("Deployment info saved to deployments.json");

  // Generate ABI file for frontend
  const artifactPath = path.join(__dirname, "../artifacts/contracts/ConsentManager.sol/ConsentManager.json");
  const artifact = JSON.parse(fs.readFileSync(artifactPath, "utf8"));
  
  const abiPath = path.join(__dirname, "../../frontend/src/contracts/ConsentManager.json");
  const frontendDir = path.dirname(abiPath);
  
  if (!fs.existsSync(frontendDir)) {
    fs.mkdirSync(frontendDir, { recursive: true });
  }
  
  const contractData = {
    address: consentManager.address,
    abi: artifact.abi,
    network: hre.network.name,
    deployedAt: new Date().toISOString()
  };
  
  fs.writeFileSync(abiPath, JSON.stringify(contractData, null, 2));
  console.log("Contract ABI and address saved for frontend");

  // Test basic functionality (only in non-production or if explicitly enabled)
  const shouldRunDemo = process.env.NODE_ENV !== 'production' || process.env.DEMO_POST_DEPLOY === 'true';
  if (shouldRunDemo) {
    console.log("\nTesting basic contract functionality (demo mode)...");
    try {
      const dataTypes = ["sms", "social_media", "ecommerce"];
      const duration = 30 * 24 * 60 * 60; // 30 days in seconds
      const tx = await consentManager.grantConsent(dataTypes, duration);
      await tx.wait();
      console.log("✅ Consent granted successfully");
      console.log("Grant consent tx hash:", tx.hash);
      const hasConsent = await consentManager.verifyConsent(deployer.address, "sms");
      console.log("✅ Consent verification:", hasConsent);
      const consentDetails = await consentManager.getUserConsent(deployer.address);
      console.log("✅ Consent details retrieved");
      console.log("  - Data types:", consentDetails.dataTypes);
      console.log("  - Expiry time:", new Date(consentDetails.expiryTime * 1000).toISOString());
      console.log("  - Is active:", consentDetails.isActive);
      const testTxs = {
        grantConsentTx: tx.hash,
        contractAddress: consentManager.address,
        testUser: deployer.address,
        dataTypes: dataTypes,
        network: hre.network.name
      };
      fs.writeFileSync(
        path.join(__dirname, "../test-transactions.json"), 
        JSON.stringify(testTxs, null, 2)
      );
      console.log("✅ Test transactions saved for demo");
    } catch (error) {
      console.error("❌ Error testing contract:", error.message);
    }
  }

  console.log("\nDeployment completed successfully!");
  console.log("Contract address:", consentManager.address);
  console.log("Network:", hre.network.name);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
