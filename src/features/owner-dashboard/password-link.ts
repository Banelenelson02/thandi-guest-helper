type LinkType = "invite" | "recovery";

export type PasswordLink =
  | { kind: "otp"; type: LinkType; token_hash: string }
  | { kind: "session"; access_token: string; refresh_token: string }
  | { kind: "invalid" };

export function readPasswordLink(fragment: string): PasswordLink | null {
  const fields = new URLSearchParams(fragment.replace(/^#/, ""));
  if (fields.has("error") || fields.has("error_code")) return { kind: "invalid" };

  const type = fields.get("type");
  if (type !== "invite" && type !== "recovery") return null;

  const tokenHash = fields.get("token_hash");
  if (tokenHash) return { kind: "otp", type, token_hash: tokenHash };

  const accessToken = fields.get("access_token");
  const refreshToken = fields.get("refresh_token");
  if (accessToken && refreshToken) {
    return { kind: "session", access_token: accessToken, refresh_token: refreshToken };
  }

  return { kind: "invalid" };
}
