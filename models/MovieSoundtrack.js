import mongoose from "mongoose";

const TrackSchema = new mongoose.Schema(
  {
    trackNumber: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    artists: [{ type: String, trim: true }],
    durationMs: { type: Number, default: 0 },
    previewUrl: { type: String, default: null },
    appleTrackId: { type: String, default: null },
    explicit: { type: Boolean, default: false },
  },
  { _id: false }
);

const AlbumSchema = new mongoose.Schema(
  {
    albumId: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    albumType: {
      type: String,
      enum: ["score", "soundtrack", "compilation", "single", "unknown"],
      default: "soundtrack",
    },
    coverUrl: { type: String, default: null },
    releaseDate: { type: String, default: null },
    recordLabel: { type: String, default: null },
    totalTracks: { type: Number, default: 0 },
    composers: [
      {
        name: { type: String, required: true },
        tmdbPersonId: { type: Number, default: null },
      },
    ],
    streamingUrls: {
      appleMusic: { type: String, default: null },
      youtube: { type: String, default: null },
    },
    tracks: [TrackSchema],
  },
  { _id: false }
);

const MovieSoundtrackSchema = new mongoose.Schema(
  {
    movieId: { type: Number, required: true, unique: true, index: true },
    movieTitle: { type: String, required: true },
    mediaType: { type: String, enum: ["movie", "tv"], default: "movie" },
    releaseYear: { type: String, default: null },
    source: {
      type: String,
      enum: ["itunes", "manual", "tmdb-credits"],
      default: "itunes",
    },
    albums: [AlbumSchema],
    isManuallyCurated: { type: Boolean, default: false },
    lastFetchedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

MovieSoundtrackSchema.index({ lastFetchedAt: 1 });

export default mongoose.models.MovieSoundtrack ||
  mongoose.model("MovieSoundtrack", MovieSoundtrackSchema);
