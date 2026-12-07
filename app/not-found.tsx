import { VoidTicket } from "@/components/VoidTicket";

/** Branded 404 for unknown pages and incidents. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col px-4 sm:px-6">
      <VoidTicket code="ERR-404" title="Nothing owed here">
        This link doesn&apos;t match any page or incident we track. It may have been mistyped.
      </VoidTicket>
    </main>
  );
}
