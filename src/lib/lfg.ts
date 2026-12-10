export type LfgView = "FORMED" | "OWNER" | "WAITING" | "CAN_INVITE";

/** Apa yang boleh dilakukan seorang player pada satu postingan LFG. */
export function lfgView(
  post: { status: string; userId: string; invites: Array<{ fromUserId: string; accepted: boolean }> },
  viewerId: string
): LfgView {
  if (post.status !== "OPEN") return "FORMED";
  if (post.userId === viewerId) return "OWNER";
  return post.invites.some((i) => i.fromUserId === viewerId && !i.accepted) ? "WAITING" : "CAN_INVITE";
}
