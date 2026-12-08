import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";

export const dynamic = "force-dynamic";

const rawUserUrl =
  process.env.USER_SERVICE_URL ||
  process.env.NEXT_PUBLIC_USER_SERVICE_URL ||
  process.env.USERS_API_URL ||
  process.env.NEXT_PUBLIC_USERS_API ||
  "";
const cleanUserUrl = rawUserUrl.replace(/\/+$/, "");
const USER_BASE = cleanUserUrl ? (cleanUserUrl.endsWith("/api/v1") ? cleanUserUrl : `${cleanUserUrl}/api/v1`) : "";

const USERS_DB_URL =
  process.env.USERS_DATABASE_URL ||
  process.env.DATABASE_URL ||
  "";

function getUsersSql() {
  if (!USERS_DB_URL) return null;
  return neon(USERS_DB_URL);
}

function getMasterSql() {
  const masterUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";
  if (!masterUrl) return null;
  return neon(masterUrl);
}

/**
 * Ensures SEO and custom analytics columns exist in BlogPost.
 */
let isSchemaEnsured = false;
async function ensureBlogPostSchema(sql: any) {
  if (isSchemaEnsured || !sql) return;
  try {
    await sql`
      ALTER TABLE "BlogPost" 
      ADD COLUMN IF NOT EXISTS "meta_title" TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS "meta_description" TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS "canonical_url" TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS "og_image" TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS "view_count" BIGINT DEFAULT 0,
      ADD COLUMN IF NOT EXISTS "author_role" VARCHAR(191) DEFAULT 'Author',
      ADD COLUMN IF NOT EXISTS "author_avatar" TEXT DEFAULT '',
      ADD COLUMN IF NOT EXISTS "author_bio" TEXT DEFAULT '';
    `;
    // Widen legacy VARCHAR(255)/VARCHAR(500) columns so long titles, tags, or SEO fields never fail persistence
    await sql`
      ALTER TABLE "BlogPost"
      ALTER COLUMN "title" TYPE TEXT,
      ALTER COLUMN "slug" TYPE TEXT,
      ALTER COLUMN "tags" TYPE TEXT,
      ALTER COLUMN "meta_title" TYPE TEXT,
      ALTER COLUMN "canonical_url" TYPE TEXT;
    `;
    isSchemaEnsured = true;
  } catch (err: any) {
    console.warn("[Blog Posts API] Note ensuring schema:", err.message);
  }
}

function formatDbPost(row: any) {
  const authorName = row.author_name || "Ofia Editorial Team";
  const authorRole = row.author_role || "Author";
  const authorAvatar = row.author_avatar || "";
  const authorBio = row.author_bio || "";
  return {
    ...row,
    category: row.category || "Commerce & AI",
    author_name: authorName,
    author_role: authorRole,
    author_avatar: authorAvatar,
    author_bio: authorBio,
    author: {
      full_name: authorName,
      role: authorRole,
      avatar: authorAvatar,
      bio: authorBio,
    },
    meta_title: row.meta_title || "",
    meta_description: row.meta_description || "",
    canonical_url: row.canonical_url || "",
    og_image: row.og_image || "",
    view_count: Number(row.view_count || 0),
  };
}

async function resolveUniqueSlug(sql: any, desiredSlug: string, excludePostId?: string): Promise<string> {
  const base = (desiredSlug || "").trim() || `post-${Date.now()}`;
  const existing = excludePostId
    ? await sql`SELECT id FROM "BlogPost" WHERE LOWER(slug) = LOWER(${base}) AND id != ${excludePostId} LIMIT 1;`
    : await sql`SELECT id FROM "BlogPost" WHERE LOWER(slug) = LOWER(${base}) LIMIT 1;`;

  if (!existing || existing.length === 0) {
    return base;
  }

  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base}-${suffix}`;
}

async function validateCategoryId(sql: any, categoryId: string | null): Promise<string | null> {
  if (!categoryId) return null;
  const rows = await sql`SELECT id FROM "BlogCategory" WHERE id = ${categoryId} LIMIT 1;`;
  return rows && rows.length > 0 ? categoryId : null;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const targetId = searchParams.get("id");
    const targetSlug = searchParams.get("slug");
    const sql = getUsersSql();

    // 1. Direct Lakebase Neon database query (highest priority & reliability)
    if (sql) {
      try {
        if (targetId || targetSlug) {
          const cleanTarget = (targetId || targetSlug || "").trim();
          const rows = await sql`
            SELECT p.id, p.title, p.slug, p.excerpt, p.content, p.cover_image, p.category_id, p.tags, p.status,
                   p.author_id, p.author_name, p.author_role, p.author_avatar, p.author_bio,
                   p.published_at, p.created_at, p.updated_at,
                   p.meta_title, p.meta_description, p.canonical_url, p.og_image, p.view_count,
                   c.name as category
            FROM "BlogPost" p
            LEFT JOIN "BlogCategory" c ON p.category_id = c.id
            WHERE p.id = ${cleanTarget} 
               OR p.slug = ${cleanTarget}
               OR LOWER(p.slug) = LOWER(${cleanTarget})
               OR LOWER(p.id) = LOWER(${cleanTarget})
            LIMIT 1;
          `;

          if (rows && rows.length > 0) {
            const dbPost = rows[0];
            return NextResponse.json({
              ...dbPost,
              category: dbPost.category || "Commerce & AI",
              author_name: dbPost.author_name || "Ofia Editorial Team",
              author_role: dbPost.author_role || "Author",
              author_avatar: dbPost.author_avatar || "",
              author_bio: dbPost.author_bio || "",
              author: {
                full_name: dbPost.author_name || "Ofia Editorial Team",
                role: dbPost.author_role || "Author",
                avatar: dbPost.author_avatar || "",
                bio: dbPost.author_bio || "",
              },
              meta_title: dbPost.meta_title || "",
              meta_description: dbPost.meta_description || "",
              canonical_url: dbPost.canonical_url || "",
              og_image: dbPost.og_image || "",
              view_count: Number(dbPost.view_count || 0),
            });
          }
        } else {
          // List query
          const dbRows = await sql`
            SELECT p.id, p.title, p.slug, p.excerpt, p.content, p.cover_image, p.category_id, p.tags, p.status,
                   p.author_id, p.author_name, p.author_role, p.author_avatar, p.author_bio,
                   p.published_at, p.created_at, p.updated_at,
                   p.meta_title, p.meta_description, p.canonical_url, p.og_image, p.view_count,
                   c.name as category
            FROM "BlogPost" p
            LEFT JOIN "BlogCategory" c ON p.category_id = c.id
            ORDER BY COALESCE(p.published_at, p.created_at) DESC;
          `;

          if (dbRows && dbRows.length > 0) {
            const formatted = dbRows.map((r: any) => ({
              ...r,
              category: r.category || "Commerce & AI",
              author_name: r.author_name || "Ofia Editorial Team",
              author_role: r.author_role || "Author",
              author_avatar: r.author_avatar || "",
              author_bio: r.author_bio || "",
              author: {
                full_name: r.author_name || "Ofia Editorial Team",
                role: r.author_role || "Author",
                avatar: r.author_avatar || "",
                bio: r.author_bio || "",
              },
              meta_title: r.meta_title || "",
              meta_description: r.meta_description || "",
              canonical_url: r.canonical_url || "",
              og_image: r.og_image || "",
              view_count: Number(r.view_count || 0),
            }));
            return NextResponse.json(formatted);
          }
        }
      } catch (dbErr) {
        console.warn("[Blog Posts API] Database query error:", dbErr);
      }
    }

    // 2. Microservice fallback if database has no rows or is unavailable
    let microserviceData: any = null;
    if (USER_BASE) {
      try {
        const { search } = new URL(request.url);
        const res = await fetch(`${USER_BASE}/cms/blog/posts${search}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        if (res.ok) {
          microserviceData = await res.json().catch(() => null);
        }
      } catch (microErr) {
        // Expected when microservice is cold or spun down
      }
    }

    if (microserviceData) {
      return NextResponse.json(microserviceData);
    }

    if (targetId || targetSlug) {
      return NextResponse.json({ error: "Post not found" }, { status: 404 });
    }
    return NextResponse.json([]);
  } catch (err: any) {
    return NextResponse.json(
      { error: "Error fetching blog posts: " + err.message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    let body: any = {};
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const cleanTitle = (body.title || "").trim();
    if (!cleanTitle) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }

    const sql = getUsersSql();
    if (sql) {
      await ensureBlogPostSchema(sql);
    }

    // 1. Forward to microservice (non-blocking)
    let createdPost: any = null;
    if (USER_BASE) {
      try {
        const res = await fetch(`${USER_BASE}/cms/blog/posts`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: rawBody,
          signal: AbortSignal.timeout(4000),
        });
        if (res.ok) {
          const parsed = await res.json().catch(() => null);
          if (parsed && !parsed.error) {
            createdPost = parsed;
          }
        }
      } catch (microErr) {
        console.warn("[Blog Posts API] Microservice POST note:", microErr);
      }
    }

    const postId = createdPost?.id || body.id || `post_${Date.now()}`;
    const rawSlug = (createdPost?.slug || body.slug || "").trim() || `post-${Date.now()}`;
    const cleanExcerpt = (body.excerpt || "").trim();
    const cleanContent = body.content || "";
    const cleanCoverImage = (body.cover_image || "").trim();
    const rawCategoryId = body.category_id ? String(body.category_id).trim() : null;
    const cleanTags = body.tags || "";
    const cleanStatus = String(body.status || "DRAFT").toUpperCase() === "PUBLISHED" ? "PUBLISHED" : "DRAFT";
    const cleanAuthorId = body.author_id || "admin";
    const cleanAuthorName = (body.author_name || body.author?.full_name || "Ofia Editorial Team").trim();
    const cleanAuthorRole = (body.author_role || body.author?.role || "Author").trim();
    const cleanAuthorAvatar = (body.author_avatar || body.author?.avatar || "").trim();
    const cleanAuthorBio = (body.author_bio || body.author?.bio || "").trim();
    const cleanMetaTitle = (body.meta_title !== undefined && body.meta_title !== null ? String(body.meta_title) : "").trim();
    const cleanMetaDesc = (body.meta_description !== undefined && body.meta_description !== null ? String(body.meta_description) : "").trim();
    const cleanCanonical = (body.canonical_url !== undefined && body.canonical_url !== null ? String(body.canonical_url) : "").trim();
    const cleanOgImg = (body.og_image !== undefined && body.og_image !== null ? String(body.og_image) : "").trim();
    const publishedAt = cleanStatus === "PUBLISHED" ? (body.published_at || new Date().toISOString()) : null;

    // 2. Direct persistence into Central Users DB (UPSERT so it never fails even if microservice was asleep)
    if (sql) {
      const cleanSlug = await resolveUniqueSlug(sql, rawSlug, postId);
      const cleanCategoryId = await validateCategoryId(sql, rawCategoryId);

      const savedRows = await sql`
        INSERT INTO "BlogPost" (
          id, title, slug, excerpt, content, cover_image, category_id, tags, status,
          author_id, author_name, author_role, author_avatar, author_bio,
          published_at, created_at, updated_at,
          meta_title, meta_description, canonical_url, og_image, view_count
        )
        VALUES (
          ${postId},
          ${cleanTitle},
          ${cleanSlug},
          ${cleanExcerpt},
          ${cleanContent},
          ${cleanCoverImage || null},
          ${cleanCategoryId},
          ${cleanTags},
          ${cleanStatus},
          ${cleanAuthorId},
          ${cleanAuthorName},
          ${cleanAuthorRole},
          ${cleanAuthorAvatar},
          ${cleanAuthorBio},
          ${publishedAt},
          NOW(),
          NOW(),
          ${cleanMetaTitle},
          ${cleanMetaDesc},
          ${cleanCanonical},
          ${cleanOgImg},
          0
        )
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          slug = EXCLUDED.slug,
          excerpt = EXCLUDED.excerpt,
          content = EXCLUDED.content,
          cover_image = EXCLUDED.cover_image,
          category_id = EXCLUDED.category_id,
          tags = EXCLUDED.tags,
          status = EXCLUDED.status,
          author_name = EXCLUDED.author_name,
          author_role = EXCLUDED.author_role,
          author_avatar = EXCLUDED.author_avatar,
          author_bio = EXCLUDED.author_bio,
          meta_title = EXCLUDED.meta_title,
          meta_description = EXCLUDED.meta_description,
          canonical_url = EXCLUDED.canonical_url,
          og_image = EXCLUDED.og_image,
          published_at = COALESCE("BlogPost".published_at, EXCLUDED.published_at),
          updated_at = NOW()
        RETURNING *;
      `;

      if (savedRows && savedRows.length > 0) {
        return NextResponse.json(formatDbPost(savedRows[0]));
      }
      return NextResponse.json({ error: "Blog post was not persisted" }, { status: 500 });
    }

    if (!createdPost) {
      return NextResponse.json(
        { error: "Unable to persist blog post: database is not configured and user service is unavailable" },
        { status: 503 }
      );
    }

    return NextResponse.json(createdPost);
  } catch (err: any) {
    console.error("[Blog Posts API] POST error:", err);
    return NextResponse.json(
      { error: "Failed to create blog post: " + err.message },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const rawBody = await request.text();
    let body: any = {};
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const targetId = body.id;
    if (!targetId) {
      return NextResponse.json({ error: "Post ID is required for PUT update" }, { status: 400 });
    }

    const sql = getUsersSql();
    if (sql) {
      await ensureBlogPostSchema(sql);
    }

    // 1. Forward to microservice (non-blocking)
    let microserviceRes: any = null;
    if (USER_BASE) {
      try {
        const res = await fetch(`${USER_BASE}/cms/blog/posts`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: rawBody,
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const parsed = await res.json().catch(() => null);
          if (parsed && !parsed.error) {
            microserviceRes = parsed;
          }
        }
      } catch (microErr) {
        console.warn("[Blog Posts API] Microservice PUT note:", microErr);
      }
    }

    // 2. Direct persistence into Central Users DB
    const hasMetaTitle = body.meta_title !== undefined;
    const hasMetaDesc = body.meta_description !== undefined;
    const hasCanonical = body.canonical_url !== undefined;
    const hasOgImg = body.og_image !== undefined;
    const hasTitle = body.title !== undefined;
    const hasExcerpt = body.excerpt !== undefined;
    const hasContent = body.content !== undefined;
    const hasCoverImage = body.cover_image !== undefined;
    const hasCategoryId = body.category_id !== undefined;
    const hasTags = body.tags !== undefined;
    const hasStatus = body.status !== undefined;
    const hasSlug = body.slug !== undefined && String(body.slug).trim() !== "";
    const hasAuthorName = body.author_name !== undefined || body.author?.full_name !== undefined;
    const hasAuthorRole = body.author_role !== undefined || body.author?.role !== undefined;
    const hasAuthorAvatar = body.author_avatar !== undefined || body.author?.avatar !== undefined;
    const hasAuthorBio = body.author_bio !== undefined || body.author?.bio !== undefined;

    const cleanMetaTitle = (hasMetaTitle && body.meta_title !== null ? String(body.meta_title) : "").trim();
    const cleanMetaDesc = (hasMetaDesc && body.meta_description !== null ? String(body.meta_description) : "").trim();
    const cleanCanonical = (hasCanonical && body.canonical_url !== null ? String(body.canonical_url) : "").trim();
    const cleanOgImg = (hasOgImg && body.og_image !== null ? String(body.og_image) : "").trim();
    const cleanTitle = (body.title || "").trim();
    const cleanExcerpt = (body.excerpt || "").trim();
    const cleanContent = body.content ?? "";
    const cleanCoverImage = (body.cover_image || "").trim();
    const rawCategoryId = body.category_id ? String(body.category_id).trim() : null;
    const cleanTags = body.tags ?? "";
    const cleanStatus = hasStatus
      ? (String(body.status).toUpperCase() === "PUBLISHED" ? "PUBLISHED" : "DRAFT")
      : null;
    const rawSlug = hasSlug ? String(body.slug).trim() : null;
    const cleanAuthorName = (body.author_name !== undefined ? body.author_name : (body.author?.full_name ?? "")).trim();
    const cleanAuthorRole = (body.author_role !== undefined ? body.author_role : (body.author?.role ?? "")).trim();
    const cleanAuthorAvatar = (body.author_avatar !== undefined ? body.author_avatar : (body.author?.avatar ?? "")).trim();
    const cleanAuthorBio = (body.author_bio !== undefined ? body.author_bio : (body.author?.bio ?? "")).trim();

    let savedRow: any = null;
    if (sql) {
      const cleanSlug = rawSlug ? await resolveUniqueSlug(sql, rawSlug, targetId) : null;
      const cleanCategoryId = hasCategoryId ? await validateCategoryId(sql, rawCategoryId) : null;

      const updatedRows = await sql`
        UPDATE "BlogPost"
        SET
          meta_title = CASE WHEN ${hasMetaTitle} THEN ${cleanMetaTitle} ELSE meta_title END,
          meta_description = CASE WHEN ${hasMetaDesc} THEN ${cleanMetaDesc} ELSE meta_description END,
          canonical_url = CASE WHEN ${hasCanonical} THEN ${cleanCanonical} ELSE canonical_url END,
          og_image = CASE WHEN ${hasOgImg} THEN ${cleanOgImg} ELSE og_image END,
          title = CASE WHEN ${hasTitle && cleanTitle !== ""} THEN ${cleanTitle} ELSE title END,
          excerpt = CASE WHEN ${hasExcerpt} THEN ${cleanExcerpt} ELSE excerpt END,
          content = CASE WHEN ${hasContent} THEN ${cleanContent} ELSE content END,
          cover_image = CASE WHEN ${hasCoverImage} THEN ${cleanCoverImage || null} ELSE cover_image END,
          category_id = CASE WHEN ${hasCategoryId} THEN ${cleanCategoryId} ELSE category_id END,
          tags = CASE WHEN ${hasTags} THEN ${cleanTags} ELSE tags END,
          status = CASE WHEN ${hasStatus} THEN ${cleanStatus} ELSE status END,
          slug = CASE WHEN ${cleanSlug !== null} THEN ${cleanSlug} ELSE slug END,
          author_name = CASE WHEN ${hasAuthorName} THEN ${cleanAuthorName} ELSE author_name END,
          author_role = CASE WHEN ${hasAuthorRole} THEN ${cleanAuthorRole} ELSE author_role END,
          author_avatar = CASE WHEN ${hasAuthorAvatar} THEN ${cleanAuthorAvatar} ELSE author_avatar END,
          author_bio = CASE WHEN ${hasAuthorBio} THEN ${cleanAuthorBio} ELSE author_bio END,
          published_at = CASE
            WHEN ${cleanStatus === "PUBLISHED"} THEN COALESCE(published_at, NOW())
            ELSE published_at
          END,
          updated_at = NOW()
        WHERE id = ${targetId}
        RETURNING *;
      `;

      if (updatedRows && updatedRows.length > 0) {
        savedRow = updatedRows[0];
      } else if (cleanTitle) {
        // Fallback upsert if the post ID does not yet exist in BlogPost
        const fallbackSlug = await resolveUniqueSlug(sql, rawSlug || `post-${Date.now()}`, targetId);
        const insertedRows = await sql`
          INSERT INTO "BlogPost" (
            id, title, slug, excerpt, content, cover_image, category_id, tags, status,
            author_id, author_name, author_role, author_avatar, author_bio,
            published_at, created_at, updated_at,
            meta_title, meta_description, canonical_url, og_image, view_count
          )
          VALUES (
            ${targetId},
            ${cleanTitle},
            ${fallbackSlug},
            ${cleanExcerpt},
            ${cleanContent},
            ${cleanCoverImage || null},
            ${cleanCategoryId},
            ${cleanTags},
            ${cleanStatus || "DRAFT"},
            ${body.author_id || "admin"},
            ${cleanAuthorName || "Ofia Editorial Team"},
            ${cleanAuthorRole || "Author"},
            ${cleanAuthorAvatar},
            ${cleanAuthorBio},
            ${cleanStatus === "PUBLISHED" ? new Date().toISOString() : null},
            NOW(),
            NOW(),
            ${cleanMetaTitle},
            ${cleanMetaDesc},
            ${cleanCanonical},
            ${cleanOgImg},
            0
          )
          ON CONFLICT (id) DO UPDATE SET
            title = EXCLUDED.title,
            slug = EXCLUDED.slug,
            status = EXCLUDED.status,
            updated_at = NOW()
          RETURNING *;
        `;
        if (insertedRows && insertedRows.length > 0) {
          savedRow = insertedRows[0];
        }
      } else {
        return NextResponse.json({ error: "Blog post not found" }, { status: 404 });
      }
    }

    // 3. Also update master DB if exists
    const masterSql = getMasterSql();
    if (masterSql && process.env.DATABASE_URL !== process.env.USERS_DATABASE_URL) {
      try {
        await masterSql`
          UPDATE blog_posts
          SET
            meta_title = ${cleanMetaTitle},
            meta_description = ${cleanMetaDesc},
            canonical_url = ${cleanCanonical},
            og_image = ${cleanOgImg},
            cover_image = CASE WHEN ${hasCoverImage} THEN ${cleanCoverImage || null} ELSE cover_image END,
            updated_at = NOW()
          WHERE id = ${targetId} OR slug = ${rawSlug || ""};
        `.catch(() => null);
      } catch {}
    }

    if (savedRow) {
      return NextResponse.json(formatDbPost(savedRow));
    }

    if (!microserviceRes) {
      return NextResponse.json(
        { error: "Unable to update blog post: database is not configured and user service is unavailable" },
        { status: 503 }
      );
    }

    return NextResponse.json(microserviceRes);
  } catch (err: any) {
    console.error("[Blog Posts API] PUT error:", err);
    return NextResponse.json(
      { error: "Failed to update blog post: " + err.message },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "Post ID required" }, { status: 400 });

    if (USER_BASE) {
      try {
        await fetch(`${USER_BASE}/cms/blog/posts?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
          signal: AbortSignal.timeout(8000),
        });
      } catch {}
    }

    const sql = getUsersSql();
    if (sql) {
      try {
        await sql`
          DELETE FROM "BlogPost" WHERE id = ${id};
        `;
      } catch {}
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: "Failed to delete post: " + err.message },
      { status: 500 }
    );
  }
}
