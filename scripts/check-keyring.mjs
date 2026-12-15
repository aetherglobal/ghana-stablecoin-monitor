// Run only on a disposable CI runner with a fresh Secret Service session.
import assert from 'node:assert/strict';
import {credentialEntry} from '../src/credentials.mjs';
if(process.env.GITHUB_ACTIONS!=='true'||!process.env.MONITOR_TEST_ID)throw Error('Requires isolated CI keyring');
const mode=process.argv[2];
for(const provider of ['mansa','monierate']){
  const entry=await credentialEntry(provider);
  const dummy='dummy-'+process.env.MONITOR_TEST_ID+'-'+provider;
  const existing=await entry.getPassword();
  if(mode==='save'){
    assert.ok(existing===null);
    await entry.setPassword(dummy);
  }else if(mode==='restore'){
    assert.ok(existing===dummy);
    await entry.deletePassword();
  }else{
    assert.ok(existing===null);
  }
}
console.log('Credential store check passed',mode);
