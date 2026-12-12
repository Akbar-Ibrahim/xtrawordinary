import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";

test("custom time input accepts 100 minutes and converts it to seconds", async () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost" });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    Node: dom.window.Node,
    MutationObserver: dom.window.MutationObserver,
    getComputedStyle: dom.window.getComputedStyle,
    IS_REACT_ACT_ENVIRONMENT: true,
  };
  const originals = new Map(
    Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  for (const [key, value] of Object.entries(globals)) {
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }

  const { act } = await import("react");
  const { createRoot } = await import("react-dom/client");
  const { TimeLimitControl } = await import("./TimeLimitControl");
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  let selectedSeconds = 120;
  let isValid = true;

  try {
    await act(async () => {
      root.render(
        <TimeLimitControl
          valueSeconds={selectedSeconds}
          defaultValueSeconds={120}
          onChange={(seconds) => { selectedSeconds = seconds; }}
          onValidityChange={(valid) => { isValid = valid; }}
          testId="time-limit-test"
        />,
      );
    });

    const customButton = container.querySelector<HTMLButtonElement>('[data-testid="time-limit-test-custom"]');
    assert.ok(customButton);
    await act(async () => {
      customButton.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));
    });

    const input = container.querySelector<HTMLInputElement>('[data-testid="time-limit-test-custom-minutes"]');
    assert.ok(input);
    const setInputValue = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, "value")?.set;
    assert.ok(setInputValue);
    await act(async () => {
      setInputValue.call(input, "100");
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    assert.equal(selectedSeconds, 6000);
    assert.equal(isValid, true);

    await act(async () => {
      setInputValue.call(input, "");
      input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
    });
    assert.equal(isValid, false);
    assert.equal(input.getAttribute("aria-invalid"), "true");
  } finally {
    await act(async () => root.unmount());
    container.remove();
    dom.window.close();
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete (globalThis as Record<string, unknown>)[key];
    }
  }
});
