#!/usr/bin/env node
import { config } from "dotenv";
import { buildCli } from "./commands.js";
// 加载 .env 文件
config();
const program = buildCli();
program.parse(process.argv);
//# sourceMappingURL=bin.js.map