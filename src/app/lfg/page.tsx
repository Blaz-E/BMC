import { SubmitButton } from "@/components/ui/SubmitButton";
import { Navbar, Footer } from "@/components/layout/Navbar";
import { BrutaCard, BrutaLink, BrutaTitle, Tag } from "@/components/ui/bruta";
import { db } from "@/lib/db";
import { demoLfgPosts, withDemo } from "@/lib/demo";
import { gameColor } from "@/lib/data";
import { lfgInviteAction, lfgRespondAction } from "@/lib/actions";
import { lfgView } from "@/lib/lfg";
import { requireSession, resolveActiveUserId } from "@/lib/session";

const AVATAR_BG = ["#8B5CF6", "#EF4444", "#FF6B1A", "#FFD02B", "#22C55E", "#22D3EE", "#FF4D8D"];

function initials(name: string) {
  return name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
}

export default async function LfgPage() {
  const session = await requireSession("/lfg");
  const viewerId = await withDemo<string>(() => resolveActiveUserId(session), session.userId);
  const posts = await withDemo(
    () =>
      db.lfgPost.findMany({
        orderBy: { createdAt: "desc" },
        include: { user: { select: { name: true } }, _count: { select: { invites: true } }, invites: true },
        take: 12,
      }),
    demoLfgPosts.map((p) => ({ ...p, userId: "", invites: [] }))
  );
  // Nama pengundang hanya dibutuhkan pada postingan milik sendiri.
  const senderIds = posts.filter((p) => p.userId === viewerId).flatMap((p) => p.invites.map((i) => i.fromUserId));
  const senders = await withDemo<Array<{ id: string; name: string }>>(
    () => db.user.findMany({ where: { id: { in: senderIds } }, select: { id: true, name: true } }),
    []
  );
  const senderName = new Map(senders.map((u) => [u.id, u.name]));

  return (
    <div className="flex min-h-full flex-1 flex-col bg-void text-cream">
      <Navbar active="/lfg" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
        <BrutaTitle color="#22D3EE">Papan LFG</BrutaTitle>
        <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {posts.length === 0 && (
            <p className="font-body text-sm text-mutedcream sm:col-span-full">Belum ada postingan LFG.</p>
          )}
          {posts.map((p, i) => {
            const view = lfgView(p, viewerId);
            const pending = p.invites.filter((invite) => !invite.accepted);
            return (
            <BrutaCard key={p.id} className="p-5">
              <div className="flex items-center gap-3">
                <span
                  className="flex h-12 w-12 items-center justify-center rounded-xl border-[3px] border-black font-display text-lg font-black text-black"
                  style={{ background: AVATAR_BG[i % AVATAR_BG.length] }}
                >
                  {initials(p.user.name)}
                </span>
                <div>
                  <p className="font-display text-sm font-black text-cream">LFG · {p.game}</p>
                  <p className="font-body text-xs text-mutedcream">{p.user.name} · {p.rank}</p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <Tag color={gameColor(p.game)}>{p.role}</Tag>
                <Tag color="#F8F4E8">{p.playStyle}</Tag>
              </div>
              <p className="mt-3 font-body text-sm text-cream">{p.bio}</p>
              <p className="mt-1 font-body text-xs text-mutedcream">
                Main: {p.availability} · {p.status === "TEAM_FORMED" ? "Tim Terbentuk ✓" : `${p._count.invites} undangan`}
              </p>
              {view === "CAN_INVITE" && (
                <form action={lfgInviteAction} className="mt-3 flex gap-2">
                  <input type="hidden" name="postId" value={p.id} />
                  <input aria-label="Pesan" name="message" required minLength={4} placeholder="Gas push rank bareng…" className="min-h-11 min-w-0 flex-1 rounded-lg border-2 border-black bg-white px-2 py-2 font-body text-xs font-bold text-black" />
                  <SubmitButton className="min-h-11 cursor-pointer rounded-lg border-2 border-black bg-popcyan px-3 py-2 font-display text-[11px] font-black text-black">AJAK</SubmitButton>
                </form>
              )}
              {view === "WAITING" && (
                <p className="mt-3 rounded-lg border-2 border-black bg-pending px-3 py-2 font-display text-[11px] font-black uppercase text-black">
                  Undangan terkirim · menunggu persetujuan
                </p>
              )}
              {view === "OWNER" && pending.length === 0 && (
                <p className="mt-3 font-body text-xs text-mutedcream">Ini postinganmu · belum ada undangan masuk.</p>
              )}
              {view === "OWNER" &&
                pending.map((invite) => (
                  <form key={invite.id} action={lfgRespondAction} className="mt-3 rounded-xl border-2 border-black bg-elevated p-3">
                    <input type="hidden" name="inviteId" value={invite.id} />
                    <p className="font-body text-xs text-mutedcream">Undangan dari <b className="text-cream">{senderName.get(invite.fromUserId) ?? "Player"}</b></p>
                    <p className="mt-1 break-words font-body text-sm text-cream">“{invite.message}”</p>
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <SubmitButton name="decision" value="terima" className="min-h-11 cursor-pointer rounded-lg border-2 border-black bg-poplime px-3 py-2 font-display text-[11px] font-black text-black">TERIMA</SubmitButton>
                      <SubmitButton name="decision" value="tolak" className="min-h-11 cursor-pointer rounded-lg border-2 border-black bg-cream px-3 py-2 font-display text-[11px] font-black text-black">TOLAK</SubmitButton>
                    </div>
                  </form>
                ))}
              {view === "FORMED" && (
                <p className="mt-3 inline-block rounded-md border-2 border-black bg-poplime px-2 font-display text-[11px] font-black text-black">TIM TERBENTUK ✓</p>
              )}
              <BrutaLink href="/player" variant="dark" className="mt-2 w-full !py-2 !text-xs">
                Dashboard Player →
              </BrutaLink>
            </BrutaCard>
            );
          })}
        </div>
      </main>
      <Footer />
    </div>
  );
}
