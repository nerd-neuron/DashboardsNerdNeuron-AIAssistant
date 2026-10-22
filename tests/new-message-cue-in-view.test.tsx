import { act, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useRef } from "react";

import { NewMessageBadge, useCuedMessageInView } from "../src/components/new-message-cue";

type Fake = { cb: IntersectionObserverCallback; target?: Element };
const observers: Fake[] = [];

function install() {
  observers.length = 0;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      f: Fake;
      constructor(cb: IntersectionObserverCallback) {
        this.f = { cb };
        observers.push(this.f);
      }
      observe(el: Element) {
        this.f.target = el;
      }
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
  );
}

function Pane({ messageId }: { messageId: string | null }) {
  const root = useRef<HTMLDivElement>(null);
  const inView = useCuedMessageInView(root, messageId);
  return (
    <div ref={root}>
      <div data-ada-new="" />
      {messageId && !inView ? <NewMessageBadge onPress={() => {}} /> : null}
    </div>
  );
}

function see(ratio: number) {
  const f = observers[observers.length - 1]!;
  act(() => f.cb([{ target: f.target!, isIntersecting: ratio > 0, intersectionRatio: ratio } as IntersectionObserverEntry], {} as IntersectionObserver));
}

describe("the new-message pill and the viewport", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is hidden while the cued message is on screen (chat at the bottom), shown when it is below the viewport", () => {
    install();
    const { queryByRole } = render(<Pane messageId="m1" />);
    expect(queryByRole("button", { name: /new message/i })).not.toBeNull();
    see(1);
    expect(queryByRole("button", { name: /new message/i })).toBeNull();
    see(0);
    expect(queryByRole("button", { name: /new message/i })).not.toBeNull();
  });

  it("stays shown when the environment cannot measure", () => {
    const { queryByRole } = render(<Pane messageId="m1" />);
    expect(queryByRole("button", { name: /new message/i })).not.toBeNull();
  });
});
