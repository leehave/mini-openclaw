#!/usr/bin/env node
import { buildCli } from "./commands.js";

const program = buildCli();
program.parse(process.argv);
