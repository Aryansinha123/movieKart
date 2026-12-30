import { NextResponse } from "next/server";
import { initVapid } from "@/lib/pushNotifications";

export async function GET() {
  const publicKey = process.env.VAPID_PUBLIC_KEY || "";
  if (!publicKey || !initVapid()) {
    return NextResponse.json({
      success: false,
      message: "Push notifications are not configured on the server.",
    }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json({ success: true, publicKey }, { headers: { "Cache-Control": "no-store" } });
}
