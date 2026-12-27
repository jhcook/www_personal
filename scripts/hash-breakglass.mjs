#!/usr/bin/env node
// Generates a PBKDF2-SHA256 password hash compatible with Cloudflare Workers Web Crypto
// (100,000 iterations) for BREAK_GLASS_PASSWORD_HASH.

import crypto from 'node:crypto';
import readline from 'node:readline';

function hashPassword(password) {
  const iterations = 100000;
  const salt = crypto.randomBytes(16);
  const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  return `pbkdf2_sha256$${iterations}$${salt.toString('base64')}$${derived.toString('base64')}`;
}

const argPassword = process.argv[2];
if (argPassword) {
  console.log(hashPassword(argPassword));
  process.exit(0);
}

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
rl.question('Enter break-glass admin password (min 14 chars recommended): ', (answer) => {
  rl.close();
  const trimmed = answer.trim();
  if (trimmed.length < 10) {
    console.error('Password must be at least 10 characters.');
    process.exit(1);
  }
  const hash = hashPassword(trimmed);
  console.log('\nBREAK_GLASS_PASSWORD_HASH value:\n');
  console.log(hash);
  console.log('\nSet in Cloudflare Workers with:');
  console.log('  npx wrangler secret put BREAK_GLASS_PASSWORD_HASH');
});
