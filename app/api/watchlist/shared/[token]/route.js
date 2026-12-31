import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import WatchlistShare from "@/models/WatchlistShare";
import { isWatchlistShareToken, sharedWatchlistPayload, watchlistShareHeaders } from "@/lib/watchlist-share.mjs";

const json = (body, status = 200) => NextResponse.json(body, { status, headers: watchlistShareHeaders });
const unavailable = () => json({ success: false, message: "This watchlist link is unavailable or has been revoked." }, 404);

export async function GET(req, { params }) {
  try {
    const { token } = await params;
    if (!isWatchlistShareToken(token)) return unavailable();
    await connectDB();
    const share = await WatchlistShare.findOne({ token }).select("ownerId -_id").lean();
    if (!share) return unavailable();
    const user = await User.findById(share.ownerId).select("watchlist -_id").lean();
    if (!user) return unavailable();
    return json({ success: true, ...sharedWatchlistPayload(user.watchlist) });
  } catch { return json({ success: false, message: "Unable to load watchlist." }, 500); }
}
