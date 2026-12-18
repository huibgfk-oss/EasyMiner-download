import {fetchFeed,parseFeed,assemble,directApkUrl} from './core.mjs';
const $=id=>document.getElementById(id);let accepted=false,release=null,controller=null,objectUrl=null;
const raw=new URLSearchParams(location.search).get('installed');const installed=raw&&/^\d{1,10}$/.test(raw)?Number(raw):0;
function clearSave(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl=null;$('save').hidden=true;$('save').removeAttribute('href');}
function state(text){$('status').textContent=text;}
// Standard HTTPS download link. The existing byte-verified chunks path remains available.
const direct=document.createElement('a');direct.id='direct-apk';direct.className=$('save').className;direct.hidden=true;direct.textContent='Download APK';
const directInfo=document.createElement('p');directInfo.id='direct-apk-info';directInfo.hidden=true;directInfo.style.overflowWrap='anywhere';
$('download').before(direct,directInfo);
function clearDirect(){direct.hidden=true;direct.removeAttribute('href');directInfo.hidden=true;$('download').textContent='Download and verify APK';}
function showDirect(m){const url=directApkUrl(m);if(!url)return;direct.href=url;direct.hidden=false;directInfo.textContent='SHA-256: '+m.sha256+'. Android verifies the signed APK when installing. Alternative: browser-side SHA-256 verification through chunks.';directInfo.hidden=false;$('download').textContent='Download and verify chunks (alternative)';}

$('consent').addEventListener('change',()=>{$('accept').disabled=!$('consent').checked;});
$('accept').addEventListener('click',()=>{if(!$('consent').checked||accepted)return;accepted=true;$('consent').disabled=true;$('accept').disabled=true;$('accept').textContent='Accepted';$('release').hidden=false;load();});
async function load(){if(!accepted||controller)return;clearSave();clearDirect();release=null;$('download').disabled=true;$('retry').hidden=true;state('Checking the official feed…');controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),30000);
try{if(!globalThis.crypto?.subtle)throw new Error('Secure HTTPS browser required');const {release:m,newer}=parseFeed(await fetchFeed(controller.signal),installed);$('meta').textContent=m.version_name+' · versionCode '+m.version_code+' · '+(m.bytes/1048576).toFixed(1)+' MiB';if(!newer){state('No newer version in the official feed.');return;}release=m;state('Ready. Download and verify the signed testnet APK.');$('download').disabled=false;showDirect(m);}catch(e){state('Cannot verify release: '+e.message);$('retry').hidden=false;}finally{clearTimeout(timer);controller=null;}}
$('retry').addEventListener('click',load);$('cancel').addEventListener('click',()=>controller?.abort());
$('download').addEventListener('click',async()=>{if(!accepted||!release||controller)return;clearSave();$('download').disabled=true;$('retry').hidden=true;$('cancel').hidden=false;$('progress').hidden=false;$('progress').value=0;controller=new AbortController();const timer=setTimeout(()=>controller?.abort(),15*60*1000);try{const data=await assemble(release,controller.signal,fetch,(n,total,part,count)=>{$('progress').value=100*n/total;state('Downloading and checking chunk '+part+'/'+count+'…');});objectUrl=URL.createObjectURL(new Blob([data],{type:'application/vnd.android.package-archive'}));$('save').href=objectUrl;$('save').download='EasyMiner-testnet-'+release.version_code+'.apk';$('save').hidden=false;$('progress').value=100;state('All SHA-256 checks passed. Tap Save verified APK.');}catch(e){clearSave();state('No APK saved: '+e.message);$('retry').hidden=false;}finally{clearTimeout(timer);controller=null;$('cancel').hidden=true;$('download').disabled=!release;}});
window.addEventListener('pagehide',()=>{controller?.abort();clearSave();});
