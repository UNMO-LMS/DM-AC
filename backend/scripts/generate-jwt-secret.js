#!/usr/bin/env node

const crypto = require('crypto');
const { execSync } = require('child_process');

const secret = crypto.randomBytes(64).toString('hex');

console.log('\n✅ Generated JWT Secret:\n');
console.log(secret);
console.log('\n📋 Copy this secret and paste it into your .env file as JWT_SECRET\n');
console.log('⚠️  IMPORTANT:');
console.log('   - Never commit this secret to Git');
console.log('   - Use different secrets for local and production');
console.log('   - Keep this secret secure\n');

if (process.argv.includes('--copy')) {
  try {
    if (process.platform === 'darwin') {
      execSync(`echo "${secret}" | pbcopy`);
      console.log('✅ Secret copied to clipboard!\n');
    } else if (process.platform === 'linux') {
      try {
        execSync(`echo "${secret}" | xclip -selection clipboard`, { stdio: 'ignore' });
        console.log('✅ Secret copied to clipboard!\n');
      } catch (e) {
        try {
          execSync(`echo "${secret}" | xsel --clipboard --input`, { stdio: 'ignore' });
          console.log('✅ Secret copied to clipboard!\n');
        } catch (e2) {
          console.log('ℹ️  Install xclip or xsel to enable clipboard copy\n');
        }
      }
    } else {
      console.log('ℹ️  Clipboard copy not available on this platform\n');
    }
  } catch (error) {
    console.log('ℹ️  Could not copy to clipboard\n');
  }
}

process.exit(0);
