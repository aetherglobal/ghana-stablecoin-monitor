// Loaded only by the loopback Node server. Never fall back to disk or kernel memory.
export async function credentialEntry(provider){
  if(!['mansa','monierate'].includes(provider))throw Error('Unsupported provider');
  if(!['darwin','win32','linux'].includes(process.platform))throw Error('Unsupported store');
  const {AsyncEntry}=await import('@napi-rs/keyring');
  return new AsyncEntry('Ghana Stablecoin Monitor - '+provider,provider,
    {linux:{store:'secret-service'}});
}
