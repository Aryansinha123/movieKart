import mongoose from "mongoose";

const WatchlistShareSchema = new mongoose.Schema({
  ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
  token: { type: String, required: true, unique: true },
}, { timestamps: true });

export default mongoose.models.WatchlistShare || mongoose.model("WatchlistShare", WatchlistShareSchema);
