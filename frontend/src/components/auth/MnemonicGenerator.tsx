"use client";

import { useState, useEffect } from "react";
import { generateMnemonic } from "@/lib/crypto/bip39";
import { Copy, Eye, EyeOff, RefreshCw, Shield } from "lucide-react";

interface MnemonicGeneratorProps {
  onComplete: (mnemonic: string) => void;
}

export default function MnemonicGenerator({
  onComplete,
}: MnemonicGeneratorProps) {
  const [mnemonic, setMnemonic] = useState<string>("");
  const [words, setWords] = useState<string[]>([]);
  const [revealed, setRevealed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    generateNewMnemonic();
  }, []);

  const generateNewMnemonic = () => {
    const result = generateMnemonic();
    setMnemonic(result.mnemonic);
    setWords(result.words);
    setRevealed(false);
    setCopied(false);
    setConfirmed(false);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(mnemonic);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleConfirm = () => {
    if (confirmed) {
      onComplete(mnemonic);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6 space-y-6">
      {/* Warning Banner */}
      <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-r-lg">
        <div className="flex items-start gap-3">
          <Shield className="w-6 h-6 text-amber-600 flex-shrink-0 mt-1" />
          <div>
            <h3 className="font-semibold text-amber-900">
              Critical Security Information
            </h3>
            <p className="text-sm text-amber-800 mt-1">
              This 24-word phrase is the ONLY way to recover your account. Write
              it down on paper and store it in a secure location. Never share it
              with anyone. If you lose this phrase, you will lose access to all
              your messages permanently.
            </p>
          </div>
        </div>
      </div>

      {/* Mnemonic Display */}
      <div className="bg-white border-2 border-gray-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">
            Your Recovery Phrase
          </h2>
          <div className="flex gap-2">
            <button
              onClick={() => setRevealed(!revealed)}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              title={revealed ? "Hide" : "Reveal"}
            >
              {revealed ? (
                <EyeOff className="w-5 h-5 text-gray-600" />
              ) : (
                <Eye className="w-5 h-5 text-gray-600" />
              )}
            </button>
            <button
              onClick={generateNewMnemonic}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              title="Generate New"
            >
              <RefreshCw className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>

        {!revealed ? (
          <div className="text-center py-12">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-gray-100 rounded-full mb-4">
              <Eye className="w-8 h-8 text-gray-400" />
            </div>
            <p className="text-gray-500">
              Click the eye icon to reveal your recovery phrase
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 mb-4">
              {words.map((word, index) => (
                <div
                  key={index}
                  className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg border border-gray-200"
                >
                  <span className="text-xs font-medium text-gray-400 w-6">
                    {index + 1}
                  </span>
                  <span className="font-mono font-medium text-gray-900">
                    {word}
                  </span>
                </div>
              ))}
            </div>

            <button
              onClick={handleCopy}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors"
            >
              <Copy className="w-4 h-4" />
              {copied ? "Copied!" : "Copy to Clipboard"}
            </button>
          </>
        )}
      </div>

      {/* Confirmation Checklist */}
      {revealed && (
        <div className="bg-white border-2 border-gray-200 rounded-xl p-6">
          <h3 className="font-bold text-gray-900 mb-4">Confirmation</h3>
          <div className="space-y-3">
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                className="mt-1 w-5 h-5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-sm text-gray-700 group-hover:text-gray-900">
                I have written down my 24-word recovery phrase on paper and
                stored it in a safe location. I understand that this is the ONLY
                way to recover my account and that Sovereign Messenger cannot
                help me recover my account if I lose this phrase.
              </span>
            </label>
          </div>
        </div>
      )}

      {/* Continue Button */}
      <button
        onClick={handleConfirm}
        disabled={!confirmed}
        className={`w-full py-4 rounded-xl font-semibold text-lg transition-all ${
          confirmed
            ? "bg-blue-600 hover:bg-blue-700 text-white shadow-lg hover:shadow-xl"
            : "bg-gray-200 text-gray-400 cursor-not-allowed"
        }`}
      >
        Continue to Verification
      </button>
    </div>
  );
}
