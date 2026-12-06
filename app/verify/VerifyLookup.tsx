"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";

export function VerifyLookup() {
  const router = useRouter();
  const [v, setV] = useState("");
  const id = v.trim();
  const valid = /^PP-[0-9a-f]{16}$/.test(id);
  return (
    <form
      className="mt-8 flex flex-col gap-3 sm:flex-row"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(`/verify/${id}`);
      }}
    >
      <label htmlFor="pp" className="sr-only">Passport id</label>
      <input
        id="pp"
        value={v}
        onChange={(e) => setV(e.target.value)}
        placeholder="PP-d019a4e8665d9cf6"
        spellCheck={false}
        autoComplete="off"
        className="h-12 flex-1 rounded-[14px] border border-line bg-surface px-4 font-mono text-text placeholder:text-text-muted focus-visible:outline-2 focus-visible:outline-violet"
        aria-invalid={id !== "" && !valid}
        aria-describedby="pp-help"
      />
      <Button type="submit" variant="secondary" disabled={!valid}>Verify</Button>
      <p id="pp-help" className="sr-only">Format: PP- followed by 16 lowercase hex characters.</p>
    </form>
  );
}
