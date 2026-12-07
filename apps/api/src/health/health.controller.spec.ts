import { describe, expect, it } from "vitest";
import { HealthController } from "./health.controller.js";

describe("HealthController", () => {
  it("retorna o estado local da API", () => {
    expect(new HealthController().check()).toEqual({
      status: "ok",
      service: "forge-api",
    });
  });
});
