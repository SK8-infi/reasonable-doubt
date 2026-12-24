#!/usr/bin/env node
import { main } from '../src/cli.js';

// "doubt ... | head" closes the pipe before everything is written. The exit code still counts.
process.stdout.on('error', (e) => {
  if (!['EPIPE', 'EOF'].includes(e.code)) throw e;
});
process.exitCode = await main(process.argv.slice(2));
