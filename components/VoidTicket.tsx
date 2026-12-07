import type { ReactNode } from "react";
import { Arrow, ButtonLink } from "./ui";

/** A voided IOU ticket for "nothing here" states (unknown page, claim or passport). */
export function VoidTicket({ code, title, children, primary = { href: "/", label: "Back to incidents" }, secondary = { href: "/board", label: "Claims board" } }: {
  code: string;
  title: string;
  children: ReactNode;
  primary?: { href: string; label: string };
  secondary?: { href: string; label: string };
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center py-24 text-center">
      <article className="relative w-full max-w-sm -rotate-2 rounded-[20px] border border-line bg-surface text-left" aria-label={`Voided ticket: ${title}`}>
        <div className="p-6 pb-5">
          <div className="mb-2 text-xs uppercase tracking-wider text-text-faint">IOU · not found</div>
          <h1 className="pr-28 font-display text-xl font-bold">{title}</h1>
          <div className="mt-3 break-all font-mono text-sm text-text-muted">{code}</div>
        </div>
        <div className="relative h-0" aria-hidden>
          <div className="mx-6 border-t-2 border-dashed border-line" />
          <div className="absolute -left-3 -top-3 h-6 w-6 rounded-full border border-line bg-ink [clip-path:inset(0_0_0_50%)]" />
          <div className="absolute -right-3 -top-3 h-6 w-6 rounded-full border border-line bg-ink [clip-path:inset(0_50%_0_0)]" />
        </div>
        <div className="p-6 pt-5 text-sm text-text-muted">{children}</div>
        <div className="owed-stamp pointer-events-none absolute right-5 top-[30%]" aria-hidden>
          <span className="block -rotate-8 rounded-md border-[3px] border-coral px-4 py-1 font-display text-3xl font-bold uppercase tracking-widest text-coral">Void</span>
        </div>
      </article>
      <div className="mt-10 flex flex-wrap justify-center gap-3">
        <ButtonLink href={primary.href}>
          {primary.label} <Arrow />
        </ButtonLink>
        <ButtonLink href={secondary.href} variant="ghost">
          {secondary.label}
        </ButtonLink>
      </div>
    </div>
  );
}
