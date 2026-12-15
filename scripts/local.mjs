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
async function readKey(provider){
  stdout.write(provider+' API key (hidden, session only). Paste and press Enter, or press Enter to skip: ');
  const key=(await prompt.question('')).trim();
  stdout.write('\n');
  if (key && !/^[\x21-\x7E]+$/.test(key)) {
    throw Error('Invalid key format. Paste only the API key, without spaces.');
  }
  const name=provider.toUpperCase();
  process.env[name+'_ENABLED']=key?'true':'false';
  process.env[name+'_API_KEY']=key;
  console.log(provider+(key?' enabled. Open the dashboard to check its status.':' disabled for this session.'));
}
try {
  await readKey('Mansa');
  if(process.argv.includes('--monierate'))await readKey('Monierate');
} finally {
  prompt.close();
  stdin.pause();
}
console.log('Press Ctrl+C to stop the monitor.');
await import('../src/server.mjs');
