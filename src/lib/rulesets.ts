import type { PointSystem, TieBreakCriterion } from "./standings";

export type GameKey = "MLBB" | "VALORANT" | "PUBGM" | "FREE_FIRE" | "EFOOTBALL";

export interface Ruleset {
  key: GameKey;
  /** Label game yang dipakai di kolom Tournament.game */
  game: string;
  label: string;
  teamSize: number;
  /** SERIES = BO1/BO3/BO5, BATTLE_ROYALE = akumulasi poin placement + kill */
  mode: "SERIES" | "BATTLE_ROYALE";
  format: { group: string; playoffs: string };
  pointSystem: PointSystem;
  tieBreakOrder: TieBreakCriterion[];
  notes: string;
}

/**
 * Preset standar industri e-sports. Semua tie-break memakai kriteria yang sudah
 * diuji di mesin klasemen (src/lib/standings.ts) — tidak ada kriteria baru.
 */
export const RULESETS: Record<GameKey, Ruleset> = {
  MLBB: {
    key: "MLBB",
    game: "Mobile Legends",
    label: "Mobile Legends: Bang Bang",
    teamSize: 5,
    mode: "SERIES",
    format: { group: "BO1/BO2", playoffs: "BO3/BO5" },
    pointSystem: { win: 3, draw: 1, loss: 0 },
    tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "SCORE_DIFFERENCE", "SCORED", "LOT"],
    notes: "Menang 3, seri 1, kalah 0. Tie-break rekursif head-to-head lalu selisih game.",
  },
  VALORANT: {
    key: "VALORANT",
    game: "Valorant",
    label: "Valorant",
    teamSize: 5,
    mode: "SERIES",
    format: { group: "BO1", playoffs: "BO3" },
    pointSystem: { win: 3, draw: 1, loss: 0 },
    tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "SCORE_DIFFERENCE", "SCORED", "LOT"],
    notes: "Selisih skor dihitung dari selisih ronde (round differential).",
  },
  PUBGM: {
    key: "PUBGM",
    game: "PUBG Mobile",
    label: "PUBG Mobile",
    teamSize: 4,
    mode: "BATTLE_ROYALE",
    format: { group: "Squad (4 pemain)", playoffs: "Squad (4 pemain)" },
    pointSystem: { win: 3, draw: 1, loss: 0 },
    tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED", "LOT"],
    notes: "Klasemen akumulasi placement + elimination. WWCD setara kemenangan ronde; kill masuk skor.",
  },
  FREE_FIRE: {
    key: "FREE_FIRE",
    game: "Free Fire",
    label: "Free Fire",
    teamSize: 4,
    mode: "BATTLE_ROYALE",
    format: { group: "Squad (4 pemain)", playoffs: "Squad (4 pemain)" },
    pointSystem: { win: 3, draw: 1, loss: 0 },
    tieBreakOrder: ["POINTS", "SCORE_DIFFERENCE", "SCORED", "LOT"],
    notes: "Klasemen akumulasi Booyah + kill. Booyah setara kemenangan ronde; kill masuk skor.",
  },
  EFOOTBALL: {
    key: "EFOOTBALL",
    game: "EA FC",
    label: "eFootball / EA Sports FC",
    teamSize: 1,
    mode: "SERIES",
    format: { group: "BO1", playoffs: "Agregat 2 leg" },
    pointSystem: { win: 3, draw: 1, loss: 0 },
    tieBreakOrder: ["POINTS", "HEAD_TO_HEAD_POINTS", "SCORE_DIFFERENCE", "SCORED", "LOT"],
    notes: "1v1. Selisih gol lalu gol memasukkan; seri di leg agregat diselesaikan undian tercatat.",
  },
};

export const RULESET_LIST: Ruleset[] = Object.values(RULESETS);

const GAME_ALIASES: Record<string, GameKey> = {
  "mobile legends": "MLBB",
  mlbb: "MLBB",
  valorant: "VALORANT",
  "pubg mobile": "PUBGM",
  pubgm: "PUBGM",
  "free fire": "FREE_FIRE",
  freefire: "FREE_FIRE",
  "ea fc": "EFOOTBALL",
  efootball: "EFOOTBALL",
  "ea sports fc": "EFOOTBALL",
};

export function rulesetForGame(game: string): Ruleset {
  const key = GAME_ALIASES[game.trim().toLowerCase()];
  return key ? RULESETS[key] : RULESETS.MLBB;
}

export function rulesetByKey(key: string): Ruleset {
  return (RULESETS as Record<string, Ruleset>)[key] ?? RULESETS.MLBB;
}

export const STAGE_FORMATS = [
  { value: "GROUP", label: "Fase Grup" },
  { value: "LEAGUE", label: "Liga (Round-Robin)" },
  { value: "SWISS", label: "Swiss" },
  { value: "SINGLE_ELIMINATION", label: "Babak Gugur (Single Elim)" },
] as const;

export type StageFormatKey = (typeof STAGE_FORMATS)[number]["value"];

/** Konfigurasi yang relevan per format. Lolos = jumlah tim yang maju ke tahap berikutnya. */
export const STAGE_FIELDS: Record<StageFormatKey, Array<"advanceCount" | "groupCount" | "swissRounds">> = {
  GROUP: ["advanceCount", "groupCount"],
  LEAGUE: ["advanceCount"],
  SWISS: ["advanceCount", "swissRounds"],
  SINGLE_ELIMINATION: [],
};

/** Konfigurasi mesin klasemen dari preset gim tahap. */
export function standingConfig(rulesetKey: string) {
  const ruleset = rulesetByKey(rulesetKey);
  return {
    pointSystem: { ...ruleset.pointSystem },
    tieBreakOrder: [...ruleset.tieBreakOrder],
  };
}
