import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getUserFromToken } from "@/lib/getUser";
import User from "@/models/User";
import WatchlistShare from "@/models/WatchlistShare";
import { createWatchlistShareToken, watchlistShareHeaders } from "@/lib/watchlist-share.mjs";

const json = (body, status = 200) => NextResponse.json(body, { status, headers: watchlistShareHeaders });

async function owner(req) {
  const identity = getUserFromToken(req);
  if (!identity?.id) return null;
  await connectDB();
  return User.exists({ _id: identity.id });
}

export async function GET(req) {
  try {
    const user = await owner(req);
    if (!user) return json({ success: false, message: "Unauthorized" }, 401);
    const share = await WatchlistShare.findOne({ ownerId: user._id }).select("token -_id").lean();
    return json({ success: true, token: share?.token || null });
  } catch { return json({ success: false, message: "Unable to load sharing settings." }, 500); }
}

export async function POST(req) {
  try {
    const user = await owner(req);
    if (!user) return json({ success: false, message: "Unauthorized" }, 401);
    await WatchlistShare.init();
    let share;
    try {
      share = await WatchlistShare.findOneAndUpdate(
        { ownerId: user._id },
        { $setOnInsert: { token: createWatchlistShareToken() } },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).select("token -_id").lean();
    } catch (error) {
      if (error?.code !== 11000) throw error;
      share = await WatchlistShare.findOne({ ownerId: user._id }).select("token -_id").lean();
      if (!share) throw error;
    }
    return json({ success: true, token: share.token });
  } catch { return json({ success: false, message: "Unable to create sharing link." }, 500); }
}

export async function DELETE(req) {
  try {
    const user = await owner(req);
    if (!user) return json({ success: false, message: "Unauthorized" }, 401);
    await WatchlistShare.deleteOne({ ownerId: user._id });
    return json({ success: true, token: null });
  } catch { return json({ success: false, message: "Unable to disable sharing." }, 500); }
}
