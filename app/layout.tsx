import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Footer, TopBar } from "@/components/SiteChrome";
import { WalletProviders } from "@/components/WalletProviders";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "700"],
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
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-violet focus:px-3 focus:py-2 focus:text-ink">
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
