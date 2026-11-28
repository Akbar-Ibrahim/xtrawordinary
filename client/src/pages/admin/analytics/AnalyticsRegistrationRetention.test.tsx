import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { AnalyticsRegistrationRetention } from "./AnalyticsRegistrationRetention";

test("registration retention shows account counts, rates, and incomplete windows", () => {
  const html = renderToStaticMarkup(
    <AnalyticsRegistrationRetention
      cohorts={[
        {
          cohortDate: "2026-01-01",
          registeredUsers: 4,
          day1: 2,
          day7: 1,
          day30: null,
        },
      ]}
    />,
  );

  assert.match(html, /Registration retention cohorts/);
  assert.match(html, /Registered accounts/);
  assert.match(html, /\/ 4 · 50%/);
  assert.match(html, /\/ 4 · 25%/);
  assert.match(html, /a dash means the window is not complete/i);
  assert.match(html, /—/);
});
