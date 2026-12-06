import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { passports } from "@/lib/passport/store";
import { owedKeyInfo } from "@/lib/passport/publicKeyInfo";
import { VerifyPassport } from "./VerifyPassport";

export const metadata = { title: "Verify a Claim Passport · Owed" };

async function Body({ params }: { params: Promise<{ id: string }> }) {
  await io(); // passports are created at runtime: read per request
  const { id } = await params;
  const rec = /^PP-[0-9a-f]{16}$/.test(id) ? await passports.get(id) : undefined;
  if (!rec) {
    return (
      <div className="py-10">
        <h1 className="font-display text-[32px] font-bold">Passport not found</h1>
        <p className="mt-3 text-text-muted">No Claim Passport with id <span className="font-mono">{id.slice(0, 40)}</span>. <Link className="text-violet underline" href="/verify">Look up another</Link>.</p>
      </div>
    );
  }
  let keyInfo;
  try {
    keyInfo = await owedKeyInfo();
  } catch {
    return <p className="py-10 text-amber">Owed&apos;s signing key isn&apos;t configured on this server, so the signature can&apos;t be checked right now.</p>;
  }
  return (
    <>
      <p className="font-mono text-sm text-text-muted">{rec.id}</p>
      <h1 className="mt-1 font-display text-[32px] font-bold sm:text-[44px]">Verify this Claim Passport</h1>
      <p className="mt-2 mb-8 max-w-2xl text-text-muted">Every check below runs in your browser, against Owed&apos;s published key and the Solana devnet ledger.</p>
      <VerifyPassport record={rec} keyInfo={keyInfo} />
    </>
  );
}

export default function Page({ params }: PageProps<"/verify/[id]">) {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <Suspense fallback={<p className="py-10 text-text-muted">Loading passport…</p>}>
        <Body params={params} />
      </Suspense>
    </main>
  );
}
