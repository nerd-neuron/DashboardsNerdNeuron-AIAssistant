import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { AssistantProvider } from "../src/context";
import { MessageView } from "../src/components/message-view";
import type { AssistantConfig, AssistantMessage } from "../src/types";

const message: AssistantMessage = {
  id: "m1",
  role: "assistant",
  content: "Do you have lists?",
  created_at: "2026-10-22T00:00:00Z",
  blocks: [{ type: "lists", n: 3 }],
};

function draw(config: Partial<AssistantConfig>) {
  return render(
    <AssistantProvider config={{ clientId: "agm_x", apiBaseUrl: "http://api", getAccessToken: () => "t", ...config }}>
      <MessageView message={message} settled={false} />
    </AssistantProvider>,
  );
}

describe("renderBlock", () => {
  it("draws a host's own card, told whether the message is settled", () => {
    draw({
      renderBlock: (block, context) =>
        block.type === "lists" ? <p>{`own card ${String(block.n)} ${context.settled ? "settled" : "open"}`}</p> : null,
    });
    expect(screen.getByText("own card 3 open")).toBeTruthy();
  });

  it("draws nothing for a block it does not know when the host gives no renderer", () => {
    draw({});
    expect(screen.queryByText(/own card/)).toBeNull();
  });
});
