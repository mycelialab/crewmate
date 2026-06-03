import { and, eq, inArray } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { botSkills, skills } from "@/lib/db/schema";
import { getSkillDefinition, listBuiltinSkills } from "@/lib/skills/registry";
import { z } from "zod";

type DbClient = Pick<NonNullable<ReturnType<typeof getDb>>, "insert" | "select" | "update">;

export async function ensureBuiltinSkillsForBot(botId: string, dbClient?: DbClient) {
  const db = dbClient ?? getDb();

  if (!db) {
    return [];
  }

  const builtin = listBuiltinSkills();

  for (const skill of builtin) {
    const [skillRecord] = await db
      .insert(skills)
      .values({
        key: skill.key,
        label: skill.label,
        description: skill.description,
        category: skill.category,
        origin: skill.origin,
        outputMode: skill.outputMode,
        inputSchema: z.toJSONSchema(skill.inputSchema),
        configSchema: z.toJSONSchema(skill.configSchema),
        status: skill.status,
      })
      .onConflictDoUpdate({
        target: skills.key,
        set: {
          label: skill.label,
          description: skill.description,
          category: skill.category,
          origin: skill.origin,
          outputMode: skill.outputMode,
          inputSchema: z.toJSONSchema(skill.inputSchema),
          configSchema: z.toJSONSchema(skill.configSchema),
          status: skill.status,
          updatedAt: new Date(),
        },
      })
      .returning();

    await db
      .insert(botSkills)
      .values({
        botId,
        skillId: skillRecord.id,
        isEnabled: true,
      })
      .onConflictDoNothing();
  }

  return listEnabledSkillsForBot(botId);
}

export async function listEnabledSkillsForBot(botId: string, dbClient?: DbClient) {
  const db = dbClient ?? getDb();

  if (!db) {
    return [];
  }

  const rows = await db
    .select({
      id: skills.id,
      key: skills.key,
      label: skills.label,
      description: skills.description,
      category: skills.category,
      outputMode: skills.outputMode,
      config: botSkills.config,
      sortOrder: botSkills.sortOrder,
    })
    .from(botSkills)
    .innerJoin(skills, eq(botSkills.skillId, skills.id))
    .where(and(eq(botSkills.botId, botId), eq(botSkills.isEnabled, true), eq(skills.status, "active")))
    .orderBy(botSkills.sortOrder, skills.label);

  return rows
    .map((row) => {
      const definition = getSkillDefinition(row.key);

      if (!definition) {
        return null;
      }

      return {
        ...row,
        definition,
      };
    })
    .filter((row) => row !== null);
}

export async function listBotSkills(botId: string, dbClient?: DbClient) {
  const db = dbClient ?? getDb();

  if (!db) {
    return [];
  }

  const rows = await db
    .select({
      id: skills.id,
      key: skills.key,
      label: skills.label,
      description: skills.description,
      category: skills.category,
      outputMode: skills.outputMode,
      isEnabled: botSkills.isEnabled,
      config: botSkills.config,
      sortOrder: botSkills.sortOrder,
    })
    .from(botSkills)
    .innerJoin(skills, eq(botSkills.skillId, skills.id))
    .where(and(eq(botSkills.botId, botId), eq(skills.status, "active")))
    .orderBy(botSkills.sortOrder, skills.label);

  return rows
    .map((row) => {
      const definition = getSkillDefinition(row.key);

      if (!definition) {
        return null;
      }

      return {
        ...row,
        definition,
      };
    })
    .filter((row) => row !== null);
}

export async function listEnabledSkillsForBots(botIds: string[], dbClient?: DbClient) {
  const db = dbClient ?? getDb();

  if (!db || !botIds.length) {
    return [];
  }

  return db
    .select({
      botId: botSkills.botId,
      key: skills.key,
      label: skills.label,
      description: skills.description,
    })
    .from(botSkills)
    .innerJoin(skills, eq(botSkills.skillId, skills.id))
    .where(and(inArray(botSkills.botId, botIds), eq(botSkills.isEnabled, true), eq(skills.status, "active")))
    .orderBy(botSkills.sortOrder, skills.label);
}

export async function setBotSkillEnabled(
  input: { botId: string; skillKey: string; isEnabled: boolean },
  dbClient?: DbClient,
) {
  const db = dbClient ?? getDb();

  if (!db) {
    return null;
  }

  const [updated] = await db
    .update(botSkills)
    .set({
      isEnabled: input.isEnabled,
      updatedAt: new Date(),
    })
    .from(skills)
    .where(and(eq(botSkills.botId, input.botId), eq(botSkills.skillId, skills.id), eq(skills.key, input.skillKey)))
    .returning({
      botId: botSkills.botId,
      skillId: botSkills.skillId,
      isEnabled: botSkills.isEnabled,
    });

  return updated ?? null;
}
