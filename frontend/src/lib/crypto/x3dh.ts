import nacl from "tweetnacl";
import { hkdf } from "@noble/hashes/hkdf";
import { sha256 } from "@noble/hashes/sha256";

/**
 * X3DH (Extended Triple Diffie-Hellman) Key Agreement Protocol
 * Used for initial key exchange to bootstrap Double Ratchet
 */

export interface PrekeyBundle {
  identityKey: Uint8Array;
  signedPrekey: {
    publicKey: Uint8Array;
    signature: Uint8Array;
  };
  oneTimePrekeys: Uint8Array[];
  timestamp: number;
}

export interface X3DHResult {
  sharedSecret: Uint8Array;
  associatedData: Uint8Array;
  ephemeralPublicKey: Uint8Array;
  usedOneTimePrekey?: Uint8Array;
}

const INFO_X3DH = new TextEncoder().encode("SovereignMessengerX3DH");

/**
 * Generate a prekey bundle for publishing to DHT
 */
export function generatePrekeyBundle(
  identityKeypair: nacl.SignKeyPair,
  signedPrekeyKeypair: nacl.BoxKeyPair
): PrekeyBundle {
  // Sign the prekey
  const signature = nacl.sign.detached(
    signedPrekeyKeypair.publicKey,
    identityKeypair.secretKey
  );

  // Generate one-time prekeys
  const oneTimePrekeys: Uint8Array[] = [];
  for (let i = 0; i < 10; i++) {
    const prekey = nacl.box.keyPair();
    oneTimePrekeys.push(prekey.publicKey);
  }

  return {
    identityKey: identityKeypair.publicKey,
    signedPrekey: {
      publicKey: signedPrekeyKeypair.publicKey,
      signature,
    },
    oneTimePrekeys,
    timestamp: Date.now(),
  };
}

/**
 * Verify a prekey bundle signature
 */
export function verifyPrekeyBundle(bundle: PrekeyBundle): boolean {
  return nacl.sign.detached.verify(
    bundle.signedPrekey.publicKey,
    bundle.signedPrekey.signature,
    bundle.identityKey
  );
}

/**
 * Perform X3DH as initiator (Alice)
 * @param bobBundle - Bob's prekey bundle from DHT
 * @param aliceIdentityKeypair - Alice's long-term identity keypair
 */
export function x3dhInitiator(
  bobBundle: PrekeyBundle,
  aliceIdentityKeypair: nacl.SignKeyPair
): X3DHResult {
  // Verify Bob's bundle
  if (!verifyPrekeyBundle(bobBundle)) {
    throw new Error("Invalid prekey bundle signature");
  }

  // Convert Ed25519 signing keys to X25519 encryption keys
  const aliceIdentityEncryption =
    convertSigningKeyToEncryption(aliceIdentityKeypair);

  // Generate ephemeral keypair
  const ephemeralKeypair = nacl.box.keyPair();

  // Perform DH operations
  const dh1 = nacl.scalarMult(
    aliceIdentityEncryption.secretKey,
    bobBundle.signedPrekey.publicKey
  );

  const dh2 = nacl.scalarMult(
    ephemeralKeypair.secretKey,
    convertEd25519ToX25519Public(bobBundle.identityKey)
  );

  const dh3 = nacl.scalarMult(
    ephemeralKeypair.secretKey,
    bobBundle.signedPrekey.publicKey
  );

  // Optional: Use one-time prekey if available
  let dh4: Uint8Array | null = null;
  let usedOneTimePrekey: Uint8Array | undefined;

  if (bobBundle.oneTimePrekeys.length > 0) {
    usedOneTimePrekey = bobBundle.oneTimePrekeys[0];
    dh4 = nacl.scalarMult(ephemeralKeypair.secretKey, usedOneTimePrekey);
  }

  // Concatenate DH outputs
  const dhConcat = dh4
    ? concatArrays([dh1, dh2, dh3, dh4])
    : concatArrays([dh1, dh2, dh3]);

  // Derive shared secret using HKDF
  const sharedSecret = hkdf(sha256, dhConcat, undefined, INFO_X3DH, 32);

  // Create associated data (AD) for authentication
  const associatedData = concatArrays([
    aliceIdentityEncryption.publicKey,
    bobBundle.identityKey,
  ]);

  return {
    sharedSecret,
    associatedData,
    ephemeralPublicKey: ephemeralKeypair.publicKey,
    usedOneTimePrekey,
  };
}

/**
 * Perform X3DH as responder (Bob)
 * @param aliceIdentityKey - Alice's identity public key
 * @param aliceEphemeralKey - Alice's ephemeral public key
 * @param bobIdentityKeypair - Bob's long-term identity keypair
 * @param bobSignedPrekeyKeypair - Bob's signed prekey keypair
 * @param bobOneTimePrekeyKeypair - Bob's one-time prekey keypair (if used)
 */
export function x3dhResponder(
  aliceIdentityKey: Uint8Array,
  aliceEphemeralKey: Uint8Array,
  bobIdentityKeypair: nacl.SignKeyPair,
  bobSignedPrekeyKeypair: nacl.BoxKeyPair,
  bobOneTimePrekeyKeypair?: nacl.BoxKeyPair
): X3DHResult {
  // Convert Bob's Ed25519 signing key to X25519 encryption key
  const bobIdentityEncryption =
    convertSigningKeyToEncryption(bobIdentityKeypair);

  // Convert Alice's Ed25519 public key to X25519
  const aliceIdentityX25519 = convertEd25519ToX25519Public(aliceIdentityKey);

  // Perform DH operations (reverse of initiator)
  const dh1 = nacl.scalarMult(
    bobSignedPrekeyKeypair.secretKey,
    aliceIdentityX25519
  );

  const dh2 = nacl.scalarMult(
    bobIdentityEncryption.secretKey,
    aliceEphemeralKey
  );

  const dh3 = nacl.scalarMult(
    bobSignedPrekeyKeypair.secretKey,
    aliceEphemeralKey
  );

  // Optional: Use one-time prekey
  let dh4: Uint8Array | null = null;
  if (bobOneTimePrekeyKeypair) {
    dh4 = nacl.scalarMult(bobOneTimePrekeyKeypair.secretKey, aliceEphemeralKey);
  }

  // Concatenate DH outputs
  const dhConcat = dh4
    ? concatArrays([dh1, dh2, dh3, dh4])
    : concatArrays([dh1, dh2, dh3]);

  // Derive shared secret
  const sharedSecret = hkdf(sha256, dhConcat, undefined, INFO_X3DH, 32);

  // Create associated data
  const associatedData = concatArrays([
    aliceIdentityX25519,
    bobIdentityKeypair.publicKey,
  ]);

  return {
    sharedSecret,
    associatedData,
    ephemeralPublicKey: aliceEphemeralKey,
  };
}

/**
 * Convert Ed25519 signing keypair to X25519 encryption keypair
 * (Required for X3DH as we use Ed25519 for identity)
 */
function convertSigningKeyToEncryption(
  signingKeypair: nacl.SignKeyPair
): nacl.BoxKeyPair {
  // Use nacl's conversion utilities
  const publicKey = nacl.sign.keyPair.fromSecretKey(
    signingKeypair.secretKey
  ).publicKey;

  // Convert Ed25519 to X25519
  const x25519Public = convertEd25519ToX25519Public(publicKey);
  const x25519Secret = convertEd25519ToX25519Secret(signingKeypair.secretKey);

  return {
    publicKey: x25519Public,
    secretKey: x25519Secret,
  };
}

/**
 * Convert Ed25519 public key to X25519 public key
 */
function convertEd25519ToX25519Public(ed25519Public: Uint8Array): Uint8Array {
  // This is a simplified conversion
  // In production, use a proper library like libsodium
  return nacl.scalarMult.base(ed25519Public.slice(0, 32));
}

/**
 * Convert Ed25519 secret key to X25519 secret key
 */
function convertEd25519ToX25519Secret(ed25519Secret: Uint8Array): Uint8Array {
  // Extract seed and hash it
  const seed = ed25519Secret.slice(0, 32);
  return sha256(seed);
}

/**
 * Concatenate multiple Uint8Arrays
 */
function concatArrays(arrays: Uint8Array[]): Uint8Array {
  const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const result = new Uint8Array(totalLength);

  let offset = 0;
  for (const arr of arrays) {
    result.set(arr, offset);
    offset += arr.length;
  }

  return result;
}

/**
 * Serialize prekey bundle for DHT storage
 */
export function serializePrekeyBundle(bundle: PrekeyBundle): string {
  return JSON.stringify({
    identityKey: Array.from(bundle.identityKey),
    signedPrekey: {
      publicKey: Array.from(bundle.signedPrekey.publicKey),
      signature: Array.from(bundle.signedPrekey.signature),
    },
    oneTimePrekeys: bundle.oneTimePrekeys.map((k) => Array.from(k)),
    timestamp: bundle.timestamp,
  });
}

/**
 * Deserialize prekey bundle from DHT
 */
export function deserializePrekeyBundle(data: string): PrekeyBundle {
  const parsed = JSON.parse(data);

  return {
    identityKey: new Uint8Array(parsed.identityKey),
    signedPrekey: {
      publicKey: new Uint8Array(parsed.signedPrekey.publicKey),
      signature: new Uint8Array(parsed.signedPrekey.signature),
    },
    oneTimePrekeys: parsed.oneTimePrekeys.map(
      (k: number[]) => new Uint8Array(k)
    ),
    timestamp: parsed.timestamp,
  };
}
