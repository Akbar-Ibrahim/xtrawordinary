import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { AnalyticsSignupToPlay } from "./AnalyticsSignupToPlay";

test("signup-to-play shows separate same-session and later-session metrics", () => {
  const html = renderToStaticMarkup(
    <AnalyticsSignupToPlay
      cohorts={[{
        cohortDate: "2026-01-01",
        registeredUsers: 10,
        firstGameStartSameSession: 3,
        firstGameStartLaterSessionWithin1Day: 2,
        firstGameStartLaterSessionWithin7Days: 4,
        firstGameStartLaterSessionWithin14Days: 5,
        firstGameStartLaterSessionWithin30Days: null,
        firstGameCompletionSameSession: 1,
        firstGameCompletionLaterSessionWithin1Day: 1,
        firstGameCompletionLaterSessionWithin7Days: 2,
        firstGameCompletionLaterSessionWithin14Days: 3,
        firstGameCompletionLaterSessionWithin30Days: null,
        medianMinutesToFirstGameStart: 45,
        medianMinutesToFirstGameCompletion: 120,
      }]}
      games={[{
        gameSlug: "word-fusion",
        gameMode: "timed",
        registeredUsers: 10,
        firstGameStartSameSession: 3,
        firstGameStartLaterSessionWithin1Day: 2,
        firstGameStartLaterSessionWithin7Days: 4,
        firstGameStartLaterSessionWithin14Days: 5,
        firstGameStartLaterSessionWithin30Days: null,
        firstGameCompletionSameSession: 1,
        firstGameCompletionLaterSessionWithin1Day: 1,
        firstGameCompletionLaterSessionWithin7Days: 2,
        firstGameCompletionLaterSessionWithin14Days: 3,
        firstGameCompletionLaterSessionWithin30Days: null,
        medianMinutesToFirstGameStart: 45,
        medianMinutesToFirstGameCompletion: 120,
      }]}
      gameModeCohorts={[{
        cohortDate: "2026-01-01",
        gameSlug: "word-fusion",
        gameMode: "timed",
        registeredUsers: 10,
        firstGameStartSameSession: 3,
        firstGameStartLaterSessionWithin1Day: 2,
        firstGameStartLaterSessionWithin7Days: 4,
        firstGameStartLaterSessionWithin14Days: 5,
        firstGameStartLaterSessionWithin30Days: null,
        firstGameCompletionSameSession: 1,
        firstGameCompletionLaterSessionWithin1Day: 1,
        firstGameCompletionLaterSessionWithin7Days: 2,
        firstGameCompletionLaterSessionWithin14Days: 3,
        firstGameCompletionLaterSessionWithin30Days: null,
        medianMinutesToFirstGameStart: 45,
        medianMinutesToFirstGameCompletion: 120,
      }]}
    />,
  );

  assert.match(html, /Signup-to-play cohorts/);
  assert.match(html, /Same session/);
  assert.match(html, /Later ≤1 day/);
  assert.match(html, /<span>3<\/span> \/ 10 · 30%/);
  assert.match(html, /45 min/);
  assert.match(html, /2 hr/);
  assert.match(html, /—/);
  assert.match(html, /regardless of game filters/);
  assert.match(html, /First-game activation by game and mode/);
  assert.match(html, /First-game activation by signup date, game, and mode/);
  assert.match(html, /2026-01-01/);
  assert.match(html, /all registered accounts in that date&#x27;s cohort as the denominator/);
  assert.match(html, /word-fusion/);
  assert.match(html, /timed/);
  assert.match(html, /3<\/span> \/ 10 · 30%/);
});
