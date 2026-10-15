import { describe, expect, it, vi } from "vitest";

import { AssistantApiError } from "../src/api/client";
import { resumeWithRetry } from "../src/state/use-assistant-controller";

describe("the boot's resume", () => {
  it("is tried again after a server error, and answers once it goes through", async () => {
    const call = vi
      .fn()
      .mockRejectedValueOnce(new AssistantApiError("Server Error", 500))
      .mockResolvedValueOnce({ status: "success", ran: true });
    await expect(resumeWithRetry(call, () => false, [1, 1])).resolves.toEqual({ status: "success", ran: true });
    expect(call).toHaveBeenCalledTimes(2);
  });

  it("is tried again after a dropped connection", async () => {
    const call = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ ran: false });
    await expect(resumeWithRetry(call, () => false, [1])).resolves.toEqual({ ran: false });
  });

  it("takes a refusal as final", async () => {
    const call = vi.fn().mockRejectedValue(new AssistantApiError("Forbidden", 403));
    await expect(resumeWithRetry(call, () => false, [1, 1])).rejects.toThrow("Forbidden");
    expect(call).toHaveBeenCalledTimes(1);
  });

  it("gives up after its last wait", async () => {
    const call = vi.fn().mockRejectedValue(new AssistantApiError("Server Error", 500));
    await expect(resumeWithRetry(call, () => false, [1, 1])).rejects.toThrow("Server Error");
    expect(call).toHaveBeenCalledTimes(3);
  });
});
