"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function OpenShelfForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const valid = /^0x[0-9a-fA-F]{40}$/.test(value.trim());

  return (
    <form
      className="mt-10 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) router.push(`/s/${value.trim().toLowerCase()}`);
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Wallet address, 0x..."
        aria-label="Wallet address"
        className="min-w-0 flex-1 rounded-lg border border-zinc-300 px-3 py-2 font-mono text-sm"
      />
      <button
        type="submit"
        disabled={!valid}
        className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
      >
        Open shelf
      </button>
    </form>
  );
}
