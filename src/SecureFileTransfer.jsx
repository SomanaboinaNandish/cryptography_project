import React, { useState } from 'react';
import { Upload, Download, Key, Lock, Shield, FileText, CheckCircle, AlertCircle, Info } from 'lucide-react';

function App() {
  const [file, setFile] = useState(null);
  const [encryptedPackage, setEncryptedPackage] = useState(null);
  const [decryptedData, setDecryptedData] = useState(null);
  const [rsaKeyPair, setRsaKeyPair] = useState(null);
  const [aesKey, setAesKey] = useState(null);
  const [status, setStatus] = useState({ message: '', type: 'info' });
  const [activeTab, setActiveTab] = useState('encrypt');
  const [processing, setProcessing] = useState(false);

  // Helper functions
  const arrayBufferToBase64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  };

  const base64ToArrayBuffer = (base64) => {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  };

  const updateStatus = (message, type = 'info') => {
    setStatus({ message, type });
    console.log(`[${type.toUpperCase()}] ${message}`);
  };

  // Generate RSA key pair
  const generateRSAKeys = async () => {
    try {
      setProcessing(true);
      updateStatus('Generating RSA-2048 key pair...', 'info');
      
      const keyPair = await window.crypto.subtle.generateKey(
        {
          name: "RSA-OAEP",
          modulusLength: 2048,
          publicExponent: new Uint8Array([1, 0, 1]),
          hash: "SHA-256",
        },
        true,
        ["encrypt", "decrypt"]
      );
      
      setRsaKeyPair(keyPair);
      updateStatus('✓ RSA-2048 key pair generated successfully!', 'success');
    } catch (err) {
      updateStatus(`✗ Error generating RSA keys: ${err.message}`, 'error');
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  // Generate AES key
  const generateAESKey = async () => {
    try {
      setProcessing(true);
      updateStatus('Generating AES-256 key...', 'info');
      
      const key = await window.crypto.subtle.generateKey(
        {
          name: "AES-GCM",
          length: 256,
        },
        true,
        ["encrypt", "decrypt"]
      );
      
      setAesKey(key);
      updateStatus('✓ AES-256 key generated successfully!', 'success');
    } catch (err) {
      updateStatus(`✗ Error generating AES key: ${err.message}`, 'error');
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  // Handle file selection
  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
      setFile(selectedFile);
      updateStatus(`✓ File selected: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(2)} KB)`, 'success');
    }
  };

  // Encrypt file
  const encryptFile = async () => {
    if (!file) {
      updateStatus('✗ Please select a file first!', 'error');
      return;
    }
    if (!rsaKeyPair) {
      updateStatus('✗ Please generate RSA keys first!', 'error');
      return;
    }
    if (!aesKey) {
      updateStatus('✗ Please generate AES key first!', 'error');
      return;
    }

    try {
      setProcessing(true);
      updateStatus('Step 1/5: Reading file...', 'info');
      
      // Read file as ArrayBuffer
      const fileData = await file.arrayBuffer();
      
      updateStatus('Step 2/5: Encrypting file with AES-256 (Symmetric)...', 'info');
      
      // Generate random IV for AES
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      
      // Encrypt file data with AES (SYMMETRIC ENCRYPTION)
      const encryptedFileData = await window.crypto.subtle.encrypt(
        {
          name: "AES-GCM",
          iv: iv
        },
        aesKey,
        fileData
      );
      
      console.log('✓ File encrypted with AES-256');
      
      updateStatus('Step 3/5: Exporting AES key...', 'info');
      
      // Export AES key as raw bytes
      const aesKeyRaw = await window.crypto.subtle.exportKey("raw", aesKey);
      
      console.log('✓ AES key exported, size:', aesKeyRaw.byteLength, 'bytes');
      
      updateStatus('Step 4/5: Encrypting AES key with RSA-2048 (Asymmetric)...', 'info');
      
      // Encrypt AES key with RSA public key (ASYMMETRIC ENCRYPTION)
      const encryptedAesKey = await window.crypto.subtle.encrypt(
        {
          name: "RSA-OAEP"
        },
        rsaKeyPair.publicKey,
        aesKeyRaw
      );
      
      console.log('✓ AES key encrypted with RSA public key, size:', encryptedAesKey.byteLength, 'bytes');
      
      updateStatus('Step 5/5: Packaging encrypted data...', 'info');
      
      // Create encrypted package
      const pkg = {
        version: "1.0",
        encryptedFile: arrayBufferToBase64(encryptedFileData),
        encryptedAesKey: arrayBufferToBase64(encryptedAesKey),
        iv: arrayBufferToBase64(iv),
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        timestamp: new Date().toISOString(),
        encryption: {
          file: "AES-256-GCM",
          key: "RSA-OAEP-2048"
        }
      };
      
      setEncryptedPackage(pkg);
      updateStatus('✓ File encrypted successfully! AES-256 for file, RSA-2048 for key protection.', 'success');
      console.log('✓ Encryption complete. Package ready for download.');
    } catch (err) {
      updateStatus(`✗ Encryption failed: ${err.message}`, 'error');
      console.error('Encryption error:', err);
    } finally {
      setProcessing(false);
    }
  };

  // Decrypt file
  const decryptFile = async () => {
    if (!encryptedPackage) {
      updateStatus('✗ No encrypted package available!', 'error');
      return;
    }
    if (!rsaKeyPair) {
      updateStatus('✗ Private key not available!', 'error');
      return;
    }

    try {
      setProcessing(true);
      updateStatus('Step 1/3: Decrypting AES key with RSA private key...', 'info');
      
      // Convert base64 back to ArrayBuffer
      const encryptedAesKeyBuffer = base64ToArrayBuffer(encryptedPackage.encryptedAesKey);
      
      // Decrypt AES key using RSA private key
      const decryptedAesKeyRaw = await window.crypto.subtle.decrypt(
        {
          name: "RSA-OAEP"
        },
        rsaKeyPair.privateKey,
        encryptedAesKeyBuffer
      );
      
      updateStatus('Step 2/3: Importing decrypted AES key...', 'info');
      
      // Import the decrypted AES key
      const importedAesKey = await window.crypto.subtle.importKey(
        "raw",
        decryptedAesKeyRaw,
        {
          name: "AES-GCM",
          length: 256
        },
        false,
        ["decrypt"]
      );
      
      updateStatus('Step 3/3: Decrypting file with AES key...', 'info');
      
      // Get IV and encrypted file data
      const iv = base64ToArrayBuffer(encryptedPackage.iv);
      const encryptedFileBuffer = base64ToArrayBuffer(encryptedPackage.encryptedFile);
      
      // Decrypt file
      const decryptedFileData = await window.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: iv
        },
        importedAesKey,
        encryptedFileBuffer
      );
      
      setDecryptedData({
        data: decryptedFileData,
        fileName: encryptedPackage.fileName,
        fileType: encryptedPackage.fileType
      });
      
      updateStatus('✓ File decrypted successfully! Ready to download.', 'success');
    } catch (err) {
      updateStatus(`✗ Decryption failed: ${err.message}`, 'error');
      console.error('Decryption error:', err);
    } finally {
      setProcessing(false);
    }
  };

  // Download encrypted package
  const downloadEncrypted = () => {
    if (!encryptedPackage) return;
    
    const jsonStr = JSON.stringify(encryptedPackage, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `encrypted_${encryptedPackage.fileName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    updateStatus('✓ Encrypted package downloaded!', 'success');
  };

  // Download decrypted file
  const downloadDecrypted = () => {
    if (!decryptedData) return;
    
    const blob = new Blob([decryptedData.data], { type: decryptedData.fileType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `decrypted_${decryptedData.fileName}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    updateStatus('✓ Decrypted file downloaded!', 'success');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-4 md:p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Shield className="w-10 h-10 md:w-12 md:h-12 text-purple-400" />
            <h1 className="text-3xl md:text-4xl font-bold text-white">Secure File Transfer</h1>
          </div>
          <p className="text-purple-200 text-sm md:text-base">Hybrid Encryption: RSA-2048 + AES-256-GCM</p>
        </div>

        {/* Key Generation */}
        <div className="bg-slate-800 rounded-lg p-4 md:p-6 mb-6 shadow-xl border border-purple-500/30">
          <h2 className="text-xl md:text-2xl font-semibold text-white mb-4 flex items-center gap-2">
            <Key className="w-5 h-5 md:w-6 md:h-6 text-purple-400" />
            Step 1: Generate Keys
          </h2>
          
          <div className="grid md:grid-cols-2 gap-4 mb-4">
            <button
              onClick={generateRSAKeys}
              disabled={processing}
              className="bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white px-4 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-2"
            >
              <Lock className="w-5 h-5" />
              {rsaKeyPair ? '✓ RSA Keys Generated' : 'Generate RSA Keys'}
            </button>
            
            <button
              onClick={generateAESKey}
              disabled={processing}
              className="bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-600 text-white px-4 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-2"
            >
              <Key className="w-5 h-5" />
              {aesKey ? '✓ AES Key Generated' : 'Generate AES Key'}
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div className={`rounded p-3 text-center ${rsaKeyPair ? 'bg-green-900/50' : 'bg-slate-700'}`}>
              <div className="text-xs md:text-sm text-purple-300 mb-1">RSA Public Key</div>
              {rsaKeyPair ? (
                <CheckCircle className="w-5 h-5 md:w-6 md:h-6 text-green-400 mx-auto" />
              ) : (
                <AlertCircle className="w-5 h-5 md:w-6 md:h-6 text-gray-500 mx-auto" />
              )}
            </div>
            
            <div className={`rounded p-3 text-center ${rsaKeyPair ? 'bg-green-900/50' : 'bg-slate-700'}`}>
              <div className="text-xs md:text-sm text-purple-300 mb-1">RSA Private Key</div>
              {rsaKeyPair ? (
                <CheckCircle className="w-5 h-5 md:w-6 md:h-6 text-green-400 mx-auto" />
              ) : (
                <AlertCircle className="w-5 h-5 md:w-6 md:h-6 text-gray-500 mx-auto" />
              )}
            </div>
            
            <div className={`rounded p-3 text-center col-span-2 md:col-span-1 ${aesKey ? 'bg-green-900/50' : 'bg-slate-700'}`}>
              <div className="text-xs md:text-sm text-purple-300 mb-1">AES-256 Key</div>
              {aesKey ? (
                <CheckCircle className="w-5 h-5 md:w-6 md:h-6 text-green-400 mx-auto" />
              ) : (
                <AlertCircle className="w-5 h-5 md:w-6 md:h-6 text-gray-500 mx-auto" />
              )}
            </div>
          </div>
        </div>

        {/* Main Content */}
        <div className="bg-slate-800 rounded-lg shadow-xl border border-purple-500/30 overflow-hidden">
          {/* Tabs */}
          <div className="flex border-b border-purple-500/30">
            <button
              onClick={() => setActiveTab('encrypt')}
              className={`flex-1 px-4 py-3 font-semibold transition text-sm md:text-base ${
                activeTab === 'encrypt'
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-700 text-gray-400 hover:text-white'
              }`}
            >
              <Upload className="w-4 h-4 inline mr-2" />
              Encrypt
            </button>
            <button
              onClick={() => setActiveTab('decrypt')}
              className={`flex-1 px-4 py-3 font-semibold transition text-sm md:text-base ${
                activeTab === 'decrypt'
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-700 text-gray-400 hover:text-white'
              }`}
            >
              <Download className="w-4 h-4 inline mr-2" />
              Decrypt
            </button>
            <button
              onClick={() => setActiveTab('info')}
              className={`flex-1 px-4 py-3 font-semibold transition text-sm md:text-base ${
                activeTab === 'info'
                  ? 'bg-purple-600 text-white'
                  : 'bg-slate-700 text-gray-400 hover:text-white'
              }`}
            >
              <Info className="w-4 h-4 inline mr-2" />
              Info
            </button>
          </div>

          {/* Content */}
          <div className="p-4 md:p-6">
            {activeTab === 'encrypt' && (
              <div>
                <h3 className="text-lg md:text-xl font-semibold text-white mb-4">Step 2: Select & Encrypt File</h3>
                
                <div className="mb-4">
                  <label className="block text-purple-200 mb-2 font-semibold text-sm md:text-base">Choose File</label>
                  <input
                    type="file"
                    onChange={handleFileChange}
                    className="w-full bg-slate-700 text-white rounded-lg px-4 py-3 border border-purple-500/30 text-sm"
                  />
                  {file && (
                    <div className="mt-2 text-sm text-green-400">
                      ✓ {file.name} ({(file.size / 1024).toFixed(2)} KB)
                    </div>
                  )}
                </div>

                <button
                  onClick={encryptFile}
                  disabled={!file || !rsaKeyPair || !aesKey || processing}
                  className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-2 mb-4"
                >
                  <Lock className="w-5 h-5" />
                  {processing ? 'Encrypting...' : 'Encrypt File'}
                </button>

                {encryptedPackage && (
                  <div className="bg-slate-700 rounded-lg p-4">
                    <h4 className="font-semibold text-white mb-3">✓ Encryption Complete</h4>
                    <div className="space-y-2 text-sm mb-4">
                      <div className="flex justify-between text-purple-200">
                        <span>Original File:</span>
                        <span className="text-white">{encryptedPackage.fileName}</span>
                      </div>
                      <div className="flex justify-between text-purple-200">
                        <span>Original Size:</span>
                        <span className="text-white">{(encryptedPackage.fileSize / 1024).toFixed(2)} KB</span>
                      </div>
                      <div className="flex justify-between text-purple-200">
                        <span>Encrypted Size:</span>
                        <span className="text-white">{(encryptedPackage.encryptedFile.length * 0.75 / 1024).toFixed(2)} KB</span>
                      </div>
                    </div>
                    <button
                      onClick={downloadEncrypted}
                      className="w-full bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg font-semibold transition flex items-center justify-center gap-2"
                    >
                      <Download className="w-4 h-4" />
                      Download Encrypted Package
                    </button>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'decrypt' && (
              <div>
                <h3 className="text-lg md:text-xl font-semibold text-white mb-4">Step 3: Decrypt File</h3>

                {encryptedPackage ? (
                  <div>
                    <div className="bg-slate-700 rounded-lg p-4 mb-4">
                      <div className="flex items-center gap-2 text-green-400 mb-2">
                        <CheckCircle className="w-5 h-5" />
                        <span className="font-semibold">Encrypted Package Ready</span>
                      </div>
                      <div className="text-sm text-purple-200 space-y-1">
                        <div>File: {encryptedPackage.fileName}</div>
                        <div>Encrypted: {new Date(encryptedPackage.timestamp).toLocaleString()}</div>
                      </div>
                    </div>

                    <button
                      onClick={decryptFile}
                      disabled={!rsaKeyPair || processing}
                      className="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg font-semibold transition flex items-center justify-center gap-2 mb-4"
                    >
                      <Lock className="w-5 h-5" />
                      {processing ? 'Decrypting...' : 'Decrypt File'}
                    </button>

                    {decryptedData && (
                      <div className="bg-slate-700 rounded-lg p-4">
                        <h4 className="font-semibold text-white mb-3">✓ Decryption Complete</h4>
                        <button
                          onClick={downloadDecrypted}
                          className="w-full bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg font-semibold transition flex items-center justify-center gap-2"
                        >
                          <Download className="w-4 h-4" />
                          Download Decrypted File
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="bg-slate-700 rounded-lg p-8 text-center">
                    <AlertCircle className="w-12 h-12 text-gray-500 mx-auto mb-4" />
                    <p className="text-gray-400">No encrypted file available.</p>
                    <p className="text-gray-500 text-sm mt-2">Encrypt a file first in the Encrypt tab.</p>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'info' && (
              <div className="space-y-4 text-purple-100">
                <div className="bg-slate-700 rounded-lg p-4">
                  <h3 className="text-lg font-semibold text-white mb-3">🔐 How It Works</h3>
                  <div className="space-y-3 text-sm">
                    <div>
                      <span className="font-semibold text-purple-300">Encryption Process:</span>
                      <ol className="list-decimal list-inside ml-2 mt-1 space-y-1">
                        <li>File is encrypted with AES-256-GCM (fast, symmetric)</li>
                        <li>AES key is encrypted with RSA-2048 public key</li>
                        <li>Both are packaged together for transmission</li>
                      </ol>
                    </div>
                    <div>
                      <span className="font-semibold text-purple-300">Decryption Process:</span>
                      <ol className="list-decimal list-inside ml-2 mt-1 space-y-1">
                        <li>RSA private key decrypts the AES key</li>
                        <li>Decrypted AES key decrypts the file</li>
                        <li>Original file is restored</li>
                      </ol>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-700 rounded-lg p-4">
                  <h3 className="text-lg font-semibold text-white mb-3">🛡️ Security Features</h3>
                  <ul className="list-disc list-inside space-y-1 text-sm">
                    <li>RSA-2048 with OAEP padding</li>
                    <li>AES-256-GCM authenticated encryption</li>
                    <li>Random IV for each encryption</li>
                    <li>Web Crypto API (secure & fast)</li>
                    <li>No key storage (memory only)</li>
                  </ul>
                </div>

                <div className="bg-slate-700 rounded-lg p-4">
                  <h3 className="text-lg font-semibold text-white mb-3">💡 Why Hybrid?</h3>
                  <p className="text-sm">
                    Combines the <span className="text-green-400 font-semibold">speed of symmetric encryption</span> (AES) 
                    with the <span className="text-blue-400 font-semibold">security of asymmetric encryption</span> (RSA). 
                    This is the same approach used by HTTPS, PGP, and Signal!
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Status Bar */}
        {status.message && (
          <div className={`mt-6 rounded-lg p-4 border ${
            status.type === 'error' ? 'bg-red-900/50 border-red-500' :
            status.type === 'success' ? 'bg-green-900/50 border-green-500' :
            'bg-slate-800 border-purple-500/30'
          }`}>
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 mt-0.5 flex-shrink-0" />
              <span className="text-sm font-mono break-words">{status.message}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;