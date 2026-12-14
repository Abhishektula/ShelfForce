import { randomBytes, createHash, createHmac, createCipheriv, createDecipheriv, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt=promisify(scryptCb);
export const now=()=>Date.now();
export const token=(n=32)=>randomBytes(n).toString('base64url');
export const hash=v=>createHash('sha256').update(v).digest('hex');
export function keyFrom(value){ if(!/^[a-f0-9]{64}$/i.test(value||''))throw Error('OS_KEY_HEX must contain 32 random bytes as 64 hex characters');return Buffer.from(value,'hex'); }
export function seal(key,value,aad){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key,iv);c.setAAD(Buffer.from(aad));return Buffer.concat([iv,c.update(JSON.stringify(value)),c.final(),c.getAuthTag()]).toString('base64url');}
export function unseal(key,encoded,aad){const b=Buffer.from(encoded,'base64url'),c=createDecipheriv('aes-256-gcm',key,b.subarray(0,12));c.setAAD(Buffer.from(aad));c.setAuthTag(b.subarray(-16));return JSON.parse(Buffer.concat([c.update(b.subarray(12,-16)),c.final()]).toString());}
export async function passwordHash(p){if(typeof p!=='string'||p.length<14||p.length>128)throw Error('Password must contain 14–128 characters');const salt=token(16);return salt+':'+(await scrypt(p,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})).toString('hex');}
export const equal=(a,b)=>typeof a==='string'&&typeof b==='string'&&Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export async function verifyPassword(p,stored){if(typeof p!=='string'||p.length>128)return false;const [salt,digest]=stored.split(':');return equal((await scrypt(p,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024})).toString('hex'),digest);}
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export function totpSecret(){let bits=0,n=0,out='';for(const byte of randomBytes(20)){bits=(bits<<8)|byte;n+=8;while(n>=5){out+=alphabet[(bits>>>(n-5))&31];n-=5;}}return out;}
function decode(secret){let bits=0,n=0,a=[];for(const ch of secret){const v=alphabet.indexOf(ch);if(v<0)throw Error('Invalid TOTP');bits=(bits<<5)|v;n+=5;if(n>=8){a.push((bits>>>(n-8))&255);n-=8;}}return Buffer.from(a);}
export function otpAt(secret,step){const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(step));const h=createHmac('sha1',decode(secret)).update(b).digest(),off=h[h.length-1]&15;return String((h.readUInt32BE(off)&0x7fffffff)%1000000).padStart(6,'0');}
export function verifyOtp(secret,code,last=-1,time=now()){if(!/^\d{6}$/.test(code||''))return -1;const s=Math.floor(time/30000);for(const step of [s,s-1,s+1])if(step>last&&equal(otpAt(secret,step),code))return step;return -1;}
export const auditDigest=(key,values)=>createHmac('sha256',key).update(JSON.stringify(values)).digest('hex');
