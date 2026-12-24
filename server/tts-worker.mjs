// Cloudflare Worker. Set GEMINI_API_KEY and STUDIO_TOKEN as secrets before deployment.
const origin='https://kiwijack0532-max.github.io';
export default {async fetch(req,env){
 const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Cache-Control':'no-store','Vary':'Origin'};
 const reply=(msg,status)=>new Response(msg,{status,headers:cors});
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
 const upstream=await fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':env.GEMINI_API_KEY},body:JSON.stringify({model:'gemini-3.8-flash-lite-tts',input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style:styles[body.style]||styles.natural}]}]}],response_format:{type:'audio',mime_type:'audio/wav'},generation_config:{speech_config:[{voice:'Charon'}]}})});
 if(!upstream.ok){const e=await upstream.json().catch(()=>({}));const status=e.error?.status;return reply('Voice provider error '+upstream.status+(/^[A-Z_]{1,60}$/.test(status||'')?' '+status:''),502);}
 const j=await upstream.json();
 const p=(j.steps||[]).filter(x=>x.type==='model_output').flatMap(x=>x.content||[]).filter(x=>x.type==='audio'&&typeof x.data==='string').pop();
 if(!p)return reply('Incomplete audio',502);
 let bytes=Uint8Array.from(atob(p.data),x=>x.charCodeAt(0));
 if(/^audio\/pcm(?:;|$)/i.test(p.mimeType||'')&&bytes.length>0&&bytes.length%2===0&&bytes.length<14999956){const raw=bytes;bytes=new Uint8Array(raw.length+44);const v=new DataView(bytes.buffer);for(const [o,t] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])bytes.set(new TextEncoder().encode(t),o);v.setUint32(4,raw.length+36,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,24000,true);v.setUint32(28,48000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,raw.length,true);bytes.set(raw,44);}
 if(bytes.length<44||bytes.length>15000000||String.fromCharCode(...bytes.slice(0,4))!=='RIFF'||String.fromCharCode(...bytes.slice(8,12))!=='WAVE')return reply('Unsupported audio format',502);
 return new Response(bytes,{headers:{...cors,'Content-Type':'audio/wav'}});
 }catch{return reply('Voice generation failed',502);}
}};
