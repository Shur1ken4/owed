import Link from "next/link";
import { Suspense } from "react";
import { ClaimFlow, type FlowHack } from "./ClaimFlow";
import { demoVictimsFor } from "@/lib/claims/demo";
import { usd, utcDate } from "@/lib/format";
import { claimsSupported, getHack, HACKS } from "@/lib/hacks";

async function Flow({ searchParams }: { searchParams: Promise<{ hack?: string | string[] }> }) {
  const raw = (await searchParams).hack;
  const hack = typeof raw === "string" ? getHack(raw) : undefined;
  if (!hack || !claimsSupported(hack)) {
    const options = HACKS.filter(claimsSupported);
    return (
      <div className="py-10">
        <h1 className="font-display text-[32px] font-bold sm:text-[44px]">Which incident hit you?</h1>
        {hack && <p className="mt-3 text-amber">Owed can&apos;t verify losses for {hack.name} yet — its outlook is still live.</p>}
        <ul className="mt-8 grid gap-3 sm:grid-cols-2">
          {options.map((h) => (
            <li key={h.id}>
              <Link href={`/claim/new?hack=${h.id}`} className="flex items-center justify-between gap-4 rounded-[20px] border border-line bg-surface p-5 transition-colors hover:border-violet focus-visible:outline-2 focus-visible:outline-violet">
                <span>
                  <span className="block font-display text-xl font-bold">{h.name}</span>
                  <span className="text-sm text-text-muted">{utcDate(h.date_utc.value)} · {h.chain}</span>
                </span>
                <span className="font-display text-2xl font-bold tabular-nums text-coral">−{usd(h.total_loss_usd.value, { compact: true })}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const flowHack: FlowHack = {
    id: hack.id,
    name: hack.name,
    chain: hack.chain,
    date: utcDate(hack.date_utc.value),
    lossMode: hack.loss_mode as FlowHack["lossMode"],
    recoveryToken: hack.recovery_token ? { symbol: hack.recovery_token.symbol, claimUrl: hack.recovery_token.mint_sources[0] } : null,
  };
  return <ClaimFlow hack={flowHack} demos={demoVictimsFor(hack.id)} />;
}

export default function Page(props: PageProps<"/claim/new">) {
  return (
    <main className="mx-auto w-full max-w-[960px] px-4 sm:px-6">
      <Suspense fallback={<p className="py-10 text-text-muted">Loading…</p>}>
        <Flow searchParams={props.searchParams} />
      </Suspense>
    </main>
  );
}
