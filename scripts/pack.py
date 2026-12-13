"""Repack glTF views and encode linear HDR diffuse irradiance as sqrt(E/6)."""
import struct,json,cv2 as cv,numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[1]
site=root/'site'
path=site/'astra.glb'
raw=path.read_bytes()
u=lambda n:struct.unpack_from('<I',raw,n)[0]
j=json.loads(raw[20:20+u(12)])
data=raw[28+u(12):];out=bytearray()
images={a['bufferView']:a for a in j['images']}
for i,v in enumerate(j['bufferViews']):
 start=v.get('byteOffset',0);chunk=data[start:start+v['byteLength']]
 if i in images:
  a=images[i];im=cv.imdecode(np.frombuffer(chunk,np.uint8),1)
  if a['name'].endswith('_r'):
   im=cv.resize(im[:,:,1],None,fx=.5,fy=.5,interpolation=cv.INTER_AREA);quality=84
  elif a['name'].endswith('_n'):
   quality=83
  else:quality=87
  chunk=cv.imencode('.jpg',im,[1,quality])[1].tobytes();a['mimeType']='image/jpeg'
 v.update(byteOffset=len(out),byteLength=len(chunk));out.extend(chunk);out.extend(bytes(-len(out)%4))
j['buffers'][0]['byteLength']=len(out)
meta=json.dumps(j,separators=(',',':')).encode();meta+=b' '*(-len(meta)%4)
path.write_bytes(struct.pack('<4sIIII',b'glTF',2,28+len(meta)+len(out),len(meta),0x4E4F534A)+meta+struct.pack('<I4s',len(out),b'BIN\0')+out)
a=np.load(root/'work'/'bake.npy')
a=cv.bilateralFilter(np.sqrt(np.clip(a/6,0,1)),5,.10,1.6)
cv.imwrite(str(site/'light.png'),(a[:,:,::-1]*255).astype('uint8'))
print(len(raw),path.stat().st_size)

