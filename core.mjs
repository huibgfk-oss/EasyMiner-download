export const BASE='https://raw.githubusercontent.com/huibgfk-oss/EasyMiner-updates/main/';
const MAX=256*1024*1024, PART=64*1024*1024, LIMIT=128*1024;
const hex=/^[0-9a-f]{64}$/; const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function require(ok,msg){if(!ok)throw new Error(msg);}
export function parseFeed(text,installed=0){
  require(typeof text==='string'&&text.length<=LIMIT,'Invalid manifest size');
  const a='<!-- EASYMINER_UPDATE_BEGIN -->',b='<!-- EASYMINER_UPDATE_END -->';
  const i=text.indexOf(a),j=text.indexOf(b);require(i>=0&&j>i&&text.indexOf(a,i+a.length)<0&&text.indexOf(b,j+b.length)<0,'Invalid update section');
  const block=text.slice(i+a.length,j).trim();require(block.startsWith('```json')&&block.endsWith('```'),'Invalid JSON section');
  const doc=JSON.parse(block.slice(7,-3));require(doc.schema===1&&doc.channel==='chain-test','Wrong channel');
  const m=doc.platforms?.android8plus;require(m&&m.schema===1&&m.status==='success'&&m.channel==='chain-test'&&m.platform==='android8plus'&&m.package==='net.easyminer.app.chaintest','Wrong package or platform');
  require(integer(m.version_code,1,2099999999)&&typeof m.version_name==='string'&&m.version_name.length>0&&m.version_name.length<=200&&!/[\x00-\x1f\x7f]/.test(m.version_name),'Invalid version');
  require(integer(m.bytes,1,MAX)&&typeof m.sha256==='string'&&hex.test(m.sha256)&&Array.isArray(m.parts)&&m.parts.length>=1&&m.parts.length<=64,'Invalid APK metadata');
  let sum=0,build='';for(let k=0;k<m.parts.length;k++){
    const p=m.parts[k],match=typeof p?.path==='string'&&p.path.match(/^builds\/([0-9]+-[0-9]+)\/android8plus\/part-([0-9]{3})$/);
    require(match&&match[2]===String(k+1).padStart(3,'0')&&(!build||build===match[1])&&integer(p.bytes,1,PART)&&typeof p.sha256==='string'&&hex.test(p.sha256),'Invalid chunk metadata or order');build=match[1];sum+=p.bytes;
  }require(sum===m.bytes,'Chunk sizes do not match APK');
  return {release:m, newer:m.version_code>installed};
}
export async function readBounded(url,limit,signal,fetcher=fetch,onBytes=()=>{}){
  const r=await fetcher(url,{signal,redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});require(r.ok&&r.status===200&&r.body,'Download unavailable');
  const len=r.headers.get('content-length');if(len!==null)require(Number(len)<=limit,'Download exceeds size limit');
  const reader=r.body.getReader(), chunks=[];let n=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;require(n<=limit,'Download exceeds size limit');chunks.push(value);onBytes(n);}}catch(e){try{await reader.cancel();}catch{}throw e;}finally{reader.releaseLock();}
  const out=new Uint8Array(n);let o=0;for(const c of chunks){out.set(c,o);o+=c.length;}return out;
}
export async function sha256(data){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');}
export async function fetchFeed(signal,fetcher=fetch){return new TextDecoder('utf-8',{fatal:true}).decode(await readBounded(BASE+'README.md',LIMIT,signal,fetcher));}
export async function assemble(m,signal,fetcher=fetch,onProgress=()=>{}){
  const output=new Uint8Array(m.bytes);let offset=0;
  for(const [index,p] of m.parts.entries()){
    if(signal?.aborted)throw new DOMException('Aborted','AbortError');
    const data=await readBounded(BASE+p.path,p.bytes,signal,fetcher,n=>onProgress(offset+n,m.bytes,index+1,m.parts.length));
    require(data.length===p.bytes&&await sha256(data)===p.sha256,'Chunk '+(index+1)+' integrity failure');output.set(data,offset);offset+=data.length;
  }
  require(offset===m.bytes&&await sha256(output)===m.sha256,'Final APK integrity failure');if(signal?.aborted)throw new DOMException('Aborted','AbortError');return output;
}

// Optional direct HTTPS transport. Only the exact release asset in the trusted feed is accepted.
export function directApkUrl(m){
  if(!m||!integer(m.version_code,1,2099999999)||!integer(m.bytes,1,MAX)||typeof m.sha256!=='string'||!hex.test(m.sha256))return null;
  const d=m.direct_apk;
  const tag='android8plus-'+m.version_code+'-'+m.sha256.slice(0,12);
  const name='EasyMiner-testnet-'+m.version_code+'.apk';
  if(!d||d.tag!==tag||d.filename!==name||d.bytes!==m.bytes||d.sha256!==m.sha256)return null;
  return 'https://github.com/huibgfk-oss/EasyMiner-updates/releases/download/'+tag+'/'+name;
}
