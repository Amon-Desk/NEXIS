import { clearSessionCookie } from "@/lib/server/auth";

export async function POST() {
  try {
    await clearSessionCookie();
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[studio/logout] Failed:", error);
    return Response.json(
      { error: "Không thể đăng xuất. Vui lòng thử lại." },
      { status: 500 },
    );
  }
}
