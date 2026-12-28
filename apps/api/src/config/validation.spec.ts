import { describe, expect, it } from "vitest";
import { validationSchema } from "./validation";

describe("environment validation", () => {
  it("accepts a blank Turnstile key, as hosting panels save unset values", () => {
    expect(validationSchema.extract("TURNSTILE_SECRET_KEY").validate("").error).toBeUndefined();
  });
});
