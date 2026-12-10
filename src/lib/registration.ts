/** Alasan player tidak bisa mendaftar, atau null bila boleh. */
export function registrationBlock(
  tournament: { status: string; maxTeams: number; taken: number },
  alreadyRegistered: boolean
): string | null {
  if (alreadyRegistered) return "Sudah terdaftar";
  if (tournament.status !== "OPEN") return "Pendaftaran ditutup";
  if (tournament.taken >= tournament.maxTeams) return "Slot penuh";
  return null;
}
