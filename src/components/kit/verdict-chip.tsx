import type { Verdict } from "@/engine/ticker-decision";
import { StateChip } from "./state-chip";
import type { KitState } from "./types";

const verdictStates: Record<Verdict, KitState> = {
  buy: "setup",
  watch: "watch",
  hold: "wait",
  "thesis-broken": "broken",
  insufficient: "insufficient",
};

const isVerdict = (kind: Verdict | KitState): kind is Verdict => kind in verdictStates;

export interface VerdictChipProps {
  verdict: Verdict | KitState;
  label: string;
  size?: "sm" | "md" | "lg";
  describedBy?: string;
}

export function VerdictChip({ verdict, label, size, describedBy }: VerdictChipProps) {
  return <StateChip state={isVerdict(verdict) ? verdictStates[verdict] : verdict} label={label} size={size} describedBy={describedBy} />;
}
