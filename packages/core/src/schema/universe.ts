import { z } from "zod";

export const UnitSchema = z.object({
  index: z.number().int().nonnegative(),
  id: z.string().min(1),
  label: z.string().min(1),
  sourceFile: z.string().min(1),
  charStart: z.number().int().nonnegative(),
  charEnd: z.number().int().nonnegative(),
  tokens: z.number().int().positive(),
});

export type Unit = z.infer<typeof UnitSchema>;

export const StoredUnitSchema = UnitSchema.extend({
  text: z.string().min(1),
});

export type StoredUnit = z.infer<typeof StoredUnitSchema>;

export const CitationSchema = z.object({
  unitId: z.string().min(1),
  quote: z.string().min(1),
});

export type Citation = z.infer<typeof CitationSchema>;

export const BioEntrySchema = z.object({
  unlockUnit: z.number().int().nonnegative(),
  text: z.string().min(1),
});

export const MilestoneSchema = z.object({
  unlockUnit: z.number().int().nonnegative(),
  teaseLabel: z.string().min(1),
  text: z.string().min(1),
  quote: z.string().min(1),
  unitId: z.string().min(1),
});

export type Milestone = z.infer<typeof MilestoneSchema>;

export const StatusEntrySchema = z.object({
  unlockUnit: z.number().int().nonnegative(),
  status: z.enum(["alive", "dead", "missing"]),
});

export const AliasUnlockSchema = z.object({
  alias: z.string().min(1),
  unlockUnit: z.number().int().nonnegative(),
});

export const CharacterSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  aliases: z.array(z.string()).default([]),
  aliasesAtUnit: z.array(AliasUnlockSchema).optional(),
  firstAppearanceUnit: z.number().int().nonnegative(),
  bioAtUnit: z.array(BioEntrySchema),
  statusAtUnit: z.array(StatusEntrySchema),
  milestones: z.array(MilestoneSchema),
});

export type Character = z.infer<typeof CharacterSchema>;

export const FactionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().default(""),
  members: z.array(z.string()),
});

export const EdgeTypeSchema = z.enum(["ally", "rival", "betrayal", "family", "mentor"]);

export const EdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  type: EdgeTypeSchema,
  unlockUnit: z.number().int().nonnegative(),
  description: z.string().min(1),
  quote: z.string().min(1),
  unitId: z.string().min(1),
});

export type Edge = z.infer<typeof EdgeSchema>;

export const MysterySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  question: z.string().min(1),
  openedUnit: z.number().int().nonnegative(),
  resolvedUnit: z.number().int().nonnegative().nullable(),
  quotes: z.array(CitationSchema),
});

export type Mystery = z.infer<typeof MysterySchema>;

export const CallbackSchema = z.object({
  id: z.string().min(1),
  fromUnit: z.number().int().nonnegative(),
  toUnit: z.number().int().nonnegative(),
  note: z.string().min(1),
  quotes: z.array(CitationSchema),
});

export type Callback = z.infer<typeof CallbackSchema>;

export const UniverseDraftSchema = z.object({
  characters: z.array(CharacterSchema),
  factions: z.array(FactionSchema),
  edges: z.array(EdgeSchema),
  mysteries: z.array(MysterySchema),
  callbacks: z.array(CallbackSchema),
});

export type UniverseDraft = z.infer<typeof UniverseDraftSchema>;

export const UniverseMetaSchema = z.object({
  title: z.string().min(1),
  corpusId: z.string().min(1),
  unitCount: z.number().int().positive(),
  corpusHash: z.string().min(1),
  model: z.string().min(1),
  promptVersion: z.string().min(1),
  compilerVersion: z.string().min(1),
  createdAt: z.string().min(1),
});

export type UniverseMeta = z.infer<typeof UniverseMetaSchema>;

export const UniverseSchema = UniverseDraftSchema.extend({
  meta: UniverseMetaSchema,
});

export type Universe = z.infer<typeof UniverseSchema>;

export const CorpusManifestSchema = z.object({
  corpusId: z.string().min(1),
  title: z.string().min(1),
  unitCount: z.number().int().positive(),
  tokens: z.number().int().positive(),
  corpusHash: z.string().min(1),
  createdAt: z.string().min(1),
});

export type CorpusManifest = z.infer<typeof CorpusManifestSchema>;
