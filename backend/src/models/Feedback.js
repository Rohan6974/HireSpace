import mongoose from "mongoose";

const feedbackSchema = new mongoose.Schema(
  {
    session: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Session",
      required: true,
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    participant: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    rating: {
      type: Number,
      min: 1,
      max: 5,
      required: true,
    },
    recommendation: {
      type: String,
      enum: ["strong_hire", "hire", "maybe", "no_hire"],
      default: "hire",
    },
    technicalScore: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    communicationScore: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    problemSolvingScore: {
      type: Number,
      min: 1,
      max: 5,
      default: 3,
    },
    strengths: {
      type: String,
      trim: true,
      default: "",
    },
    improvements: {
      type: String,
      trim: true,
      default: "",
    },
    comments: {
      type: String,
      trim: true,
      required: true,
    },
  },
  { timestamps: true }
);

feedbackSchema.index({ session: 1, participant: 1 }, { unique: true });

const Feedback = mongoose.model("Feedback", feedbackSchema);

export default Feedback;
