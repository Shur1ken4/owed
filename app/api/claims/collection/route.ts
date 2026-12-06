import { json } from "@/lib/http/respond";

export async function GET() {
  return json({
    name: "Owed Claims",
    symbol: "OWED",
    description: "Hack-loss claims verified and priced by Owed with CoinGecko data. Devnet demo — not a legal transfer of claim rights.",
  });
}
