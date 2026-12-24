import { clearSessionCookie } from "@/lib/server/auth";

export async function POST() {
  try {
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[studio/logout] Failed:", error);
    return Response.json(
      { error: "Could not sign out. Please try again." },
      { status: 500 },
    );
  }
}
