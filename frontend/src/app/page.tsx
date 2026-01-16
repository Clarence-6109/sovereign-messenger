// src/app/page.tsx
export default function LandingPage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-24">
      <div className="z-10 max-w-5xl w-full items-center justify-between font-mono text-sm flex flex-col gap-8">
        <h1 className="text-4xl font-bold tracking-tighter">
          Sovereign Messenger
        </h1>
        <p className="text-neutral-500 dark:text-neutral-400 text-center max-w-md">
          Decentralized, local-first messaging secured by a 24-word recovery
          phrase.
        </p>
        <div className="flex gap-4">
          <a
            href="/setup"
            className="px-6 py-3 bg-blue-600 text-white rounded-xl font-semibold hover:bg-blue-700 transition-colors"
          >
            Create New Vault
          </a>
          <a
            href="/unlock"
            className="px-6 py-3 border border-neutral-300 dark:border-neutral-700 rounded-xl font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            Unlock Existing
          </a>
        </div>
      </div>
    </main>
  );
}
