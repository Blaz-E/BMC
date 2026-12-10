"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/session";
import { getSubscriptionState, planNextPeriod } from "@/lib/subscription";

const PAGE = "/player/subscription";

const subscribeSchema = z.object({
  plan: z.enum(["MONTHLY", "YEARLY"]),
  // Akhir periode yang dilihat pemain saat menekan tombol; "" = belum pernah berlangganan.
  expectedEnd: z.string(),
});

/**
 * Aktivasi SIMULASI: tidak ada pembayaran yang diproses. Saat Midtrans masuk,
 * pembuatan periode dipindah ke webhook yang sudah terverifikasi.
 */
export async function simulateSubscriptionAction(formData: FormData) {
  const session = await requireRole("PLAYER", PAGE);
  const parsed = subscribeSchema.safeParse({
    plan: formData.get("plan"),
    expectedEnd: formData.get("expectedEnd"),
  });
  if (!parsed.success) redirect(`${PAGE}?result=invalid`);
  const { plan, expectedEnd } = parsed.data;

  const result = await db.$transaction(async (tx) => {
    // Sengaja tanpa resolveActiveUserId: fallback-nya bisa memilih akun pemain lain.
    const user = await tx.user.findUnique({
      where: { id: session.userId },
      include: { subscriptions: true },
    });
    if (!user || user.role !== "PLAYER") return "account";

    const now = new Date();
    const state = getSubscriptionState(user.subscriptions, now);
    const currentEnd = state.status === "NONE" ? "" : state.endDate.toISOString();
    // Klik ganda atau tab lama tidak boleh menambah periode dua kali.
    if (currentEnd !== expectedEnd) return "changed";

    await tx.subscription.create({
      data: { userId: user.id, ...planNextPeriod(user.subscriptions, plan, now), isSimulated: true },
    });
    return "ok";
  });

  revalidatePath(PAGE);
  redirect(`${PAGE}?result=${result}`);
}
