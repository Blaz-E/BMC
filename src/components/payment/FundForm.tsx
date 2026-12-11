"use client";
import { useState } from "react";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { fundProposalAction } from "@/lib/actions";
import { calcSponsorDeal } from "@/lib/fees";
import { rupiah } from "@/lib/format";

export function FundForm({ proposalId }: { proposalId: string }) {
  const [amount, setAmount] = useState("1000000");
  const value = Math.max(0, Math.floor(Number(amount) || 0));
  const { platformFee, netToOrganizer } = calcSponsorDeal(value);

  return (
    <form action={fundProposalAction} className="space-y-2">
      <input type="hidden" name="proposalId" value={proposalId} />
      <label className="block font-display text-[11px] font-bold">
        NOMINAL PENDANAAN (RP)
        <input name="amount" type="number" min={50_000} max={100_000_000} required value={amount} onChange={(e) => setAmount(e.target.value)} className="mt-1 w-full rounded-xl border-[3px] border-black bg-white px-3 py-2 font-body text-sm font-medium text-black" />
      </label>
      <div className="flex justify-between"><span>Fee platform 10%</span><span>{rupiah(platformFee)}</span></div>
      <div className="flex justify-between border-t-2 border-dashed border-black/30 pt-2 font-display font-black">
        <span>PANITIA TERIMA</span><span>{rupiah(netToOrganizer)}</span>
      </div>
      <SubmitButton className="bruta-press w-full cursor-pointer rounded-xl border-[3px] border-black bg-poporange px-5 py-3 font-display text-sm font-bold uppercase text-black shadow-bruta">
        Danai Acara →
      </SubmitButton>
    </form>
  );
}
