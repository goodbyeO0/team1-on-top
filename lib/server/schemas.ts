// Request body schemas from api/openapi.yaml. All strict: unknown properties → 400.
// Free-text business fields accept blank strings here so the domain layer can answer 422 (QA O05).
import { z } from "zod";

const version = z.number().int().min(1);
const longText = z.string().max(2000);

export const SubmitSchema = z.strictObject({
  draftId: z.string().min(1).max(80),
  version,
  reviewConfirmed: z.literal(true),
});
export const CommandSchema = z.strictObject({ version });
export const QuestionSchema = z.strictObject({ version, question: longText });
export const AnswerSchema = z.strictObject({ version, answer: longText });
export const DecideSchema = z.strictObject({ version, outcome: z.enum(["approved", "rejected"]), reason: longText });
export const AssignSchema = z.strictObject({ version, garageId: z.string().min(1).max(80) });
export const EstimateSchema = z.strictObject({
  version,
  amountSen: z.number().int().min(1),
  note: z.string().trim().min(1).max(2000),
});
export const ListQuerySchema = z.strictObject({
  view: z.enum(["open", "all"]).optional(),
  status: z.enum(["submitted", "in_review", "info_requested", "approved", "rejected"]).optional(),
});
