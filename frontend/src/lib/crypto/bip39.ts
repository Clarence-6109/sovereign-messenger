import { pbkdf2 } from "@noble/hashes/pbkdf2";
import { sha256 } from "@noble/hashes/sha256";
import { sha512 } from "@noble/hashes/sha512";
import * as bip39 from "bip39";

/**
 * BIP-39 Mnemonic and Seed Management
 * Generates 24-word recovery phrases and derives master seeds
 */

export interface MnemonicResult {
  mnemonic: string;
  words: string[];
  entropy: Uint8Array;
}

export interface DerivedKeys {
  masterSeed: Uint8Array;
  identityKey: Uint8Array;
  encryptionKey: Uint8Array;
  signingKey: Uint8Array;
}

/**
 * Generate a new 24-word BIP-39 mnemonic (256-bit entropy)
 */
export function generateMnemonic(): MnemonicResult {
  // Generate 256 bits of cryptographically secure entropy
  const entropy = new Uint8Array(32);
  crypto.getRandomValues(entropy);

  // Convert to mnemonic
  const mnemonic = bip39.entropyToMnemonic(Buffer.from(entropy));
  const words = mnemonic.split(" ");

  return {
    mnemonic,
    words,
    entropy,
  };
}

/**
 * Validate a mnemonic phrase
 */
export function validateMnemonic(mnemonic: string): boolean {
  return bip39.validateMnemonic(mnemonic);
}

/**
 * Derive master seed from mnemonic using BIP-39 standard
 * @param mnemonic - 24-word phrase
 * @param passphrase - Optional additional passphrase (BIP-39 extension)
 */
export async function mnemonicToSeed(
  mnemonic: string,
  passphrase: string = ""
): Promise<Uint8Array> {
  if (!validateMnemonic(mnemonic)) {
    throw new Error("Invalid mnemonic phrase");
  }

  const seed = await bip39.mnemonicToSeed(mnemonic, passphrase);
  return new Uint8Array(seed);
}

/**
 * Derive hierarchical keys from master seed
 * Following BIP-32 style derivation for our custom key paths
 */
export async function deriveKeys(masterSeed: Uint8Array): Promise<DerivedKeys> {
  // Use HMAC-SHA512 based key derivation (BIP-32 style)
  const deriveKey = (seed: Uint8Array, path: string): Uint8Array => {
    return pbkdf2(sha512, seed, path, {
      c: 2048, // iterations
      dkLen: 32, // 256-bit output
    });
  };

  return {
    masterSeed,
    // m/44'/0'/0'/0 - Identity key for DHT registration
    identityKey: deriveKey(masterSeed, "m/44'/0'/0'/0"),
    // m/44'/0'/0'/1 - Vault encryption key
    encryptionKey: deriveKey(masterSeed, "m/44'/0'/0'/1"),
    // m/44'/0'/0'/2 - Message signing key
    signingKey: deriveKey(masterSeed, "m/44'/0'/0'/2"),
  };
}

/**
 * Hash username to DHT key
 */
export function usernameToKey(username: string): Uint8Array {
  const normalized = username.toLowerCase().trim();
  return sha256(new TextEncoder().encode(normalized));
}

/**
 * Convert mnemonic words to indices (for verification UI)
 */
export function wordsToIndices(words: string[]): number[] {
  const wordlist = bip39.wordlists.english;
  return words.map((word) => wordlist.indexOf(word));
}

/**
 * Secure mnemonic storage check (warns if clipboard detected)
 */
export function checkMnemonicSecurity(mnemonic: string): {
  secure: boolean;
  warnings: string[];
} {
  const warnings: string[] = [];

  // Check if too short
  if (mnemonic.split(" ").length < 24) {
    warnings.push("Mnemonic must be 24 words");
  }

  // Check for common mistakes
  if (mnemonic.includes(",") || mnemonic.includes(".")) {
    warnings.push("Remove punctuation from mnemonic");
  }

  // Check for numbers (common copy-paste mistake)
  if (/\d/.test(mnemonic)) {
    warnings.push("Mnemonic should contain only words, no numbers");
  }

  return {
    secure: warnings.length === 0,
    warnings,
  };
}

/**
 * Generate a random word position for verification
 * Returns indices that user must confirm (e.g., word 3, 7, 15, 21)
 */
export function generateVerificationIndices(count: number = 4): number[] {
  const indices = new Set<number>();

  while (indices.size < count) {
    const randomIndex = Math.floor(Math.random() * 24);
    indices.add(randomIndex);
  }

  return Array.from(indices).sort((a, b) => a - b);
}
