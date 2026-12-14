// Renders the fly-through's opening frame for each look and shape, as the page's poster (shown until the live
// picture is ready, then dissolved). Run after build.py, from tests/: node ../tools/trek/make-posters.js [trek]
// The frame must match the film's first live frame: same camera (capture mode, no time step), canvas only.
const H=require(require('path').join(process.cwd(),'harness'));const {chromium}=require('playwright');
const path=require('path'),fs=require('fs'),{execFileSync}=require('child_process');
const trek=process.argv[2]||'pangarchulla', dir=path.join(__dirname,'..','..','assets','treks',trek);
const SHAPES={wide:{width:1600,height:667},tall:{width:750,height:1000}};   // wider/taller than any screen: cover-crop matches
(async()=>{const base=await H.serve();const b=await chromium.launch({args:H.LAUNCH_ARGS});
 for(const theme of ['dawn','light','dark'])for(const [shape,vp] of Object.entries(SHAPES)){
  const p=await b.newPage({viewport:vp});const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(`${base}assets/treks/${trek}/flythrough.html?capture&still&hd=1&theme=${theme}`);
  await p.waitForFunction(()=>window.__fly&&__fly.ready,null,{timeout:120000});
  await p.addStyleTag({content:'body>*:not(#gl){visibility:hidden!important}'});
  await p.evaluate(()=>__fly.tick(0)); const png=`/tmp/poster-${theme}-${shape}.png`;
  await p.screenshot({path:png}); await p.close();
  const out=path.join(dir,`poster-${theme}-${shape}.webp`);
  execFileSync('python3',['-c',`from PIL import Image;Image.open('${png}').convert('RGB').save('${out}','WEBP',quality=82,method=6)`]);
  console.log(theme,shape,fs.statSync(out).size,errs);
 } await b.close();process.exit(0)})();
