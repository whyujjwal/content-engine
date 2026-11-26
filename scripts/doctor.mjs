#!/usr/bin/env node
// npm run doctor: check everything the engine needs. Exit 1 on a hard failure.
import { runDoctor, formatDoctor } from '../engine/doctor.mjs';

const rows = await runDoctor();
console.log(formatDoctor(rows));
process.exit(rows.some((r) => r.status === 'fail') ? 1 : 0);
