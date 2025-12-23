import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface ChainData {
  id: string;
  name: string;
  encryptedBalance: string;
  publicValue1: number;
  publicValue2: number;
  description: string;
  creator: string;
  timestamp: number;
  isVerified: boolean;
  decryptedValue?: number;
  color: string;
}

interface StatData {
  label: string;
  value: number;
  unit: string;
  change: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [chains, setChains] = useState<ChainData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingData, setCreatingData] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newData, setNewData] = useState({ name: "", balance: "", public1: "", description: "" });
  const [selectedChain, setSelectedChain] = useState<ChainData | null>(null);
  const [decryptedValue, setDecryptedValue] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [stats, setStats] = useState<StatData[]>([]);
  const [flowSteps] = useState<string[]>([
    "Encrypted Scan Initiated",
    "Cross-chain Data Fetch",
    "FHE Processing",
    "Balance Calculation",
    "Rebalancing Decision",
    "Encrypted Transfer"
  ]);
  const [activeStep, setActiveStep] = useState(0);
  const [searchTerm, setSearchTerm] = useState("");

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setChains([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const chainsList: ChainData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          const colors = ['#C0C0C0', '#D4AF37', '#C9C0BB', '#6A7E8A', '#B5B5B5'];
          const randomColor = colors[Math.floor(Math.random() * colors.length)];
          
          chainsList.push({
            id: businessId,
            name: businessData.name,
            encryptedBalance: "0x" + businessId.slice(-8),
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            description: businessData.description,
            creator: businessData.creator,
            timestamp: Number(businessData.timestamp),
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            color: randomColor
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setChains(chainsList);
      updateStats(chainsList);
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setChains([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const updateStats = (chainsList: ChainData[]) => {
    const totalValue = chainsList.reduce((sum, chain) => sum + chain.publicValue1, 0);
    const verifiedCount = chainsList.filter(chain => chain.isVerified).length;
    
    setStats([
      { label: "Total Chains", value: chainsList.length, unit: "", change: 0 },
      { label: "Total Value", value: totalValue, unit: "ETH", change: 2.5 },
      { label: "Verified Data", value: verifiedCount, unit: "", change: 1.8 },
      { label: "Avg Balance", value: chainsList.length > 0 ? totalValue / chainsList.length : 0, unit: "ETH", change: -0.5 }
    ]);
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createData = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingData(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating with FHE" });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("No contract");
      
      const balanceValue = parseInt(newData.balance) || 0;
      const businessId = `chain-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, balanceValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        parseInt(newData.public1) || 0,
        0,
        newData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting confirmation" });
      await tx.wait();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data created" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewData({ name: "", balance: "", public1: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Creation failed";
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingData(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption" });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleAvailableClick = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
      }
    } catch (error) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const renderFlowChart = () => {
    return (
      <div className="flow-container">
        {flowSteps.map((step, index) => (
          <div 
            key={index} 
            className={`flow-step ${index <= activeStep ? 'active' : ''}`}
            onMouseEnter={() => setActiveStep(index)}
          >
            <div className="step-circle">
              {index + 1}
            </div>
            <div className="step-label">{step}</div>
            {index < flowSteps.length - 1 && (
              <div className="step-connector"></div>
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderStats = () => {
    return (
      <div className="stats-grid">
        {stats.map((stat, index) => (
          <div key={index} className="stat-card metal-card">
            <div className="stat-label">{stat.label}</div>
            <div className="stat-value">{stat.value.toLocaleString()} {stat.unit}</div>
            <div className={`stat-change ${stat.change >= 0 ? 'positive' : 'negative'}`}>
              {stat.change >= 0 ? '+' : ''}{stat.change}%
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderChart = () => {
    const data = [65, 59, 80, 81, 56, 55, 40];
    const max = Math.max(...data);
    
    return (
      <div className="chart-container metal-card">
        <h3>Cross-chain Liquidity Distribution</h3>
        <div className="chart-bars">
          {data.map((value, index) => {
            const percentage = (value / max) * 100;
            return (
              <div key={index} className="chart-bar-wrapper">
                <div className="chart-bar-label">Chain {index + 1}</div>
                <div className="chart-bar-bg">
                  <div 
                    className="chart-bar-fill" 
                    style={{ height: `${percentage}%` }}
                  ></div>
                </div>
                <div className="chart-bar-value">{value}K</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const filteredChains = chains.filter(chain =>
    chain.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    chain.description.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) return (
    <div className="loading-screen">
      <div className="metal-spinner"></div>
      <p>Loading Bridge Rebalancer...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo-section">
          <div className="logo-icon">⚖️</div>
          <div className="logo-text">
            <h1>BridgeRebalancer Pro</h1>
            <p className="logo-subtitle">Confidential Cross-chain Liquidity</p>
          </div>
        </div>
        
        <div className="header-actions">
          <button 
            onClick={handleAvailableClick} 
            className="action-btn metal-btn"
          >
            Check Contract
          </button>
          <button 
            onClick={handleCreateClick} 
            className={`action-btn metal-btn primary ${!isConnected || !isInitialized ? 'disabled' : ''}`}
            title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
          >
            + Add Chain
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE operations
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-modal metal-modal">
            <div className="modal-header">
              <h2>Connect Wallet</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            
            <div className="modal-body">
              <div className="connect-icon">⚡</div>
              <h3>Wallet Required</h3>
              <p>Connect wallet to:</p>
              
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Initialize FHE</h4>
                    <p>Enable encrypted operations</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Add Data</h4>
                    <p>Create encrypted chain data</p>
                  </div>
                </div>
                
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Decrypt Values</h4>
                    <p>Access encrypted data</p>
                  </div>
                </div>
              </div>
              
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <main className="main-content">
        <div className="left-panel">
          <div className="panel-header">
            <h2>Liquidity Statistics</h2>
            <button 
              onClick={loadData} 
              className="refresh-btn metal-btn" 
              disabled={isRefreshing}
            >
              {isRefreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
          
          {renderStats()}
          
          <div className="search-section">
            <input
              type="text"
              placeholder="Search chains..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="search-input metal-input"
            />
          </div>
          
          {renderChart()}
          
          <div className="flow-section metal-card">
            <h3>Rebalancing Process Flow</h3>
            {renderFlowChart()}
          </div>
        </div>
        
        <div className="right-panel">
          <div className="panel-header">
            <h2>Cross-chain Status</h2>
            <div className="header-actions">
              <span className="chain-count">{chains.length} Chains</span>
            </div>
          </div>
          
          {!isConnected && (
            <div className="view-only-notice metal-card">
              <div className="notice-icon">👁️</div>
              <div className="notice-content">
                <h4>View Only Mode</h4>
                <p>Connect wallet for full functionality:</p>
                <ul>
                  <li>• Add chain data with FHE</li>
                  <li>• Decrypt and verify data</li>
                  <li>• Execute rebalancing</li>
                </ul>
              </div>
            </div>
          )}
          
          <div className="chains-list">
            {filteredChains.length === 0 ? (
              <div className="no-chains metal-card">
                <p>No chain data found</p>
                <button 
                  className="action-btn metal-btn primary"
                  onClick={handleCreateClick}
                  title={!isConnected ? "Connect wallet" : !isInitialized ? "FHEVM initializing" : ""}
                >
                  {!isConnected ? "Connect to Add" : "Add First Chain"}
                </button>
              </div>
            ) : filteredChains.map((chain, index) => (
              <div 
                className={`chain-item metal-card ${selectedChain?.id === chain.id ? "selected" : ""} ${chain.isVerified ? "verified" : ""}`} 
                key={index}
                onClick={() => setSelectedChain(chain)}
              >
                <div className="chain-header">
                  <div className="chain-color" style={{ backgroundColor: chain.color }}></div>
                  <div className="chain-title">{chain.name}</div>
                  <div className="chain-status">
                    {chain.isVerified ? "✅ Verified" : "🔐 Encrypted"}
                  </div>
                </div>
                <div className="chain-meta">
                  <span>Balance: {chain.encryptedBalance}</span>
                  <span>Public: {chain.publicValue1}</span>
                </div>
                <div className="chain-description">{chain.description}</div>
                <div className="chain-footer">
                  <span className="chain-creator">Creator: {chain.creator.substring(0, 6)}...{chain.creator.substring(38)}</span>
                  <span className="chain-date">{new Date(chain.timestamp * 1000).toLocaleDateString()}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
      
      {showCreateModal && (
        <ModalCreateData 
          onSubmit={createData} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingData} 
          data={newData} 
          setData={setNewData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedChain && (
        <DetailModal 
          chain={selectedChain} 
          onClose={() => { 
            setSelectedChain(null); 
            setDecryptedValue(null); 
          }} 
          decryptedValue={decryptedValue} 
          setDecryptedValue={setDecryptedValue} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedChain.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content metal-card">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="metal-spinner small"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateData: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  data: any;
  setData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, data, setData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'balance' || name === 'public1') {
      const intValue = value.replace(/[^\d]/g, '');
      setData({ ...data, [name]: intValue });
    } else {
      setData({ ...data, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-modal metal-modal">
        <div className="modal-header">
          <h2>Add Chain Data</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="fhe-notice metal-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Balance encrypted with FHE (Integer only)</p>
          </div>
          
          <div className="form-group">
            <label>Chain Name *</label>
            <input 
              type="text" 
              name="name" 
              value={data.name} 
              onChange={handleChange} 
              className="metal-input"
              placeholder="Enter chain name..." 
            />
          </div>
          
          <div className="form-group">
            <label>Encrypted Balance (Integer) *</label>
            <input 
              type="number" 
              name="balance" 
              value={data.balance} 
              onChange={handleChange} 
              className="metal-input"
              placeholder="Enter balance..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted</div>
          </div>
          
          <div className="form-group">
            <label>Public Value *</label>
            <input 
              type="number" 
              min="0" 
              name="public1" 
              value={data.public1} 
              onChange={handleChange} 
              className="metal-input"
              placeholder="Enter public value..." 
            />
            <div className="data-type-label">Public Data</div>
          </div>
          
          <div className="form-group">
            <label>Description</label>
            <textarea 
              name="description" 
              value={data.description} 
              onChange={handleChange} 
              className="metal-input"
              placeholder="Enter description..." 
              rows={3}
            />
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !data.name || !data.balance || !data.public1} 
            className="submit-btn metal-btn primary"
          >
            {creating || isEncrypting ? "Encrypting..." : "Add Chain"}
          </button>
        </div>
      </div>
    </div>
  );
};

const DetailModal: React.FC<{
  chain: ChainData;
  onClose: () => void;
  decryptedValue: number | null;
  setDecryptedValue: (value: number | null) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ chain, onClose, decryptedValue, setDecryptedValue, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedValue !== null) { 
      setDecryptedValue(null); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedValue(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="detail-modal metal-modal">
        <div className="modal-header">
          <h2>Chain Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        
        <div className="modal-body">
          <div className="chain-header-modal">
            <div className="chain-color-modal" style={{ backgroundColor: chain.color }}></div>
            <div className="chain-info">
              <h3>{chain.name}</h3>
              <div className="chain-meta-modal">
                <span>Creator: {chain.creator.substring(0, 6)}...{chain.creator.substring(38)}</span>
                <span>Created: {new Date(chain.timestamp * 1000).toLocaleDateString()}</span>
              </div>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Data</h3>
            
            <div className="data-grid">
              <div className="data-item metal-card">
                <div className="data-label">Encrypted Balance</div>
                <div className="data-value encrypted">{chain.encryptedBalance}</div>
                <div className="data-badge encrypted">FHE Encrypted</div>
              </div>
              
              <div className="data-item metal-card">
                <div className="data-label">Public Value</div>
                <div className="data-value">{chain.publicValue1}</div>
                <div className="data-badge public">Public</div>
              </div>
              
              <div className="data-item metal-card">
                <div className="data-label">Status</div>
                <div className="data-value">
                  {chain.isVerified ? "Verified" : "Encrypted"}
                </div>
                <div className={`data-badge ${chain.isVerified ? 'verified' : 'encrypted'}`}>
                  {chain.isVerified ? '✅ Verified' : '🔐 Encrypted'}
                </div>
              </div>
              
              <div className="data-item metal-card">
                <div className="data-label">Decrypted Value</div>
                <div className="data-value">
                  {chain.isVerified && chain.decryptedValue ? 
                    `${chain.decryptedValue}` : 
                    decryptedValue !== null ? 
                    `${decryptedValue}` : 
                    "🔒 Hidden"
                  }
                </div>
                <div className="data-badge">
                  {chain.isVerified ? 'On-chain' : decryptedValue !== null ? 'Local' : 'Hidden'}
                </div>
              </div>
            </div>
            
            <div className="decrypt-section">
              {!isConnected ? (
                <button 
                  className="decrypt-btn metal-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn metal-btn disabled"
                  title="FHEVM initializing"
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn metal-btn ${(chain.isVerified || decryptedValue !== null) ? 'success' : 'primary'}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : chain.isVerified ? (
                    "✅ On-chain Verified"
                  ) : decryptedValue !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Decrypt Balance"
                  )}
                </button>
              )}
              
              <div className="fhe-info">
                <div className="fhe-icon">⚙️</div>
                <div>
                  <strong>FHE Process</strong>
                  <p>Click to decrypt with FHE and verify on-chain</p>
                </div>
              </div>
            </div>
          </div>
          
          <div className="description-section metal-card">
            <h3>Description</h3>
            <p>{chain.description}</p>
          </div>
        </div>
        
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Close</button>
          {!chain.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="submit-btn metal-btn primary"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;