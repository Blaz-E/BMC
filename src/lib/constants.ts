export const FEES = {
  // Tarif sesuai Proposal PKM-K NGE-SPORT Revisi 6, per turnamen.
  PACKAGES: {
    BASIC: { label: "Basic", price: 150_000 },
    PLUS: { label: "Plus", price: 300_000 },
  },
  SUCCESS_RATE: 0.1,
} as const;

export const GAMES = [
  "Mobile Legends",
  "Valorant",
  "Free Fire",
  "PUBG Mobile",
  "EA FC",
] as const;

export const GAME_COLORS: Record<string, string> = {
  "Mobile Legends": "#8B5CF6",
  Valorant: "#EF4444",
  "Free Fire": "#FF6B1A",
  "PUBG Mobile": "#FFD02B",
  "EA FC": "#22C55E",
};
