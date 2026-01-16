/**
 * DHT (Distributed Hash Table) Client
 * Used for username registration and peer discovery
 * Based on Mainline DHT (BitTorrent DHT) protocol
 */

import { usernameToKey } from "../crypto/bip39";
import { PrekeyBundle, serializePrekeyBundle } from "../crypto/x3dh";

// DHT node interface (simplified for browser)
interface DHTNode {
  id: string;
  host: string;
  port: number;
}

export interface DHTEntry {
  username: string;
  publicKeyHash: string;
  prekeyBundle: string;
  timestamp: number;
  signature: string;
}

export class DHTClient {
  private bootstrapNodes: DHTNode[] = [
    { id: "1", host: "router.bittorrent.com", port: 6881 },
    { id: "2", host: "dht.transmissionbt.com", port: 6881 },
  ];

  private isInitialized = false;
  private localNode: DHTNode | null = null;

  /**
   * Initialize DHT client
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    try {
      // Generate local node ID
      const nodeId = this.generateNodeId();

      this.localNode = {
        id: nodeId,
        host: "localhost",
        port: 0, // Browser can't bind to port
      };

      this.isInitialized = true;
      console.log("[DHT] Initialized with node ID:", nodeId.slice(0, 8));
    } catch (error) {
      console.error("[DHT] Initialization failed:", error);
      throw error;
    }
  }

  /**
   * Register username on DHT with prekey bundle
   */
  async registerUsername(
    username: string,
    publicKeyHash: string,
    prekeyBundle: PrekeyBundle,
    signatureKey: Uint8Array
  ): Promise<boolean> {
    if (!this.isInitialized) {
      throw new Error("DHT client not initialized");
    }

    try {
      const key = usernameToKey(username);

      // Create DHT entry
      const entry: DHTEntry = {
        username,
        publicKeyHash,
        prekeyBundle: serializePrekeyBundle(prekeyBundle),
        timestamp: Date.now(),
        signature: "", // TODO: Sign entry
      };

      // In a real implementation, this would use the DHT protocol
      // For browser environment, we'll use a hybrid approach:
      // 1. WebSocket connection to DHT bridge servers
      // 2. HTTP API fallback for DHT operations

      await this.putDHTValue(key, JSON.stringify(entry));

      console.log("[DHT] Registered username:", username);
      return true;
    } catch (error) {
      console.error("[DHT] Username registration failed:", error);
      return false;
    }
  }

  /**
   * Lookup username on DHT
   */
  async lookupUsername(username: string): Promise<DHTEntry | null> {
    if (!this.isInitialized) {
      throw new Error("DHT client not initialized");
    }

    try {
      const key = usernameToKey(username);
      const value = await this.getDHTValue(key);

      if (!value) {
        console.log("[DHT] Username not found:", username);
        return null;
      }

      const entry: DHTEntry = JSON.parse(value);

      // Verify signature
      // TODO: Implement signature verification

      console.log("[DHT] Found username:", username);
      return entry;
    } catch (error) {
      console.error("[DHT] Username lookup failed:", error);
      return null;
    }
  }

  /**
   * Check if username is available
   */
  async isUsernameAvailable(username: string): Promise<boolean> {
    const entry = await this.lookupUsername(username);
    return entry === null;
  }

  /**
   * Refresh username registration (must be done periodically)
   */
  async refreshRegistration(username: string): Promise<void> {
    // Re-announce to DHT
    // In production, this should be called every 30 minutes
    console.log("[DHT] Refreshing registration for:", username);
  }

  /**
   * Private: Put value in DHT
   * In browser, this uses a bridge server or WebRTC DHT implementation
   */
  private async putDHTValue(key: Uint8Array, value: string): Promise<void> {
    // For development, use a centralized DHT bridge
    // In production, use WebRTC-based DHT or browser-compatible DHT library

    const keyHex = this.uint8ArrayToHex(key);

    // Store in localStorage as fallback for development
    // IMPORTANT: In production, this MUST use actual DHT
    const storageKey = `dht:${keyHex}`;
    localStorage.setItem(storageKey, value);

    // TODO: Implement actual DHT put operation
    // Options:
    // 1. WebSocket to DHT bridge server
    // 2. WebRTC-based DHT (webtorrent DHT)
    // 3. HTTP API to DHT gateway
  }

  /**
   * Private: Get value from DHT
   */
  private async getDHTValue(key: Uint8Array): Promise<string | null> {
    const keyHex = this.uint8ArrayToHex(key);

    // Development fallback
    const storageKey = `dht:${keyHex}`;
    const value = localStorage.getItem(storageKey);

    // TODO: Implement actual DHT get operation
    return value;
  }

  /**
   * Generate random node ID
   */
  private generateNodeId(): string {
    const bytes = new Uint8Array(20);
    crypto.getRandomValues(bytes);
    return this.uint8ArrayToHex(bytes);
  }

  /**
   * Convert Uint8Array to hex string
   */
  private uint8ArrayToHex(arr: Uint8Array): string {
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  /**
   * Convert hex string to Uint8Array
   */
  private hexToUint8Array(hex: string): Uint8Array {
    const bytes = new Uint8Array(hex.length / 2);
    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] = parseInt(hex.substr(i, 2), 16);
    }
    return bytes;
  }
}

// Singleton instance
export const dhtClient = new DHTClient();
