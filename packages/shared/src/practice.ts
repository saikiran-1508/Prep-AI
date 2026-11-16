import { z } from "zod";
import { SenioritySchema } from "./primitives";

export const PracticeConfigSchema = z.object({
  mode: z.enum(["general", "technical", "behavioral", "project", "resume"]),
  role: z.string().trim().min(2).max(100),
  level: SenioritySchema,
  topics: z.array(z.string().trim().min(1).max(80)).max(8).default([]),
  duration_min: z.number().int().min(5).max(45).default(15),
  resume: z.string().max(20000).default(""),
  job_description: z.string().max(12000).default(""),
});
export type PracticeConfig = z.infer<typeof PracticeConfigSchema>;

export const PracticeTurnSchema = z.object({
  id: z.number().int().min(1),
  role: z.enum(["interviewer", "candidate"]),
  text: z.string(),
  topic_index: z.number().int().min(0),
  kind: z.enum([
    "question",
    "followup",
    "clarification",
    "answer",
    "skip",
    "closing",
  ]),
  created_at: z.string(),
});
export type PracticeTurn = z.infer<typeof PracticeTurnSchema>;

export const PracticeFindingSchema = z.object({
  title: z.string().min(1).max(120),
  detail: z.string().min(1).max(1000),
  turn_ids: z.array(z.number().int().min(1)).max(12),
});
export const PracticeDrillSchema = z.object({
  title: z.string().min(1).max(120),
  prompt: z.string().min(1).max(1000),
  guidance: z.string().min(1).max(2000),
});
export const PracticeFeedbackSchema = z.object({
  summary: z.string().min(1).max(2000),
  score: z.number().min(0).max(5).nullable(),
  strengths: z.array(PracticeFindingSchema).max(6),
  gaps: z.array(PracticeFindingSchema).max(6),
  drills: z.array(PracticeDrillSchema).max(6),
});
export type PracticeFeedback = z.infer<typeof PracticeFeedbackSchema>;

export const PracticeSessionSchema = z.object({
  id: z.string(),
  config: PracticeConfigSchema,
  status: z.enum(["active", "complete"]),
  engine: z.enum(["demo", "model"]),
  turns: z.array(PracticeTurnSchema),
  topics: z.array(z.string()),
  topic_index: z.number().int(),
  probe_depth: z.number().int(),
  revision: z.number().int(),
  started_at: z.string(),
  feedback: PracticeFeedbackSchema.nullable(),
  feedback_status: z.enum(["pending", "ready", "unavailable"]),
});
export type PracticeSession = z.infer<typeof PracticeSessionSchema>;

export const PracticeReplySchema = z.object({
  action: z.enum(["answer", "skip", "finish"]),
  text: z.string().trim().max(6000).default(""),
  expected_revision: z.number().int().min(0),
  request_id: z
    .string()
    .min(8)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/),
});

export const PracticeDecisionSchema = z.object({
  action: z.enum(["probe", "clarify", "advance", "finish"]),
  question: z.string().min(1).max(600),
  evidence_turn_ids: z.array(z.number().int().min(1)).max(12),
});
