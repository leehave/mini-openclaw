import type { AgentTool, SkillManifest } from "@mini-openclaw/plugin-sdk";
export declare function isTrustedSkillBin(resolvedPath: string): boolean;
export type LoadedSkill = {
    manifest: SkillManifest;
    dir: string;
    tool: AgentTool;
};
export declare function loadSkills(skillsDir?: string): LoadedSkill[];
export declare function loadSkillsAsTools(skillsDir?: string): AgentTool[];
//# sourceMappingURL=loader.d.ts.map