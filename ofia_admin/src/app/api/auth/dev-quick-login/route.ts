import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  SEEDED_SUPER_ADMINS,
  signSuperAdminJWT,
  type AdminRole,
  type SuperAdminUser,
} from "@/lib/jwt-auth";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV !== "development") {
    return NextResponse.json(
      { error: "Dev quick login is only available in development" },
      { status: 403 }
    );
  }

  let body: { role?: AdminRole; email?: string } = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const cleanEmail = body.email?.trim().toLowerCase();
  const matched = cleanEmail
    ? SEEDED_SUPER_ADMINS.find((u) => u.email.toLowerCase() === cleanEmail)
    : body.role
      ? SEEDED_SUPER_ADMINS.find((u) => u.role === body.role)
      : SEEDED_SUPER_ADMINS.find((u) => u.role === "SUPER_ADMIN");

  if (!matched) {
    return NextResponse.json(
      { error: "Operator profile not found" },
      { status: 404 }
    );
  }

  const safeUser: SuperAdminUser = {
    id: matched.id,
    name: matched.name,
    email: matched.email,
    role: matched.role,
    scope: matched.scope,
    department: matched.department,
    avatar: matched.avatar,
  };

  const token = await signSuperAdminJWT(safeUser);

  const response = NextResponse.json({
    success: true,
    token,
    user: safeUser,
    message: "Dev quick login authenticated",
  });

  response.cookies.set(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: false, // dev-only endpoint
    sameSite: "lax",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });

  return response;
}
