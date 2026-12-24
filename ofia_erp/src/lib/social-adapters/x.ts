import type {
  NormalizedPostPayload,
  OAuthTokenBundle,
  SocialAccountProfile,
  SocialPlatformAdapter,
} from "./types";

function getXCredentials() {
  const clientId = (process.env.X_CLIENT_ID || "").trim();
  const clientSecret = (process.env.X_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    throw new Error("X_CLIENT_ID and X_CLIENT_SECRET must be configured.");
  }
  return { clientId, clientSecret };
}

const X_SCOPES = ["tweet.read", "tweet.write", "users.read", "offline.access"];

export const xAdapter: SocialPlatformAdapter = {
  provider: "x",

  getAuthUrl(
    state: string,
    redirectUri: string,
    codeChallenge?: string
  ): string {
    const { clientId } = getXCredentials();
    const params = new URLSearchParams({
      response_type: "code",
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: X_SCOPES.join(" "),
      state,
      code_challenge: codeChallenge || state,
      code_challenge_method: codeChallenge ? "S256" : "plain",
    });
    return `https://twitter.com/i/oauth2/authorize?${params.toString()}`;
  },

  async exchangeCode(
    code: string,
    redirectUri: string,
    codeVerifier?: string
  ): Promise<OAuthTokenBundle> {
    const { clientId, clientSecret } = getXCredentials();
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const body = new URLSearchParams({
      code,
      grant_type: "authorization_code",
      client_id: clientId,
      redirect_uri: redirectUri,
      code_verifier: codeVerifier || "",
    });

    const res = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: body.toString(),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(
        data?.error_description || data?.error || "X OAuth code exchange failed."
      );
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || "",
      expiresInSeconds: Number(data.expires_in || 7200),
      scopes: X_SCOPES,
      tokenType: data.token_type || "bearer",
    };
  },

  async refreshToken(refreshToken: string): Promise<OAuthTokenBundle> {
    const { clientId, clientSecret } = getXCredentials();
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const body = new URLSearchParams({
      refresh_token: refreshToken,
      grant_type: "refresh_token",
      client_id: clientId,
    });

    const res = await fetch("https://api.twitter.com/2/oauth2/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Basic ${basicAuth}`,
      },
      body: body.toString(),
      cache: "no-store",
    });
    const data = await res.json();
    if (!res.ok || !data.access_token) {
      throw new Error(data?.error_description || "X token refresh failed.");
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || refreshToken,
      expiresInSeconds: Number(data.expires_in || 7200),
      scopes: X_SCOPES,
      tokenType: data.token_type || "bearer",
    };
  },

  async fetchProfile(accessToken: string): Promise<SocialAccountProfile> {
    const res = await fetch(
      "https://api.twitter.com/2/users/me?user.fields=profile_image_url,username,name",
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: "no-store",
      }
    );
    const json = await res.json();
    const u = json?.data;
    if (!res.ok || !u?.id) {
      throw new Error("Failed to fetch X profile.");
    }
    return {
      externalAccountId: String(u.id),
      accountHandle: u.username ? `@${u.username}` : String(u.id),
      displayName: String(u.name || u.username || "X Account"),
      avatarUrl: u.profile_image_url || "",
    };
  },

  async publishPost(
    accessToken: string,
    payload: NormalizedPostPayload
  ): Promise<{ externalPostId: string; permalink?: string }> {
    const res = await fetch("https://api.twitter.com/2/tweets", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        text: payload.caption,
      }),
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.data?.id) {
      throw new Error(json?.detail || json?.title || "X post publish failed.");
    }
    return {
      externalPostId: String(json.data.id),
      permalink: `https://x.com/i/web/status/${json.data.id}`,
    };
  },
};
