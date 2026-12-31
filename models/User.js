import mongoose from "mongoose";

const UserSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      unique: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
    },

    password: {
      type: String,
      required: true,
    },

    avatar: {
      type: String,
      default: "",
    },

    bio: {
      type: String,
      default: "Movie enthusiast 🎬",
    },

    watchlist: [
      {
        type: Number,
      },
    ],

    watchedMovies: [
      {
        type: Number,
      },
    ],

    // Track automatic completion separately so undo never clears a manual Watched mark.
    autoWatchedSeries: { type: [Number], default: [] },

    // TV-only cumulative checkpoint keyed by series and season.
    seriesEpisodeProgress: {
      type: Map,
      of: Number,
      default: () => ({}),
    },

    // Private per-season last explicit episode mark, used for home recency.
    seriesLastWatchedAt: { type: Map, of: Date, default: () => ({}) },

    favorites: [
      {
        type: Number,
      },
    ],

    favoriteActors: [
      {
        type: Number,
      },
    ],

    followers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    following: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    preferredLanguages: {
      type: [String],
      default: [], // e.g. ["hi", "en", "te", "ta"]
    },

    notInterested: [
      {
        movieId: { type: Number, required: true },
        title: { type: String, required: true },
        genres: [String],
        createdAt: { type: Date, default: Date.now },
      }
    ],
    recentSearches: [
      {
        query: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
      }
    ],
    notificationPreferences: {
      inAppEnabled: { type: Boolean, default: true },
      pushEnabled: { type: Boolean, default: true },
      tvReleaseMode: {
        type: String,
        enum: ["seasons", "episodes", "both"],
        default: "seasons",
      },
      movieInstallmentsEnabled: { type: Boolean, default: true },
    },
  },
  {
    // Force schema update
    timestamps: true,
  },
);

if (mongoose.models.User) {
  delete mongoose.models.User;
}

export default mongoose.model("User", UserSchema);
