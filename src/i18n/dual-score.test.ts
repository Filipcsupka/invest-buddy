import { describe, expect, it } from "vitest";
import { dualScore } from "@/engine/dual-score";
import { bothConfirmed, dualAssessment } from "./dual-score";

const assessmentText = {
  en: {
    dataIncomplete: "Evidence is incomplete. Check which inputs are missing or overdue before judging the company.",
    both: "Company data and technical entry are both confirmed. The verdict also depends on the entry checks.",
    drawdown: "Company data is confirmed. The drawdown path does not require the Technical score.",
    company: "Company data is confirmed.",
    weakCompany: "Company data does not meet the entry threshold.",
    technical: "Technical evidence is incomplete (9/10).",
    unconfirmed: "Entry is not confirmed.",
  },
  sk: {
    dataIncomplete: "Údaje nie sú úplné. Pred posúdením firmy skontrolujte, ktoré údaje chýbajú alebo sú neaktuálne.",
    both: "Údaje o firme aj technický vstup sú potvrdené. O vyhodnotení rozhodujú aj vstupné kontroly.",
    drawdown: "Údaje o firme sú potvrdené. Vstup po poklese nevyžaduje technické skóre.",
    company: "Údaje o firme sú potvrdené.",
    weakCompany: "Údaje o firme nespĺňajú podmienky vstupu.",
    technical: "Technické údaje nie sú úplné (9/10).",
    unconfirmed: "Vstup nie je potvrdený.",
  },
};

const paths = [
  { name: "drawdown Buy", drawdown: true, verdict: "buy" },
  { name: "trend Buy", drawdown: false, verdict: "buy" },
  { name: "Watch", drawdown: false, verdict: "watch" },
  { name: "Hold", drawdown: false, verdict: "hold" },
  { name: "Thesis broken", drawdown: false, verdict: "thesis-broken" },
  { name: "Insufficient data", drawdown: false, verdict: "insufficient" },
] as const;

function scoresWithCoverage(data: number, technical: number) {
  const scores = dualScore([]);
  return {
    ...scores,
    data: { ...scores.data, earned: 6, evidenced: data },
    technical: { ...scores.technical, earned: 5, evidenced: technical },
  };
}

describe.each(["en", "sk"] as const)("dual assessment (%s)", (locale) => {
  const wording = assessmentText[locale];

  describe.each(paths)("$name", ({ drawdown, verdict }) => {
    it.each([
      [7, 9, wording.dataIncomplete],
      [7, 10, wording.dataIncomplete],
      [8, 9, drawdown ? wording.drawdown : [wording.company, wording.technical, ...(verdict === "buy" ? [] : [wording.unconfirmed])].join(" ")],
      [8, 10, verdict === "buy" ? wording.both : `${wording.company} ${wording.unconfirmed}`],
    ] as const)("uses Data coverage %i and Technical coverage %i", (data, technical, expected) => {
      const scores = scoresWithCoverage(data, technical);
      expect(dualAssessment(locale, scores, drawdown, verdict)).toBe(expected);
      expect(bothConfirmed(scores)).toBe(data === 8 && technical === 10);
    });
  });

  it("keeps the both-confirmed sentence without a verdict", () => {
    expect(dualAssessment(locale, scoresWithCoverage(8, 10))).toBe(wording.both);
  });

  it("reports weak company data when Technical evidence is incomplete", () => {
    const scores = scoresWithCoverage(8, 9);
    scores.data.earned = 5;
    expect(dualAssessment(locale, scores, false, "watch")).toBe(`${wording.weakCompany} ${wording.technical} ${wording.unconfirmed}`);
  });
});
