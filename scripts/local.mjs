import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {stdin,stdout} from 'node:process';
import {fileURLToPath} from 'node:url';

if (!stdin.isTTY || !stdout.isTTY) {
  console.error('Run npm run local in an interactive terminal. Piped keys are disabled.');
  process.exit(1);
}

process.chdir(fileURLToPath(new URL('../', import.meta.url)));
process.env.HOST='127.0.0.1';
process.env.PORT='3000';

// Enable terminal editing but discard readline's entire display, including paste.
const silent=new Writable({write(_chunk, _encoding, done){done();}});
const prompt=createInterface({input:stdin,output:silent,terminal:true,historySize:0});
prompt.on('SIGINT',()=>prompt.close());
let key;
try {
  stdout.write('Mansa API key (hidden, session only). Paste and press Enter, or press Enter to skip: ');
  key=(await prompt.question('')).trim();
} finally {
  prompt.close();
  stdout.write('\n');
}
stdin.pause();
if (key && !/^[\x21-\x7E]+$/.test(key)) {
  console.error('Invalid key format. Paste only the API key, without spaces.');
  process.exit(1);
}
process.env.MANSA_ENABLED=key?'true':'false';
process.env.MANSA_API_KEY=key;
console.log(key?'Mansa enabled. Open the dashboard to check its status.':'Mansa disabled for this session.');
console.log('Press Ctrl+C to stop the monitor.');
await import('../src/server.mjs');
