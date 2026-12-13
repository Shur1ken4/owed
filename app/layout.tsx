import type { Metadata } from "next";
import { Instrument_Sans, JetBrains_Mono, Newsreader } from "next/font/google";
import "./globals.css";
import { Footer, TopBar } from "@/components/SiteChrome";
import { WalletProviders } from "@/components/WalletProviders";

const ui = Instrument_Sans({ variable: "--font-ui", subsets: ["latin"] });
const serif = Newsreader({
  variable: "--font-serif",
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
});
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

/** Absolute base for share-card URLs: the deployed site (NEXT_PUBLIC_APP_URL), else Vercel's production host, else localhost. */
function siteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "");
  try {
    return new URL(raw);
  } catch {
    return new URL("http://localhost:3000");
  }
}

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: "Owed — hack claims, priced and traded on Solana",
  description:
    "A market for crypto hack claims: buy distressed claims with the risk visible, or sell yours for cash today. Every loss verified and priced with CoinGecko data, every trade one Solana transaction (devnet).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${ui.variable} ${serif.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-violet focus:px-3 focus:py-2 focus:text-white">
          Skip to content
        </a>
        <WalletProviders>
          <TopBar />
          <div id="main" className="flex flex-1 flex-col">
            {children}
          </div>
          <Footer />
        </WalletProviders>
      </body>
    </html>
  );
}
