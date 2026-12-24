// Cloudflare Worker. Set GEMINI_API_KEY and STUDIO_TOKEN as secrets before deployment.
const origin='https://kiwijack0532-max.github.io';
const classify=(e)=>{const m=String(e?.message||'');const reasons=(e?.details||[]).map(d=>d.reason);return reasons.includes('API_KEY_INVALID')||/API key|API_KEY/i.test(m)?'API_KEY':/billing|paid tier/i.test(m)?'BILLING':/quota|rate limit/i.test(m)?'QUOTA':/location|region|country/i.test(m)?'REGION':/model|not found/i.test(m)?'MODEL':/unknown name|invalid JSON/i.test(m)?'REQUEST_SCHEMA':'OTHER';};
export default {async fetch(req,env){
 const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Cache-Control':'no-store','Vary':'Origin'};
 const reply=(msg,status)=>new Response(msg,{status,headers:cors});
 if(new URL(req.url).pathname==='/health'&&req.method==='GET')return new Response(JSON.stringify({version:'diagnostic-2',configured:!!(env.GEMINI_API_KEY&&env.STUDIO_TOKEN)}),{headers:{...cors,'Content-Type':'application/json'}});
 if(new URL(req.url).pathname==='/diagnose'&&req.method==='OPTIONS')return reply(null,204);
 if(new URL(req.url).pathname==='/diagnose'&&req.method==='GET'){
 if(req.headers.get('Authorization')!=='Bearer '+env.STUDIO_TOKEN||!env.STUDIO_TOKEN)return reply('Unauthorized',401);
 if(!env.GEMINI_API_KEY)return reply('Missing API key',503);
 try{const u=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts',{headers:{'x-goog-api-key':env.GEMINI_API_KEY.trim()}});const j=await u.json();return new Response(JSON.stringify({version:'diagnostic-2',providerStatus:u.status,modelAvailable:u.ok,methods:u.ok?j.supportedGenerationMethods:undefined,errorStatus:u.ok?undefined:(j.error?.status||'UNKNOWN')+' / '+classify(j.error)}),{headers:{...cors,'Content-Type':'application/json'}});}catch{return reply('Diagnostic network error',502);}
 }
 if(new URL(req.url).pathname!=='/tts')return reply('Not found',404);
 if(req.headers.get('Origin')!==origin)return reply('Forbidden',403);
 if(req.method==='OPTIONS')return reply(null,204);
 if(req.method!=='POST')return reply('Method not allowed',405);
 if(!env.GEMINI_API_KEY||!env.STUDIO_TOKEN)return reply('Server not configured',503);
 if(req.headers.get('Authorization')!=='Bearer '+env.STUDIO_TOKEN)return reply('Unauthorized',401);
 let body;try{const raw=await req.text();if(raw.length>16000)return reply('Too large',413);body=JSON.parse(raw);}catch{return reply('Invalid JSON',400);}
 const text=typeof body.text==='string'?body.text.trim():'';
 if(!text||text.length>1000)return reply('Text must be 1–1000 characters',400);
 const styles={natural:'Natural Korean male narration, conversational, clear.',energetic:'Energetic Korean narration, clear pronunciation.',calm:'Calm Korean documentary narration.'};
 try{
 const upstream=await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-lite-tts:generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY.trim()},body:JSON.stringify({contents:[{parts:[{text:(styles[body.style]||styles.natural)+' Read only the following transcript, exactly once.\n\n'+text}]}],generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:'Charon'}}}}})});
 if(!upstream.ok){const e=await upstream.json().catch(()=>({}));const status=e.error?.status;const msg=String(e.error?.message||'');const reason=/API key|API_KEY/i.test(msg)?'API_KEY':/billing|paid tier/i.test(msg)?'BILLING':/quota|rate limit/i.test(msg)?'QUOTA':/location|region/i.test(msg)?'REGION':/speechMetadata|unknown name|invalid JSON/i.test(msg)?'REQUEST_SCHEMA':'OTHER';return reply('Voice provider error '+upstream.status+' '+(/^[A-Z_]{1,60}$/.test(status||'')?status:'')+' '+reason+' GC1',502);}
 const j=await upstream.json();
 const p=j.candidates?.[0]?.content?.parts?.find(x=>typeof x.inlineData?.data==='string')?.inlineData;
 if(!p)return reply('Incomplete audio',502);
 let bytes=Uint8Array.from(atob(p.data),x=>x.charCodeAt(0));
 if(/^audio\/(?:pcm|l16)(?:;|$)/i.test(p.mime_type||p.mimeType||'')&&bytes.length>0&&bytes.length%2===0&&bytes.length<14999956){const raw=bytes;bytes=new Uint8Array(raw.length+44);const v=new DataView(bytes.buffer);for(const [o,t] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])bytes.set(new TextEncoder().encode(t),o);v.setUint32(4,raw.length+36,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,raw.length,true);bytes.set(raw,44);}
 if(bytes.length<44||bytes.length>15000000||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WAVE')return reply('Unsupported audio format',502);
 return new Response(bytes,{headers:{...cors,'Content-Type':'audio/wav'}});
 }catch{return reply('Voice generation failed',502);}
}};
