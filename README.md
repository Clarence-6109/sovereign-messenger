# Sovereign Messenger

A decentralized, peer-to-peer messaging application with zero server-side data custody. Your identity, your keys, your messages—all stored exclusively on your device.

## 🔒 Core Principles

- **No Central Servers**: Messages travel directly between peers via ephemeral relays
- **Zero Data Custody**: No entity can access your messages, contacts, or identity
- **Self-Sovereign Identity**: 24-word BIP-39 mnemonic is your master key
- **End-to-End Encryption**: Double Ratchet (Signal Protocol) with perfect forward secrecy
- **No Phone/Email Required**: Identity via cryptographic usernames and QR codes

## 🏗️ Architecture

```
┌─────────────┐         ┌──────────┐         ┌─────────────┐
│   Alice     │◄───────►│  Relay   │◄───────►│     Bob     │
│  (Browser)  │         │  (Temp)  │         │  (Browser)  │
└─────────────┘         └──────────┘         └─────────────┘
      ↓                                              ↓
 Local Vault                                   Local Vault
 (IndexedDB)                                   (IndexedDB)
```

## 📦 Technology Stack

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS
- **Backend**: Nest.js (relay coordination only)
- **Crypto**: TweetNaCl, Noble Curves, BIP-39
- **Storage**: IndexedDB (encrypted with SQLCipher)
- **P2P**: WebRTC, DHT (Mainline BitTorrent)
- **Database**: Supabase (relay registry only—no user data)

## 🚀 Quick Start

### Prerequisites

- Node.js 18+
- Python 3.9+ (for crypto worker)
- Docker (optional)

### Installation

1. **Clone the repository**

   ```bash
   git clone https://github.com/yourusername/sovereign-messenger.git
   cd sovereign-messenger
   ```

2. **Install dependencies**

   ```bash
   # Frontend
   cd frontend
   npm install

   # Backend
   cd ../backend
   npm install

   # Crypto Worker
   cd ../crypto-worker
   pip install -r requirements.txt
   ```

3. **Configure environment**

   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

4. **Setup Supabase**

   ```bash
   # Run migration
   cd supabase
   supabase db push
   ```

5. **Start development servers**

   ```bash
   # Terminal 1: Frontend
   cd frontend
   npm run dev

   # Terminal 2: Backend relay
   cd backend
   npm run start:dev
   ```

6. **Access the application**
   ```
   Open http://localhost:3000
   ```

## 🔐 Security Features

### Identity Management

- **BIP-39 Mnemonic**: 24-word recovery phrase (256-bit entropy)
- **Hierarchical Deterministic Keys**: BIP-32/44 derivation
- **Key Types**: Identity (Ed25519), Encryption (X25519), Signing

### Message Encryption

- **X3DH Key Agreement**: Initial handshake
- **Double Ratchet**: Per-message keys with forward secrecy
- **Authenticated Encryption**: ChaCha20-Poly1305

### Network Security

- **Onion Routing**: 3-hop minimum
- **No Metadata Leakage**: Fixed packet sizes, timing obfuscation
- **Relay Anonymity**: Relays never see plaintext

## 📁 Project Structure

```
sovereign-messenger/
├── frontend/              # Next.js web application
│   ├── src/
│   │   ├── app/          # Next.js app router pages
│   │   ├── components/   # React components
│   │   ├── lib/          # Core libraries
│   │   │   ├── crypto/   # Cryptographic operations
│   │   │   ├── storage/  # IndexedDB vault
│   │   │   └── p2p/      # P2P networking
│   │   └── types/        # TypeScript definitions
│
├── backend/              # Nest.js relay service
│   └── src/
│       ├── relay/        # WebSocket relay
│       └── dht/          # DHT bootstrap
│
├── crypto-worker/        # Python crypto (compiled to WASM)
│   └── src/
│       ├── bip39_core.py
│       ├── double_ratchet.py
│       └── x3dh.py
│
└── supabase/            # Relay node registry
    └── migrations/
```

## 🧪 Development Workflow

### Running Tests

```bash
# Frontend tests
cd frontend
npm test

# Backend tests
cd backend
npm test
```

### Building for Production

```bash
# Build frontend
cd frontend
npm run build

# Build backend
cd backend
npm run build

# Docker build
docker-compose -f docker/docker-compose.yml up --build
```

## 🔧 Configuration

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_RELAY_WS_URL=ws://localhost:3001
NEXT_PUBLIC_DHT_BRIDGE_URL=http://localhost:3002
```

### Backend (`backend/.env`)

```env
PORT=3001
ALLOWED_ORIGINS=http://localhost:3000
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_KEY=your_service_key
```

## 📱 Usage Guide

### First Time Setup

1. **Generate Mnemonic**: Create your 24-word recovery phrase
2. **Secure Backup**: Write it down on paper, store safely
3. **Verify**: Confirm 4 random words from your phrase
4. **Choose Username**: Register on DHT (global uniqueness)
5. **Start Messaging**: Add contacts via username or QR code

### Adding Contacts

- **By Username**: Search DHT for registered usernames
- **By QR Code**: Scan contact's QR code containing public key
- **By Key Exchange**: Manual public key import

### Sending Messages

1. Select contact from sidebar
2. Type message
3. Message encrypted with Double Ratchet
4. Sent via onion-routed relays
5. Delivered directly to recipient's device

## 🛡️ Privacy & Security

### What We DON'T Collect

- ❌ No phone numbers or emails
- ❌ No message content
- ❌ No contact lists
- ❌ No metadata
- ❌ No IP addresses (obfuscated via relays)

### What IS Stored (Locally Only)

- ✅ Your encrypted vault (device only)
- ✅ Conversation history (device only)
- ✅ Contact list (device only)
- ✅ Your private keys (encrypted with mnemonic)

## 🌐 Deployment

### Deploy Frontend (Vercel/Netlify)

```bash
cd frontend
vercel deploy
```

### Deploy Relay Nodes (VPS)

```bash
# On your server
git clone https://github.com/yourusername/sovereign-messenger.git
cd sovereign-messenger/backend
npm install
npm run build
pm2 start dist/main.js --name relay-1
```

### Deploy to Docker

```bash
docker-compose -f docker/docker-compose.yml up -d
```

## 🤝 Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Development Priorities

1. ✅ Core crypto implementation
2. ✅ Vault storage system
3. ⏳ WebRTC P2P connections
4. ⏳ DHT integration
5. ⏳ Mobile apps (React Native)
6. ⏳ Group messaging
7. ⏳ File transfers

## 📄 License

MIT License - see [LICENSE](LICENSE) for details

## ⚠️ Disclaimer

This software is in BETA. Use at your own risk. Always maintain backups of your recovery phrase.

## 🆘 Support

- **Documentation**: [docs.sovereignmessenger.io](https://docs.sovereignmessenger.io)
- **Discord**: [discord.gg/sovereign](https://discord.gg/sovereign)
- **Issues**: [GitHub Issues](https://github.com/yourusername/sovereign-messenger/issues)

## 🙏 Acknowledgments

- Signal Protocol (Double Ratchet)
- Bitcoin Improvement Proposals (BIP-39, BIP-32)
- WebTorrent (DHT implementation)
- NaCl/libsodium (Cryptography)

---

**Built with 🔒 for privacy, 🗝️ for sovereignty, and ❤️ for freedom.**
