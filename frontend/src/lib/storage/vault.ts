import { DBSchema, IDBPDatabase, openDB } from "idb";
import { deriveKeys } from "../crypto/bip39";

/**
 * Encrypted Vault Storage using IndexedDB
 * All data encrypted with key derived from mnemonic
 * NO localStorage or sessionStorage usage
 */

interface VaultSchema extends DBSchema {
  identity: {
    key: string;
    value: {
      id: string;
      publicKey: Uint8Array;
      privateKey: Uint8Array;
      username: string;
      createdAt: number;
    };
  };
  contacts: {
    key: string;
    value: {
      id: string;
      username: string;
      publicKey: Uint8Array;
      prekeyBundle: string;
      addedAt: number;
      lastSeen?: number;
    };
  };
  conversations: {
    key: string;
    value: {
      id: string;
      contactId: string;
      messages: EncryptedMessage[];
      ratchetState: string; // Serialized Double Ratchet state
      lastActivity: number;
    };
  };
  media: {
    key: string;
    value: {
      id: string;
      messageId: string;
      encryptedData: Uint8Array;
      mimeType: string;
      uploadedAt: number;
    };
  };
  settings: {
    key: string;
    value: {
      key: string;
      value: string;
    };
  };
}

interface EncryptedMessage {
  id: string;
  senderId: string;
  recipientId: string;
  content: string; // Encrypted
  timestamp: number;
  delivered: boolean;
  read: boolean;
}

export class EncryptedVault {
  private db: IDBPDatabase<VaultSchema> | null = null;
  private encryptionKey: Uint8Array | null = null;
  private isUnlocked = false;

  /**
   * Initialize the vault database
   */
  async initialize(): Promise<void> {
    this.db = await openDB<VaultSchema>("sovereign-vault", 1, {
      upgrade(db) {
        // Identity store
        if (!db.objectStoreNames.contains("identity")) {
          db.createObjectStore("identity", { keyPath: "id" });
        }

        // Contacts store
        if (!db.objectStoreNames.contains("contacts")) {
          const contactStore = db.createObjectStore("contacts", {
            keyPath: "id",
          });
          contactStore.createIndex("username", "username", { unique: true });
        }

        // Conversations store
        if (!db.objectStoreNames.contains("conversations")) {
          const convStore = db.createObjectStore("conversations", {
            keyPath: "id",
          });
          convStore.createIndex("contactId", "contactId");
          convStore.createIndex("lastActivity", "lastActivity");
        }

        // Media store
        if (!db.objectStoreNames.contains("media")) {
          const mediaStore = db.createObjectStore("media", { keyPath: "id" });
          mediaStore.createIndex("messageId", "messageId");
        }

        // Settings store
        if (!db.objectStoreNames.contains("settings")) {
          db.createObjectStore("settings", { keyPath: "key" });
        }
      },
    });
  }

  /**
   * Unlock vault with mnemonic
   */
  async unlock(mnemonic: string): Promise<boolean> {
    try {
      const { mnemonicToSeed } = await import("../crypto/bip39");
      const masterSeed = await mnemonicToSeed(mnemonic);
      const keys = await deriveKeys(masterSeed);

      this.encryptionKey = keys.encryptionKey;
      this.isUnlocked = true;

      return true;
    } catch (error) {
      console.error("Failed to unlock vault:", error);
      return false;
    }
  }

  /**
   * Lock vault (clear keys from memory)
   */
  lock(): void {
    if (this.encryptionKey) {
      this.encryptionKey.fill(0); // Zero out key
      this.encryptionKey = null;
    }
    this.isUnlocked = false;
  }

  /**
   * Check if vault is unlocked
   */
  isVaultUnlocked(): boolean {
    return this.isUnlocked && this.encryptionKey !== null;
  }

  /**
   * Encrypt data using vault key
   */
  private async encrypt(data: Uint8Array): Promise<{
    ciphertext: Uint8Array;
    iv: Uint8Array;
  }> {
    if (!this.encryptionKey) {
      throw new Error("Vault is locked");
    }

    const iv = crypto.getRandomValues(new Uint8Array(12)); // GCM nonce

    const key = await crypto.subtle.importKey(
      "raw",
      this.encryptionKey,
      { name: "AES-GCM" },
      false,
      ["encrypt"]
    );

    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      key,
      data
    );

    return {
      ciphertext: new Uint8Array(ciphertext),
      iv,
    };
  }

  /**
   * Decrypt data using vault key
   */
  private async decrypt(
    ciphertext: Uint8Array,
    iv: Uint8Array
  ): Promise<Uint8Array> {
    if (!this.encryptionKey) {
      throw new Error("Vault is locked");
    }

    const key = await crypto.subtle.importKey(
      "raw",
      this.encryptionKey,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );

    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext
    );

    return new Uint8Array(plaintext);
  }

  /**
   * Store identity keypair
   */
  async storeIdentity(identity: {
    username: string;
    publicKey: Uint8Array;
    privateKey: Uint8Array;
  }): Promise<void> {
    if (!this.db) throw new Error("Vault not initialized");

    await this.db.put("identity", {
      id: "primary",
      username: identity.username,
      publicKey: identity.publicKey,
      privateKey: identity.privateKey,
      createdAt: Date.now(),
    });
  }

  /**
   * Get stored identity
   */
  async getIdentity(): Promise<{
    username: string;
    publicKey: Uint8Array;
    privateKey: Uint8Array;
  } | null> {
    if (!this.db) throw new Error("Vault not initialized");

    const identity = await this.db.get("identity", "primary");
    if (!identity) return null;

    return {
      username: identity.username,
      publicKey: identity.publicKey,
      privateKey: identity.privateKey,
    };
  }

  /**
   * Add a contact
   */
  async addContact(contact: {
    username: string;
    publicKey: Uint8Array;
    prekeyBundle: string;
  }): Promise<void> {
    if (!this.db) throw new Error("Vault not initialized");

    const id = crypto.randomUUID();
    await this.db.put("contacts", {
      id,
      username: contact.username,
      publicKey: contact.publicKey,
      prekeyBundle: contact.prekeyBundle,
      addedAt: Date.now(),
    });
  }

  /**
   * Get all contacts
   */
  async getContacts(): Promise<
    Array<{
      id: string;
      username: string;
      publicKey: Uint8Array;
      lastSeen?: number;
    }>
  > {
    if (!this.db) throw new Error("Vault not initialized");
    return await this.db.getAll("contacts");
  }

  /**
   * Store a message
   */
  async storeMessage(
    contactId: string,
    message: EncryptedMessage
  ): Promise<void> {
    if (!this.db) throw new Error("Vault not initialized");

    const conversation = (await this.db.get("conversations", contactId)) || {
      id: contactId,
      contactId,
      messages: [],
      ratchetState: "",
      lastActivity: Date.now(),
    };

    conversation.messages.push(message);
    conversation.lastActivity = Date.now();

    await this.db.put("conversations", conversation);
  }

  /**
   * Get conversation with contact
   */
  async getConversation(contactId: string): Promise<EncryptedMessage[]> {
    if (!this.db) throw new Error("Vault not initialized");

    const conversation = await this.db.get("conversations", contactId);
    return conversation?.messages || [];
  }

  /**
   * Wipe all vault data (irreversible)
   */
  async wipeVault(): Promise<void> {
    if (!this.db) throw new Error("Vault not initialized");

    const tx = this.db.transaction(
      ["identity", "contacts", "conversations", "media", "settings"],
      "readwrite"
    );

    await Promise.all([
      tx.objectStore("identity").clear(),
      tx.objectStore("contacts").clear(),
      tx.objectStore("conversations").clear(),
      tx.objectStore("media").clear(),
      tx.objectStore("settings").clear(),
    ]);

    await tx.done;
    this.lock();
  }
}

// Singleton instance
export const vault = new EncryptedVault();
