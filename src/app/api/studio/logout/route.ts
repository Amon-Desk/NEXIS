import { clearSessionCookie } from "@/lib/server/auth";

export async function POST() {
  try {
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[studio/logout] Failed:", error);
    return Response.json(
      { error: "Không đăng xuất được. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
