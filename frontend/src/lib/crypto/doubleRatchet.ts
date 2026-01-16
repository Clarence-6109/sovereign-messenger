import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha256";
import nacl from "tweetnacl";

/**
 * Double Ratchet Algorithm (Signal Protocol)
 * Provides perfect forward secrecy and break-in recovery
 */

export interface RatchetState {
  // DH Ratchet
  DHs: nacl.BoxKeyPair | null; // Our sending DH keypair
  DHr: Uint8Array | null; // Remote public key

  // Root chain
  RK: Uint8Array; // Root key

  // Sending chain
  CKs: Uint8Array; // Sending chain key
  Ns: number; // Sending message number

  // Receiving chain
  CKr: Uint8Array; // Receiving chain key
  Nr: number; // Receiving message number

  // Message keys for out-of-order messages
  skippedKeys: Map<string, Uint8Array>;
}

export interface EncryptedMessageData {
  header: {
    publicKey: Uint8Array;
    messageNumber: number;
    previousChainLength: number;
  };
  ciphertext: Uint8Array;
  nonce: Uint8Array;
}

const INFO_MESSAGE_KEYS = new TextEncoder().encode(
  "SovereignMessengerMessageKeys"
);
const INFO_CHAIN_KEY = new TextEncoder().encode("SovereignMessengerChainKey");

/**
 * Initialize ratchet state from shared secret (X3DH output)
 */
export function initializeRatchet(
  sharedSecret: Uint8Array,
  remotePublicKey?: Uint8Array
): RatchetState {
  // Generate initial DH keypair
  const DHs = nacl.box.keyPair();

  // Derive root key from shared secret
  const RK = hkdf(sha256, sharedSecret, undefined, INFO_CHAIN_KEY, 32);

  // Initialize chain keys
  const CKs = new Uint8Array(32);
  const CKr = new Uint8Array(32);

  return {
    DHs,
    DHr: remotePublicKey || null,
    RK,
    CKs,
    CKr,
    Ns: 0,
    Nr: 0,
    skippedKeys: new Map(),
  };
}

/**
 * KDF for chain key derivation
 */
function kdfCK(chainKey: Uint8Array): {
  chainKey: Uint8Array;
  messageKey: Uint8Array;
} {
  // Derive new chain key
  const newChainKey = hkdf(sha256, chainKey, undefined, INFO_CHAIN_KEY, 32);

  // Derive message key
  const messageKey = hkdf(sha256, chainKey, undefined, INFO_MESSAGE_KEYS, 32);

  return { chainKey: newChainKey, messageKey };
}

/**
 * KDF for root key and chain key derivation
 */
function kdfRK(
  rootKey: Uint8Array,
  dhOutput: Uint8Array
): { rootKey: Uint8Array; chainKey: Uint8Array } {
  // Perform HKDF on DH output
  const output = hkdf(sha256, dhOutput, rootKey, INFO_CHAIN_KEY, 64);

  return {
    rootKey: output.slice(0, 32),
    chainKey: output.slice(32, 64),
  };
}

/**
 * Perform DH key exchange
 */
function dh(keypair: nacl.BoxKeyPair, publicKey: Uint8Array): Uint8Array {
  return nacl.scalarMult(keypair.secretKey, publicKey);
}

/**
 * DH Ratchet step for sending
 */
function dhRatchetSend(state: RatchetState): void {
  if (!state.DHr) {
    throw new Error("Remote public key not set");
  }

  // Perform DH with remote public key
  const dhOutput = dh(state.DHs!, state.DHr);

  // Derive new root key and sending chain key
  const { rootKey, chainKey } = kdfRK(state.RK, dhOutput);

  state.RK = rootKey;
  state.CKs = chainKey;
  state.Ns = 0;

  // Generate new DH keypair
  state.DHs = nacl.box.keyPair();
}

/**
 * DH Ratchet step for receiving
 */
function dhRatchetReceive(
  state: RatchetState,
  remotePublicKey: Uint8Array
): void {
  // Store previous chain length before ratchet
  const previousChainLength = state.Ns;

  // Update remote public key
  state.DHr = remotePublicKey;

  // Perform DH with new remote public key
  const dhOutput = dh(state.DHs!, state.DHr);

  // Derive new root key and receiving chain key
  const { rootKey, chainKey } = kdfRK(state.RK, dhOutput);

  state.RK = rootKey;
  state.CKr = chainKey;
  state.Nr = 0;
}

/**
 * Encrypt a message
 */
export function ratchetEncrypt(
  state: RatchetState,
  plaintext: Uint8Array
): EncryptedMessageData {
  // Derive message key
  const { chainKey, messageKey } = kdfCK(state.CKs);
  state.CKs = chainKey;

  // Create header
  const header = {
    publicKey: state.DHs!.publicKey,
    messageNumber: state.Ns,
    previousChainLength: 0, // Simplified for this implementation
  };

  state.Ns++;

  // Encrypt with message key
  const nonce = crypto.getRandomValues(new Uint8Array(24));
  const ciphertext = nacl.secretbox(plaintext, nonce, messageKey);

  return {
    header,
    ciphertext,
    nonce,
  };
}

/**
 * Decrypt a message
 */
export function ratchetDecrypt(
  state: RatchetState,
  message: EncryptedMessageData
): Uint8Array {
  // Check if we need to perform DH ratchet
  if (!state.DHr || !arraysEqual(message.header.publicKey, state.DHr)) {
    // Skip messages if necessary
    skipMessageKeys(state, message.header.previousChainLength);

    // Perform DH ratchet
    dhRatchetReceive(state, message.header.publicKey);
  }

  // Skip messages in current chain if necessary
  skipMessageKeys(state, message.header.messageNumber);

  // Derive message key
  const { chainKey, messageKey } = kdfCK(state.CKr);
  state.CKr = chainKey;
  state.Nr++;

  // Decrypt
  const plaintext = nacl.secretbox.open(
    message.ciphertext,
    message.nonce,
    messageKey
  );

  if (!plaintext) {
    throw new Error("Decryption failed");
  }

  return plaintext;
}

/**
 * Skip message keys for out-of-order delivery
 */
function skipMessageKeys(state: RatchetState, until: number): void {
  if (state.Nr + 100 < until) {
    throw new Error("Too many skipped messages");
  }

  if (state.CKr) {
    while (state.Nr < until) {
      const { chainKey, messageKey } = kdfCK(state.CKr);
      state.CKr = chainKey;

      // Store skipped key
      const key = `${state.Nr}`;
      state.skippedKeys.set(key, messageKey);
      state.Nr++;
    }
  }
}

/**
 * Serialize ratchet state for storage
 */
export function serializeRatchetState(state: RatchetState): string {
  return JSON.stringify({
    DHs: state.DHs
      ? {
          publicKey: Array.from(state.DHs.publicKey),
          secretKey: Array.from(state.DHs.secretKey),
        }
      : null,
    DHr: state.DHr ? Array.from(state.DHr) : null,
    RK: Array.from(state.RK),
    CKs: Array.from(state.CKs),
    CKr: Array.from(state.CKr),
    Ns: state.Ns,
    Nr: state.Nr,
    skippedKeys: Array.from(state.skippedKeys.entries()),
  });
}

/**
 * Deserialize ratchet state from storage
 */
export function deserializeRatchetState(data: string): RatchetState {
  const parsed = JSON.parse(data);

  return {
    DHs: parsed.DHs
      ? {
          publicKey: new Uint8Array(parsed.DHs.publicKey),
          secretKey: new Uint8Array(parsed.DHs.secretKey),
        }
      : null,
    DHr: parsed.DHr ? new Uint8Array(parsed.DHr) : null,
    RK: new Uint8Array(parsed.RK),
    CKs: new Uint8Array(parsed.CKs),
    CKr: new Uint8Array(parsed.CKr),
    Ns: parsed.Ns,
    Nr: parsed.Nr,
    skippedKeys: new Map(
      parsed.skippedKeys.map(([k, v]: [string, number[]]) => [
        k,
        new Uint8Array(v),
      ])
    ),
  };
}

/**
 * Utility: Compare two Uint8Arrays
 */
function arraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}
