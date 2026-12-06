import { VerifyLookup } from "./VerifyLookup";

export const metadata = { title: "Verify a Claim Passport · Owed" };

export default function Page() {
  return (
    <main id="main" className="mx-auto w-full max-w-[760px] px-4 py-14 sm:px-6">
      <h1 className="font-display text-[32px] font-bold sm:text-[44px]">Verify a Claim Passport</h1>
      <p className="mt-3 text-text-muted">
        Every Claim Passport is post-quantum signed (Falcon-512) and its fingerprint is recorded on Solana. Paste a passport id
        (it starts with <span className="font-mono">PP-</span>) to check it in your browser.
      </p>
      <VerifyLookup />
      <p className="mt-10 text-sm text-text-muted">
        Owed&apos;s public key: <a className="text-violet underline" href="/.well-known/owed-pq-key.json">/.well-known/owed-pq-key.json</a>
      </p>
    </main>
  );
}
