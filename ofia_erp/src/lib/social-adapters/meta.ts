import crypto from "crypto";
import type {
  NormalizedPostPayload,
  OAuthTokenBundle,
  SocialAccountProfile,
  SocialPlatformAdapter,
} from "./types";

function getMetaCredentials() {
  const appId = (process.env.META_APP_ID || "").trim();
  const appSecret = (process.env.META_APP_SECRET || "").trim();
  if (!appId || !appSecret) {
    throw new Error("META_APP_ID and META_APP_SECRET must be configured.");
  }
  return { appId, appSecret };
}

export function createMetaAdapter(
  provider: "instagram" | "facebook"
): SocialPlatformAdapter {
  const scopes =
    provider === "instagram"
      ? [
          "instagram_basic",
          "instagram_content_publish",
          "instagram_manage_comments",
          "instagram_manage_messages",
          "pages_show_list",
          "pages_read_engagement",
        ]
      : [
          "pages_show_list",
          "pages_read_engagement",
          "pages_manage_posts",
          "pages_manage_engagement",
          "pages_messaging",
        ];

  return {
    provider,

    getAuthUrl(state: string, redirectUri: string): string {
      const { appId } = getMetaCredentials();
      const params = new URLSearchParams({
        client_id: appId,
        redirect_uri: redirectUri,
        state,
        scope: scopes.join(","),
        response_type: "code",
      });
      return `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}`;
    },

    async exchangeCode(
      code: string,
      redirectUri: string
    ): Promise<OAuthTokenBundle> {
      const { appId, appSecret } = getMetaCredentials();
      const tokenParams = new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: redirectUri,
        code,
      });

      const res = await fetch(
        `https://graph.facebook.com/v20.0/oauth/access_token?${tokenParams.toString()}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.access_token) {
        throw new Error(
          data?.error?.message || "Meta OAuth code exchange failed."
        );
      }

      // Exchange short-lived token for 60-day long-lived token
      const llParams = new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: data.access_token,
      });

      const llRes = await fetch(
        `https://graph.facebook.com/v20.0/oauth/access_token?${llParams.toString()}`,
        { cache: "no-store" }
      );
      const llData = await llRes.json().catch(() => null);

      return {
        accessToken: llData?.access_token || data.access_token,
        refreshToken: llData?.access_token || data.access_token,
        expiresInSeconds: Number(llData?.expires_in || data.expires_in || 5184000),
        scopes,
        tokenType: "bearer",
      };
    },

    async refreshToken(refreshToken: string): Promise<OAuthTokenBundle> {
      const { appId, appSecret } = getMetaCredentials();
      const params = new URLSearchParams({
        grant_type: "fb_exchange_token",
        client_id: appId,
        client_secret: appSecret,
        fb_exchange_token: refreshToken,
      });
      const res = await fetch(
        `https://graph.facebook.com/v20.0/oauth/access_token?${params.toString()}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok || !data.access_token) {
        throw new Error(
          data?.error?.message || "Meta long-lived token refresh failed."
        );
      }
      return {
        accessToken: data.access_token,
        refreshToken: data.access_token,
        expiresInSeconds: Number(data.expires_in || 5184000),
        scopes,
        tokenType: "bearer",
      };
    },

    async fetchProfile(accessToken: string): Promise<SocialAccountProfile> {
      const pagesRes = await fetch(
        `https://graph.facebook.com/v20.0/me/accounts?fields=id,name,username,picture{url},instagram_business_account{id,username,name,profile_picture_url}&access_token=${encodeURIComponent(accessToken)}`,
        { cache: "no-store" }
      );
      const pagesData = await pagesRes.json().catch(() => null);
      const firstPage = Array.isArray(pagesData?.data) ? pagesData.data[0] : null;

      if (provider === "instagram" && firstPage?.instagram_business_account) {
        const ig = firstPage.instagram_business_account;
        return {
          externalAccountId: String(ig.id),
          accountHandle: ig.username ? `@${ig.username}` : String(ig.id),
          displayName: String(ig.name || ig.username || "Instagram Business"),
          avatarUrl: ig.profile_picture_url || "",
          metadata: { pageId: firstPage.id, pageName: firstPage.name },
        };
      }

      if (firstPage) {
        return {
          externalAccountId: String(firstPage.id),
          accountHandle: firstPage.username
            ? `@${firstPage.username}`
            : String(firstPage.id),
          displayName: String(firstPage.name || "Facebook Page"),
          avatarUrl: firstPage.picture?.data?.url || "",
          metadata: { pageId: firstPage.id },
        };
      }

      const meRes = await fetch(
        `https://graph.facebook.com/v20.0/me?fields=id,name,picture{url}&access_token=${encodeURIComponent(accessToken)}`,
        { cache: "no-store" }
      );
      const me = await meRes.json();
      if (!meRes.ok || !me?.id) {
        throw new Error(me?.error?.message || "Failed to fetch Meta profile.");
      }
      return {
        externalAccountId: String(me.id),
        accountHandle: String(me.id),
        displayName: String(me.name || "Meta Account"),
        avatarUrl: me.picture?.data?.url || "",
      };
    },

    async publishPost(
      accessToken: string,
      payload: NormalizedPostPayload,
      accountMeta?: { externalAccountId: string; metadata?: Record<string, any> }
    ): Promise<{ externalPostId: string; permalink?: string }> {
      if (provider === "facebook") {
        const pageId = String(
          accountMeta?.metadata?.pageId || accountMeta?.externalAccountId || ""
        ).trim();
        if (!pageId) {
          throw new Error("Facebook Page ID is missing for publishing.");
        }

        const firstMedia = payload.mediaUrls?.[0];
        if (firstMedia) {
          const res = await fetch(
            `https://graph.facebook.com/v20.0/${encodeURIComponent(pageId)}/photos`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                url: firstMedia,
                caption: payload.caption,
                access_token: accessToken,
              }),
              cache: "no-store",
            }
          );
          const data = await res.json();
          if (!res.ok || !data?.id) {
            throw new Error(data?.error?.message || "Facebook photo publish failed.");
          }
          return { externalPostId: String(data.post_id || data.id) };
        }

        const res = await fetch(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(pageId)}/feed`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: payload.caption,
              ...(payload.linkUrl ? { link: payload.linkUrl } : {}),
              access_token: accessToken,
            }),
            cache: "no-store",
          }
        );
        const data = await res.json();
        if (!res.ok || !data?.id) {
          throw new Error(data?.error?.message || "Facebook feed publish failed.");
        }
        return { externalPostId: String(data.id) };
      }

      // Instagram Business publishing requires a public image/media URL
      const igId = String(accountMeta?.externalAccountId || "").trim();
      const mediaUrl = payload.mediaUrls?.[0];
      if (!igId) {
        throw new Error("Instagram Business Account ID is missing.");
      }
      if (!mediaUrl) {
        throw new Error("Instagram requires at least one image or video URL to publish.");
      }

      const containerRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(igId)}/media`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            image_url: mediaUrl,
            caption: payload.caption,
            access_token: accessToken,
          }),
          cache: "no-store",
        }
      );
      const containerData = await containerRes.json();
      if (!containerRes.ok || !containerData?.id) {
        throw new Error(
          containerData?.error?.message || "Instagram media container creation failed."
        );
      }

      const publishRes = await fetch(
        `https://graph.facebook.com/v20.0/${encodeURIComponent(igId)}/media_publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            creation_id: containerData.id,
            access_token: accessToken,
          }),
          cache: "no-store",
        }
      );
      const publishData = await publishRes.json();
      if (!publishRes.ok || !publishData?.id) {
        throw new Error(
          publishData?.error?.message || "Instagram media publish failed."
        );
      }
      return { externalPostId: String(publishData.id) };
    },

    verifyWebhookSignature(rawBody: string, headers: Headers): boolean {
      const secret = (
        process.env.META_WEBHOOK_SECRET ||
        process.env.META_APP_SECRET ||
        ""
      ).trim();
      const sig = headers.get("x-hub-signature-256") || "";
      if (!secret || !sig.startsWith("sha256=")) return false;

      const expected =
        "sha256=" +
        crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      if (a.length !== b.length) return false;
      return crypto.timingSafeEqual(a, b);
    },
  };
}
