"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function OpenShelfForm() {
  const router = useRouter();
  const [value, setValue] = useState("");
  const valid = /^0x[0-9a-fA-F]{40}$/.test(value.trim());

  return (
    <form
      className="mt-3 flex flex-col gap-2 sm:flex-row"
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
        className="min-w-0 flex-1 rounded-xl border border-zinc-300 px-4 py-3 font-mono text-sm outline-none focus:border-[#0052ff] focus:ring-2 focus:ring-blue-100"
      />
      <button
        type="submit"
        disabled={!valid}
        className="rounded-xl bg-[#0052ff] px-5 py-3 text-sm font-semibold text-white hover:bg-[#0045d8] disabled:bg-zinc-200 disabled:text-zinc-500"
      >
        Open shelf
      </button>
    </form>
  );
}
