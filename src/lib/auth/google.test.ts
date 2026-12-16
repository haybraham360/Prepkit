import { describe, expect, it } from "vitest";
import { identityFromIdToken } from "./google";
import { safeNext } from "./redirect";

const CLIENT = "client-123.apps.googleusercontent.com";
const now = Date.UTC(2026, 11, 16);
const token = (claims: Record<string, unknown>) =>
  ["header", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
const good = {
  iss: "https://accounts.google.com",
  aud: CLIENT,
  exp: now / 1000 + 3600,
  sub: "1098",
  email: "Ada@Example.com",
  email_verified: true,
  name: "Ada Lovelace",
  picture: "https://lh3.googleusercontent.com/a/x",
};

describe("identityFromIdToken", () => {
  it("reads a valid Google identity and lowercases the email", () => {
    expect(identityFromIdToken(token(good), CLIENT, now)).toEqual({
      googleId: "1098",
      email: "ada@example.com",
      name: "Ada Lovelace",
      image: "https://lh3.googleusercontent.com/a/x",
    });
  });

  it.each([
    ["another issuer", { iss: "https://evil.example" }, /not from Google/],
    ["another app", { aud: "other-client" }, /different app/],
    ["an expired token", { exp: now / 1000 - 1 }, /expired/],
    ["an unverified email", { email_verified: false }, /isn't verified/],
    ["no subject", { sub: "" }, /no subject/],
  ])("rejects %s", (_label, override, msg) => {
    expect(() => identityFromIdToken(token({ ...good, ...override }), CLIENT, now)).toThrow(msg);
  });

  it("rejects garbage and drops non-https pictures", () => {
    expect(() => identityFromIdToken("not-a-jwt", CLIENT, now)).toThrow(/Malformed/);
    expect(() => identityFromIdToken("a.!!!.c", CLIENT, now)).toThrow(/Malformed/);
    expect(identityFromIdToken(token({ ...good, picture: "http://x" }), CLIENT, now).image).toBeNull();
  });
});

describe("safeNext", () => {
  it.each([
    ["/prep/abc?x=1", "/prep/abc?x=1"],
    [null, "/dashboard"],
    ["https://evil.example", "/dashboard"],
    ["//evil.example", "/dashboard"],
    ["/\\evil.example", "/dashboard"],
    ["/login?next=/x", "/dashboard"],
  ])("%s -> %s", (input, out) => {
    expect(safeNext(input)).toBe(out);
  });
});
