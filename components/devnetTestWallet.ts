/**
 * "Devnet test wallet": a throwaway keypair kept in this browser's localStorage, so anyone (a judge without
 * Phantom, or our automated browser test) can run the full flow. DEVNET ONLY and labelled as such:
 * Owed only ever asks it to sign devnet transactions and Owed proof messages. Never put real funds in it.
 */
import { ed25519 } from "@noble/curves/ed25519";
import { BaseMessageSignerWalletAdapter, WalletName, WalletNotConnectedError, WalletReadyState, type TransactionOrVersionedTransaction } from "@solana/wallet-adapter-base";
import { Keypair, type PublicKey, Transaction, type TransactionVersion, VersionedTransaction } from "@solana/web3.js";

export const DevnetTestWalletName = "Devnet test wallet (this browser)" as WalletName<"Devnet test wallet (this browser)">;
const STORAGE_KEY = "owed:devnet-test-wallet:v1";
const ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 28"><rect width="28" height="28" rx="6" fill="#221E2F"/><path d="M6 10a2 2 0 012-2h12a2 2 0 012 2v1.5a2 2 0 000 4V17a2 2 0 01-2 2H8a2 2 0 01-2-2v-1.5a2 2 0 000-4z" fill="none" stroke="#A78BFA" stroke-width="1.6"/></svg>',
  );

export class DevnetTestWalletAdapter extends BaseMessageSignerWalletAdapter<"Devnet test wallet (this browser)"> {
  name = DevnetTestWalletName;
  url = "https://github.com/Shur1ken4/owed";
  icon = ICON;
  supportedTransactionVersions: ReadonlySet<TransactionVersion> = new Set(["legacy", 0] as TransactionVersion[]);
  readyState = WalletReadyState.Loadable; // same on server and client (no hydration mismatch); storage is touched only in connect()
  connecting = false;
  private kp: Keypair | null = null;

  get publicKey(): PublicKey | null {
    return this.kp?.publicKey ?? null;
  }

  async connect(): Promise<void> {
    let secret: Uint8Array | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) secret = Uint8Array.from(JSON.parse(raw) as number[]);
    } catch {
      secret = null;
    }
    this.kp = secret && secret.length === 64 ? Keypair.fromSecretKey(secret) : Keypair.generate();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.kp.secretKey)));
    this.emit("connect", this.kp.publicKey);
  }

  async disconnect(): Promise<void> {
    this.kp = null;
    this.emit("disconnect");
  }

  async signTransaction<T extends TransactionOrVersionedTransaction<this["supportedTransactionVersions"]>>(tx: T): Promise<T> {
    if (!this.kp) throw new WalletNotConnectedError();
    if (tx instanceof VersionedTransaction) tx.sign([this.kp]);
    else if (tx instanceof Transaction) tx.partialSign(this.kp);
    return tx;
  }

  async signMessage(message: Uint8Array): Promise<Uint8Array> {
    if (!this.kp) throw new WalletNotConnectedError();
    return ed25519.sign(message, this.kp.secretKey.slice(0, 32));
  }
}
