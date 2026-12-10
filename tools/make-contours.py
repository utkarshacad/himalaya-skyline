# Traces the loader contours embedded in index.html (#topo-data) from Terrarium tiles.
# Used: Z=7 python3 tools/make-contours.py 2.6 400,800,1200,1800,2400,3000,3600,4200,5000,5700 0.55 22
# Needs numpy, scikit-image and Pillow. Writes /tmp/contour/contours.json and a preview SVG.
import math,os,subprocess,io,json,sys
import numpy as np
from skimage import measure, filters
from skimage.measure import approximate_polygon
from PIL import Image
Z=int(os.environ.get("Z","7"))
W_LON,E_LON,S_LAT,N_LAT=72.0,97.5,25.8,37.0
def tx(lon): return (lon+180)/360*2**Z
def ty(lat): r=math.radians(lat); return (1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*2**Z
x0,x1=int(tx(W_LON)),int(tx(E_LON)); y0,y1=int(ty(N_LAT)),int(ty(S_LAT))
os.makedirs('/tmp/contour/tiles',exist_ok=True)
H=(y1-y0+1)*256; Wd=(x1-x0+1)*256
dem=np.zeros((H,Wd),np.float32)
for x in range(x0,x1+1):
  for y in range(y0,y1+1):
    f=f'/tmp/contour/tiles/{Z}_{x}_{y}.png'
    if not os.path.exists(f): subprocess.run(['curl','-s','-o',f,f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png'])
    a=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    dem[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
# crop to bbox in pixel space
px=lambda lon:(tx(lon)-x0)*256; py=lambda lat:(ty(lat)-y0)*256
cx0,cx1,cy0,cy1=int(px(W_LON)),int(px(E_LON)),int(py(N_LAT)),int(py(S_LAT))
dem=dem[cy0:cy1,cx0:cx1]
print('dem',dem.shape,dem.max(),file=sys.stderr)
S=float(sys.argv[1]) if len(sys.argv)>1 else 2.2
sm=filters.gaussian(dem,sigma=S,preserve_range=True)
OUTW=1000; k=OUTW/dem.shape[1]; OUTH=round(dem.shape[0]*k)
levels=[int(v) for v in sys.argv[2].split(',')] if len(sys.argv)>2 else [1000,2000,3000,4000,5000,6000]
tol=float(sys.argv[3]) if len(sys.argv)>3 else 0.9
minlen=int(sys.argv[4]) if len(sys.argv)>4 else 14
out={'w':OUTW,'h':OUTH,'bbox':[W_LON,S_LAT,E_LON,N_LAT],'levels':{}}
total=0
for L in levels:
  segs=[]
  for c in measure.find_contours(sm,L):
    p=c[:,::-1]*k
    p=approximate_polygon(p,tolerance=tol)
    if len(p)<minlen*0+4: continue
    length=np.sum(np.hypot(*np.diff(p,axis=0).T))
    if length<(minlen*6 if 4500<=L<5500 else minlen): continue
    q=np.round(p*2).astype(int)  # half-pixel precision
    # sort key: west->east by min x for drawing order
    d=f'M{q[0,0]} {q[0,1]}'+'l'+' '.join(f'{a} {b}' for a,b in np.diff(q,axis=0))
    d=d.replace(' -','-')
    segs.append((int(q[:,0].min()),d))
  segs.sort()
  out['levels'][L]=[s for _,s in segs]
  total+=sum(len(s) for _,s in segs)
  print(L,len(segs),sum(len(s) for _,s in segs),file=sys.stderr)
print('total',total,file=sys.stderr)
json.dump(out,open('/tmp/contour/contours.json','w'),separators=(',',':'))
# preview svg
cols={1000:'#8a7f72'}
with open('/tmp/contour/prev.svg','w') as f:
  f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {OUTW*2} {OUTH*2}" style="background:#f6f3ec">')
  for L,ss in out['levels'].items():
    sw=2.6 if L in (1200,3000,5700) else 1.1
    f.write(f'<path fill="none" stroke="#4a4038" stroke-width="{sw}" d="{"".join(ss)}"/>')
  f.write('</svg>')
