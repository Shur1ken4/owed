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

export const metadata: Metadata = {
  title: "Owed — get paid today for money you lost in a hack",
  description:
    "Owed turns a hack, drain or exploit claim into cash now. Every loss verified and priced with CoinGecko data, settled on Solana (devnet).",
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
