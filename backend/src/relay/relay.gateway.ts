import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  MessageBody,
  ConnectedSocket,
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { Logger } from "@nestjs/common";

/**
 * WebSocket Relay Gateway
 * Provides stateless message forwarding with no persistence
 * Messages are immediately deleted after forwarding
 */

interface RelayMessage {
  to: string; // Recipient's public key hash
  from: string; // Sender's public key hash
  payload: string; // Encrypted onion-routed packet (base64)
  timestamp: number;
  ttl: number; // Time-to-live in seconds
}

interface PeerInfo {
  publicKeyHash: string;
  socketId: string;
  connectedAt: number;
}

@WebSocketGateway({
  cors: {
    origin: process.env.ALLOWED_ORIGINS?.split(",") || [
      "http://localhost:3000",
    ],
    credentials: true,
  },
  transports: ["websocket", "polling"],
})
export class RelayGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RelayGateway.name);

  // In-memory peer registry (socketId -> public key hash)
  // This is NEVER persisted to disk
  private peers: Map<string, PeerInfo> = new Map();

  // Reverse lookup (public key hash -> socketId)
  private peersByKey: Map<string, string> = new Map();

  handleConnection(client: Socket) {
    this.logger.log(`Client connected: ${client.id}`);

    // Set timeout for registration
    const registrationTimeout = setTimeout(() => {
      if (!this.peers.has(client.id)) {
        this.logger.warn(`Client ${client.id} failed to register in time`);
        client.disconnect();
      }
    }, 30000); // 30 seconds to register

    client.data.registrationTimeout = registrationTimeout;
  }

  handleDisconnect(client: Socket) {
    const peer = this.peers.get(client.id);

    if (peer) {
      this.peersByKey.delete(peer.publicKeyHash);
      this.peers.delete(client.id);
      this.logger.log(`Peer ${peer.publicKeyHash.slice(0, 8)}... disconnected`);
    }

    if (client.data.registrationTimeout) {
      clearTimeout(client.data.registrationTimeout);
    }
  }

  /**
   * Register a peer with their public key hash
   * This allows routing messages to the correct socket
   */
  @SubscribeMessage("register")
  handleRegister(
    @MessageBody() data: { publicKeyHash: string; signature: string },
    @ConnectedSocket() client: Socket
  ) {
    try {
      // TODO: Verify signature to prevent impersonation
      // For now, trust the client (in production, verify signature)

      const { publicKeyHash } = data;

      // Check if already registered
      if (this.peersByKey.has(publicKeyHash)) {
        const existingSocketId = this.peersByKey.get(publicKeyHash);

        // Disconnect old socket
        if (existingSocketId && existingSocketId !== client.id) {
          const oldSocket = this.server.sockets.sockets.get(existingSocketId);
          oldSocket?.disconnect();
        }
      }

      // Register peer
      const peerInfo: PeerInfo = {
        publicKeyHash,
        socketId: client.id,
        connectedAt: Date.now(),
      };

      this.peers.set(client.id, peerInfo);
      this.peersByKey.set(publicKeyHash, client.id);

      // Clear registration timeout
      if (client.data.registrationTimeout) {
        clearTimeout(client.data.registrationTimeout);
      }

      this.logger.log(`Peer registered: ${publicKeyHash.slice(0, 8)}...`);

      return { success: true, message: "Registered successfully" };
    } catch (error) {
      this.logger.error("Registration error:", error);
      return { success: false, error: "Registration failed" };
    }
  }

  /**
   * Relay a message to another peer
   * Message is forwarded immediately and NOT stored
   */
  @SubscribeMessage("relay")
  handleRelay(
    @MessageBody() message: RelayMessage,
    @ConnectedSocket() client: Socket
  ) {
    try {
      const senderPeer = this.peers.get(client.id);

      if (!senderPeer) {
        this.logger.warn(`Unregistered client ${client.id} tried to relay`);
        return { success: false, error: "Not registered" };
      }

      // Verify sender matches registered key
      if (senderPeer.publicKeyHash !== message.from) {
        this.logger.warn(`Key mismatch for ${client.id}`);
        return { success: false, error: "Sender verification failed" };
      }

      // Check TTL
      const age = Date.now() - message.timestamp;
      if (age > message.ttl * 1000) {
        this.logger.debug(
          `Message expired from ${message.from.slice(0, 8)}...`
        );
        return { success: false, error: "Message expired" };
      }

      // Find recipient socket
      const recipientSocketId = this.peersByKey.get(message.to);

      if (!recipientSocketId) {
        this.logger.debug(`Recipient ${message.to.slice(0, 8)}... not online`);
        return { success: false, error: "Recipient offline" };
      }

      const recipientSocket =
        this.server.sockets.sockets.get(recipientSocketId);

      if (!recipientSocket) {
        this.logger.warn(`Socket not found for ${recipientSocketId}`);
        return { success: false, error: "Recipient socket not found" };
      }

      // Forward message (immediately, no storage)
      recipientSocket.emit("message", {
        from: message.from,
        payload: message.payload,
        timestamp: message.timestamp,
      });

      this.logger.debug(
        `Relayed message ${message.from.slice(0, 8)}... -> ${message.to.slice(
          0,
          8
        )}...`
      );

      // Message is now deleted from memory (no persistence)
      return { success: true, delivered: true };
    } catch (error) {
      this.logger.error("Relay error:", error);
      return { success: false, error: "Relay failed" };
    }
  }

  /**
   * Check if a peer is online
   */
  @SubscribeMessage("ping")
  handlePing(
    @MessageBody() data: { publicKeyHash: string },
    @ConnectedSocket() client: Socket
  ) {
    const online = this.peersByKey.has(data.publicKeyHash);

    return {
      success: true,
      online,
      timestamp: Date.now(),
    };
  }

  /**
   * Get relay statistics (for monitoring)
   */
  getStats() {
    return {
      connectedPeers: this.peers.size,
      registeredKeys: this.peersByKey.size,
      uptime: process.uptime(),
      memoryUsage: process.memoryUsage(),
    };
  }
}
