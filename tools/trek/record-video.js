// Records the fly-through frame by frame (headless, any speed), for a video: run from tests/ with
// node ../tools/trek/record-video.js, then: ffmpeg -framerate 24 -i /tmp/frames/f%05d.jpg -c:v libx264 -pix_fmt yuv420p out.mp4
const H=require(require('path').join(process.cwd(),'harness'));const {chromium}=require('playwright');const fs=require('fs');
const N=+process.argv[2]||99999, FPS=24, OUT='/tmp/frames';
(async()=>{fs.mkdirSync(OUT,{recursive:true});const base=await H.serve();const b=await chromium.launch({args:H.LAUNCH_ARGS});
const p=await b.newPage({viewport:{width:960,height:540}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(base+'assets/treks/pangarchulla/flythrough.html?capture&still');await p.waitForFunction(()=>window.__fly&&__fly.ready,{timeout:60000});
await p.evaluate(()=>__fly.play()); const total=Math.ceil(await p.evaluate(()=>__fly.tAll)*FPS)+FPS; const t0=Date.now();
for(let i=0;i<Math.min(N,total);i++){await p.evaluate(dt=>__fly.tick(dt),1/FPS);await p.screenshot({path:`${OUT}/f${String(i).padStart(5,'0')}.jpg`,type:'jpeg',quality:88});
 if(i%100==0)console.log(i,'/',total,((Date.now()-t0)/1000).toFixed(0)+'s');}
console.log('done',errs);await b.close()})();
