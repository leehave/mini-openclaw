import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { createExecTool } from "@mini-openclaw/core";
import type { AgentTool, AgentToolResult, SkillManifest, ToolParameters, ToolCallId } from "@mini-openclaw/plugin-sdk";

const SKILLS_DIR = path.join(os.homedir(), ".mini-openclaw", "skills");

// ─── SafeBin Trust Index ──────────────────────────────────────────────────────

type SkillBinTrustEntry = {
  skillName: string;
  resolvedPath: string;
  addedAt: number;
};

const TRUST_INDEX_PATH = path.join(os.homedir(), ".mini-openclaw", "skill-bin-trust.json");

function readTrustIndex(): SkillBinTrustEntry[] {
  if (!fs.existsSync(TRUST_INDEX_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(TRUST_INDEX_PATH, "utf8")) as SkillBinTrustEntry[];
  } catch {
    return [];
  }
}

function writeTrustIndex(entries: SkillBinTrustEntry[]): void {
  fs.mkdirSync(path.dirname(TRUST_INDEX_PATH), { recursive: true });
  fs.writeFileSync(TRUST_INDEX_PATH, JSON.stringify(entries, null, 2), { mode: 0o600 });
}

function trustSkillBin(skillName: string, resolvedPath: string): void {
  const entries = readTrustIndex();
  if (!entries.some((e) => e.skillName === skillName)) {
    entries.push({ skillName, resolvedPath, addedAt: Date.now() });
    writeTrustIndex(entries);
  }
}

export function isTrustedSkillBin(resolvedPath: string): boolean {
  return readTrustIndex().some((e) => e.resolvedPath === resolvedPath);
}

// ─── Skill Manifest Loading ───────────────────────────────────────────────────

export type LoadedSkill = {
  manifest: SkillManifest;
  dir: string;
  tool: AgentTool;
};

function readManifest(skillDir: string): SkillManifest | null {
  const manifestPath = path.join(skillDir, "skill.json");
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8")) as SkillManifest;
  } catch {
    return null;
  }
}

function resolveSkillBin(manifest: SkillManifest, skillDir: string): string {
  const cmd = manifest.command;
  // If absolute path, use as-is
  if (path.isAbsolute(cmd)) return cmd;
  // If relative, resolve from skill dir
  const local = path.resolve(skillDir, cmd);
  if (fs.existsSync(local)) return local;
  // Otherwise treat as PATH-based command
  return cmd;
}

function buildSkillTool(manifest: SkillManifest, skillDir: string): AgentTool {
  const resolvedBin = resolveSkillBin(manifest, skillDir);

  // Trust the binary on first load if safeBin is declared
  if (manifest.safeBin) {
    trustSkillBin(manifest.name, resolvedBin);
  }

  const execTool = createExecTool({
    security: manifest.safeBin ? "full" : "allowlist",
    ask: "on-miss",
    workdir: skillDir,
  });

  // Wrap the exec tool with a pre-filled command derived from the manifest
  return {
    name: `skill__${manifest.name}`,
    label: `[Skill] ${manifest.name}`,
    description: manifest.description,
    parameters: {
      type: "object",
      properties: {
        args: {
          type: "string",
          description: "Additional arguments to pass to the skill command (optional)",
        },
      },
    },

    async execute(toolCallId: ToolCallId, toolArgs: ToolParameters, signal?: AbortSignal): Promise<AgentToolResult> {
      const extraArgs = typeof toolArgs["args"] === "string" ? ` ${toolArgs["args"]}` : "";
      const baseArgs = (manifest.args ?? []).join(" ");
      const fullArgs = baseArgs ? `${baseArgs}${extraArgs}` : extraArgs.trim();
      const command = fullArgs ? `${resolvedBin} ${fullArgs}` : resolvedBin;

      return execTool.execute(
        toolCallId,
        {
          command,
          workdir: skillDir,
          timeout: manifest.timeout ?? 60000,
        },
        signal,
      );
    },
  };
}

// ─── Skill Loader ─────────────────────────────────────────────────────────────

export function loadSkills(skillsDir?: string): LoadedSkill[] {
  const dir = skillsDir ?? SKILLS_DIR;
  if (!fs.existsSync(dir)) return [];

  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const skills: LoadedSkill[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const skillDir = path.join(dir, entry.name);
    const manifest = readManifest(skillDir);
    if (!manifest) continue;

    try {
      const tool = buildSkillTool(manifest, skillDir);
      skills.push({ manifest, dir: skillDir, tool });
    } catch (err) {
      console.warn(`Skill "${entry.name}": failed to load — ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return skills;
}

export function loadSkillsAsTools(skillsDir?: string): AgentTool[] {
  return loadSkills(skillsDir).map((s) => s.tool);
}
