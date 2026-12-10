import { PositionsView } from "./PositionsView";

export const metadata = { title: "Positions · Owed" };

export default function Page() {
  return (
    <main id="main" className="mx-auto w-full max-w-[1200px] px-4 py-10 sm:px-6">
      <h1 className="t-h1">Positions</h1>
      <p className="mt-2 max-w-2xl text-text-muted">
        Every claim you hold, marked to the live recovery-token market and to Owed&apos;s model, with break-even and exit depth.
      </p>
      <div className="mt-8">
        <PositionsView />
      </div>
    </main>
  );
}
