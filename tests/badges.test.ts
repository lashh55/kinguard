import { describe, expect, it } from "bun:test";
import { applyAnswer, DEFAULT_STATS } from "@/lib/badges";

describe("Knowledge Tree quiz scoring", () => {
  it("counts one correct answer and earns the first badge", () => {
    const { next, newBadges } = applyAnswer({ ...DEFAULT_STATS, badges_earned: [] }, true);

    expect(next.total_correct).toBe(1);
    expect(next.total_attempted).toBe(1);
    expect(next.current_streak_weeks).toBe(1);
    expect(newBadges.map((badge) => badge.id)).toContain("scam_aware");
  });

  it("does not count an incorrect answer as correct", () => {
    const { next } = applyAnswer({ ...DEFAULT_STATS, badges_earned: [] }, false);

    expect(next.total_correct).toBe(0);
    expect(next.total_attempted).toBe(1);
    expect(next.current_streak_weeks).toBe(0);
  });
});
