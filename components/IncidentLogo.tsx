import { io } from "next/cache";
import { Suspense } from "react";
import { outlookOrNull } from "@/lib/market/data";
import { TokenLogo } from "./TokenLogo";

async function Live({ hackId, name, size, className }: { hackId: string; name: string; size: number; className?: string }) {
  await io(); // live data: render at request time, inside the Suspense below
  const o = await outlookOrNull(hackId); // memoised 60 s per hack, shared with the rest of the page
  return <TokenLogo src={o?.protocolToken?.image} name={name} size={size} className={className} />;
}

/** The incident's logo from CoinGecko, streamed in; initials until it arrives (and for protocols with no token). */
export function IncidentLogo({ hackId, name, size = 40, className = "" }: { hackId: string; name: string; size?: number; className?: string }) {
  return (
    <Suspense fallback={<TokenLogo src={null} name={name} size={size} className={className} />}>
      <Live hackId={hackId} name={name} size={size} className={className} />
    </Suspense>
  );
}
