"use client";

import { useState, useEffect } from "react";
import { Send, UserPlus, Lock, LogOut, Users } from "lucide-react";
import { vault } from "@/lib/storage/vault";

interface Message {
  id: string;
  content: string;
  timestamp: number;
  sent: boolean;
  delivered: boolean;
}

interface Contact {
  id: string;
  username: string;
  lastMessage?: string;
  lastActivity?: number;
  unreadCount: number;
}

export default function ChatPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [messageInput, setMessageInput] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [currentUsername, setCurrentUsername] = useState("");

  useEffect(() => {
    initializeChat();
  }, []);

  useEffect(() => {
    if (selectedContact) {
      loadMessages(selectedContact.id);
    }
  }, [selectedContact]);

  const initializeChat = async () => {
    try {
      // Check if vault is unlocked
      if (!vault.isVaultUnlocked()) {
        window.location.href = "/unlock";
        return;
      }

      // Load identity
      const identity = await vault.getIdentity();
      if (identity) {
        setCurrentUsername(identity.username);
      }

      // Load contacts
      const loadedContacts = await vault.getContacts();
      setContacts(
        loadedContacts.map((c) => ({
          id: c.id,
          username: c.username,
          unreadCount: 0,
          lastActivity: c.lastSeen,
        }))
      );

      setIsLoading(false);
    } catch (error) {
      console.error("Failed to initialize chat:", error);
      setIsLoading(false);
    }
  };

  const loadMessages = async (contactId: string) => {
    try {
      const conversation = await vault.getConversation(contactId);

      setMessages(
        conversation.map((m) => ({
          id: m.id,
          content: m.content, // TODO: Decrypt with Double Ratchet
          timestamp: m.timestamp,
          sent: m.senderId === "me", // TODO: Use actual identity
          delivered: m.delivered,
        }))
      );
    } catch (error) {
      console.error("Failed to load messages:", error);
    }
  };

  const handleSendMessage = async () => {
    if (!messageInput.trim() || !selectedContact) return;

    try {
      const newMessage: Message = {
        id: crypto.randomUUID(),
        content: messageInput,
        timestamp: Date.now(),
        sent: true,
        delivered: false,
      };

      // TODO: Encrypt with Double Ratchet and send via relay

      setMessages((prev) => [...prev, newMessage]);
      setMessageInput("");
    } catch (error) {
      console.error("Failed to send message:", error);
    }
  };

  const handleLockVault = () => {
    vault.lock();
    window.location.href = "/unlock";
  };

  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading secure vault...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex bg-gray-50">
      {/* Sidebar */}
      <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
        {/* Header */}
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center">
                <Lock className="w-5 h-5 text-white" />
              </div>
              <div>
                <h2 className="font-bold text-gray-900">Sovereign</h2>
                <p className="text-xs text-gray-500">@{currentUsername}</p>
              </div>
            </div>
            <button
              onClick={handleLockVault}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              title="Lock Vault"
            >
              <LogOut className="w-5 h-5 text-gray-600" />
            </button>
          </div>

          <button className="w-full flex items-center justify-center gap-2 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors">
            <UserPlus className="w-4 h-4" />
            Add Contact
          </button>
        </div>

        {/* Contacts List */}
        <div className="flex-1 overflow-y-auto">
          {contacts.length === 0 ? (
            <div className="p-8 text-center">
              <Users className="w-12 h-12 text-gray-300 mx-auto mb-3" />
              <p className="text-sm text-gray-500">No contacts yet</p>
              <p className="text-xs text-gray-400 mt-1">
                Add contacts to start messaging
              </p>
            </div>
          ) : (
            contacts.map((contact) => (
              <button
                key={contact.id}
                onClick={() => setSelectedContact(contact)}
                className={`w-full p-4 border-b border-gray-100 text-left hover:bg-gray-50 transition-colors ${
                  selectedContact?.id === contact.id ? "bg-blue-50" : ""
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-semibold text-gray-900">
                    {contact.username}
                  </span>
                  {contact.unreadCount > 0 && (
                    <span className="px-2 py-1 bg-blue-600 text-white text-xs rounded-full">
                      {contact.unreadCount}
                    </span>
                  )}
                </div>
                {contact.lastMessage && (
                  <p className="text-sm text-gray-500 truncate">
                    {contact.lastMessage}
                  </p>
                )}
              </button>
            ))
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col">
        {selectedContact ? (
          <>
            {/* Chat Header */}
            <div className="p-4 bg-white border-b border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-gray-900">
                    {selectedContact.username}
                  </h3>
                  <p className="text-xs text-green-600">● Online</p>
                </div>
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <Lock className="w-4 h-4" />
                  <span>End-to-end encrypted</span>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-gray-500">No messages yet</p>
                  <p className="text-sm text-gray-400 mt-1">
                    Start a conversation!
                  </p>
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={`flex ${
                      message.sent ? "justify-end" : "justify-start"
                    }`}
                  >
                    <div
                      className={`max-w-md px-4 py-2 rounded-2xl ${
                        message.sent
                          ? "bg-blue-600 text-white"
                          : "bg-white text-gray-900 border border-gray-200"
                      }`}
                    >
                      <p>{message.content}</p>
                      <p
                        className={`text-xs mt-1 ${
                          message.sent ? "text-blue-100" : "text-gray-400"
                        }`}
                      >
                        {new Date(message.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {message.sent && (message.delivered ? " ✓✓" : " ✓")}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Message Input */}
            <div className="p-4 bg-white border-t border-gray-200">
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                  placeholder="Type a message..."
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  onClick={handleSendMessage}
                  disabled={!messageInput.trim()}
                  className="p-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-full transition-colors"
                >
                  <Send className="w-5 h-5" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center">
              <Users className="w-20 h-20 text-gray-300 mx-auto mb-4" />
              <h3 className="text-xl font-semibold text-gray-700 mb-2">
                Select a conversation
              </h3>
              <p className="text-gray-500">
                Choose a contact from the sidebar to start messaging
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
