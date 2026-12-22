import bpy,json,sys,math,numpy as np,time
from mathutils import Vector
from mathutils.bvhtree import BVHTree
S=sys.argv[1];OUT=sys.argv[2];t0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene;col=sc.collection
MAT={}
def mat(n):
  if n not in MAT:
    m=bpy.data.materials.new(n);m.use_nodes=True;MAT[n]=m
    b=m.node_tree.nodes.get('Principled BSDF');k=len(MAT);b.inputs['Base Color'].default_value=(k/40,(k*7%40)/40,.5,1) # distinct, so compression keeps every material
  return MAT[n]
def obj(name,V,F,m,N=None,uv=None,smooth=True):
  me=bpy.data.meshes.new(name);me.from_pydata([tuple(v) for v in V],[],[tuple(f) for f in F]) if not isinstance(F,np.ndarray) else None
  if isinstance(F,np.ndarray):
    me.vertices.add(len(V));me.vertices.foreach_set('co',np.asarray(V,np.float32).ravel());n=len(F);me.loops.add(n*3);me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel());me.polygons.add(n);me.polygons.foreach_set('loop_start',np.arange(n,dtype=np.int32)*3);me.update(calc_edges=True)
  me.polygons.foreach_set('use_smooth',[smooth]*len(me.polygons))
  if uv is not None:
    l=me.uv_layers.new(name='UVMap');vi=np.empty(len(me.loops),np.int32);me.loops.foreach_get('vertex_index',vi);l.data.foreach_set('uv',np.asarray(uv,np.float32)[vi].ravel())
  if N is not None:me.normals_split_custom_set_from_vertices(np.asarray(N,np.float32).tolist())
  me.materials.append(mat(m));o=bpy.data.objects.new(name,me);col.objects.link(o);return o
def apply(o,*mods):
  bpy.context.view_layer.objects.active=o
  for q in bpy.context.selected_objects:q.select_set(False)
  o.select_set(True)
  for m in mods:bpy.ops.object.modifier_apply(modifier=m)
def bevel(o,w,s=2):
  m=o.modifiers.new('b','BEVEL');m.width=w;m.segments=s;m.limit_method='ANGLE';m.angle_limit=math.radians(28);m.harden_normals=True
  n=o.modifiers.new('n','WEIGHTED_NORMAL');n.keep_sharp=True;apply(o,'b','n');return o
def grid(P,m,closedu=False,uv=None,flip=False,name='g'):
  P=np.asarray(P);a,b=P.shape[:2];F=[]
  for i in range(a if closedu else a-1):
    for j in range(b-1):
      q=[i*b+j,((i+1)%a)*b+j,((i+1)%a)*b+j+1,i*b+j+1];F.append(q[::-1] if flip else q)
  return obj(name,P.reshape(-1,3),F,m,uv=None if uv is None else np.asarray(uv).reshape(-1,2))
def box(c,s,m,b=.008):
  x,y,z=[v/2 for v in s];V=[(c[0]+i*x,c[1]+j*y,c[2]+k*z) for i in(-1,1) for j in(-1,1) for k in(-1,1)]
  F=[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)];o=obj('box',V,F,m,smooth=False);return bevel(o,b) if b else o
def lathe(prof,m,n=96,cx=0,flip=False,name='lathe'): # profile (x, r) around x axis
  a=np.arange(n)*2*np.pi/n;P=[[(cx+x,r*math.cos(t),r*math.sin(t)) for x,r in prof] for t in a];return grid(P,m,True,flip=flip,name=name)
body=[]
# --- sculpted shell
meta=json.load(open(S+'/m4shell.json'));raw=open(S+'/m4shell.bin','rb').read()
for e in meta:
  if e['panel'] in('duck',):continue
  P=np.frombuffer(raw,np.float32,e['count']*3,e['pos']).reshape(-1,3);N=np.frombuffer(raw,np.float32,e['count']*3,e['nor']).reshape(-1,3)
  I=np.frombuffer(raw,np.uint32,e['n'],e['idx']) if e['idx']>=0 else np.arange(e['count'])
  k=np.concatenate([np.round(P*2e4),np.round(N*200)],1);_,f,inv=np.unique(k,axis=0,return_index=True,return_inverse=True);inv=inv.ravel()
  T=inv[I].reshape(-1,3);ok=(T[:,0]!=T[:,1])&(T[:,1]!=T[:,2])&(T[:,0]!=T[:,2]);T=T[ok]
  name={'red':'lamp','hot':'lampHot','white':'drl'}.get(e['mat'],e['mat'])
  body.append(obj(e['panel']+'_'+name,P[f],T,name,N[f]))
dg=bpy.context.evaluated_depsgraph_get()
skin=[BVHTree.FromObject(o,dg) for o in body if o.name.split('_')[0]in('body','deck') and o.name.split('_')[1].split('.')[0] in('paint','black','carbon','graphite','gloss')]
def back(x,y):
  z=[h[0].z for b in skin for h in [b.ray_cast(Vector((x,y,4)),Vector((0,0,-1)))] if h[0]];return max(z) if z else 2.3
# --- plate, exhausts, liners, tub
zc=max(back(x,.53) for x in(-.2,0,.2));w,h=.26,.056;plate=[]
P=[[(x,.53+y,back(x,.53)*.35+zc*.65+.012) for y in(-h,h)] for x in np.linspace(-w,w,9)]
body.append(grid(P,'plate',uv=[[((x+w)/(2*w),(y+h)/(2*h)) for y in(-h,h)] for x in np.linspace(-w,w,9)],name='plate'))
P=[[(x*1.04,.53+y*1.16,back(x,.53)*.35+zc*.65+.006) for y in(-h,h)] for x in np.linspace(-w,w,9)];body.append(grid(P,'black',name='frame'))
for x in(-.62,-.485,.485,.62):
  y=.262;z=max(back(x,.262),back(x,.36))+.018;print('tip',x,round(z,3))
  o=lathe([(-.16,.040),(-.004,.043),(0,.046),(.002,.0495),(-.004,.052),(-.10,.052)],'steel',48);o.data.transform(__import__('mathutils').Matrix(((0,0,1,x),(0,1,0,y),(1,0,0,z),(0,0,0,1))));body.append(o)
  o=lathe([(-.15,.001),(-.15,.041)],'soot',32);o.data.transform(__import__('mathutils').Matrix(((0,0,1,x),(0,1,0,y),(1,0,0,z),(0,0,0,1))));body.append(o)
R=.352;AX=1.48
for s in(-1,1):
  for z in(-AX,AX):
    a=np.linspace(-.35,math.pi+.35,40);X=[.52,.70,.84,.915]
    body.append(grid([[(s*x,.365+.425*math.sin(t),z+.425*math.cos(t)) for x in X] for t in a],'liner',flip=s<0,name='liner'))
    body.append(grid([[(s*.52,.365+r*math.sin(t),z+r*math.cos(t)) for r in(.0,.425)] for t in np.linspace(0,2*math.pi,40)],'liner',name='cap'))
body.append(box((0,.165,0),(1.62,.03,2.1),'liner'));body.append(box((0,.2,-1.75),(1.02,.05,1.1),'liner'));body.append(box((0,.2,1.7),(1.02,.05,1.0),'liner'))
for s in(-1,1):body.append(box((s*.845,.52,.15),(.03,.74,2.1),'leather',.01))
body.append(box((0,.55,-1.16),(1.62,.72,.03),'liner',.0));body.append(box((0,.62,1.5),(1.5,.6,.03),'liner',.0));body.append(box((0,.905,1.52),(1.36,.03,.5),'leather',.01))
# --- interior from Khronos CarConcept (Eric Chadwick, CC BY 4.0), rescaled
old=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=S+'/assets/CarConcept.glb');new=set(bpy.data.objects)-old;bpy.context.view_layer.update()
use={'Interior 1':'leather','Interior 2':'alcantara','Interior 3 Carmine':'accent','Panel Sides':'leather','Hardware':'steel','Dashboard':'screen','Floormat':'carpet','Mechanical':'liner'}
for o in new:
  if o.type=='MESH' and o.name.split('.')[0].startswith(('InteriorDashMid','InteriorSeats','InteriorSteering','InteriorFloor','InteriorPedal')):
    M=np.array(o.matrix_world);V=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('co',V);V=V.reshape(-1,3)@M[:3,:3].T+M[:3,3]
    V=np.stack([-V[:,0]*.97,V[:,2]*1.06+.075,V[:,1]*.93+.40],1)
    V[:,0]=np.clip(V[:,0],-.8,.8);o.data.calc_loop_triangles();T=np.empty(len(o.data.loop_triangles)*3,np.int32);o.data.loop_triangles.foreach_get('vertices',T);mi=np.empty(len(o.data.loop_triangles),np.int32);o.data.loop_triangles.foreach_get('material_index',mi)
    N=np.empty(len(o.data.vertices)*3,np.float32);o.data.vertices.foreach_get('normal',N);N=N.reshape(-1,3)@M[:3,:3].T;N=np.stack([-N[:,0],N[:,2],N[:,1]],1);N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
    T=T.reshape(-1,3)
    for k in np.unique(mi):
      nm=o.data.materials[k].name.split('.')[0] if o.data.materials else '';f=T[mi==k];u,inv=np.unique(f,return_inverse=True);q=obj('in_'+o.name,V[u],inv.reshape(-1,3),use.get(nm,'leather'),N[u]);body.append(q)
      if len(body)and 0:print(o.name,V.min(0),V.max(0))
for o in new:bpy.data.objects.remove(o,do_unlink=True)
# --- wheel, built once around the x axis with +x facing out
wheel=[];cal=[]
def tyre(w):
  half=w/2;prof=[]
  side=[(-half+.028,.262),(-half+.012,.270),(-half+.003,.285),(-half-.004,.305),(-half-.002,.322),(-half+.006,.336),(-half+.017,.3455)]
  tread=np.linspace(-half+.024,half-.024,33);n=300;P=[]
  for i in range(n):
    t=i/n;a=t*2*math.pi;row=[(x,r) for x,r in side]
    for x in tread:
      u=x/half;r=R-.0035*abs(u)**3
      if min(abs(abs(u)-.18),abs(abs(u)-.52))<.036:r-=.0068
      elif abs(u)>.6 and (t*75+abs(u)*1.1)%1<.2:r-=.005
      elif .24<abs(u)<.46 and (t*75+u*2.2)%1<.2:r-=.004
      row.append((x,r))
    row+=[(-x,r) for x,r in reversed(side)]
    P.append([(x,r*math.cos(a),r*math.sin(a)) for x,r in row])
  o=grid(P,'tyre',True,name='tyre');return o
wheel.append(tyre(.278))
f=.112 # outer rim face
rim=lathe([(-f,.247),(-f+.008,.262),(-f+.02,.258),(-.05,.236),(f-.05,.243),(f-.02,.247),(f-.010,.250),(f-.003,.2555),(f+.004,.2625),(f+.0065,.2615),(f+.0045,.254),(f-.008,.246)],'rim',128,flip=True);wheel.append(rim)
wheel.append(lathe([(f-.008,.246),(f+.0045,.254),(f+.0065,.2615)],'face',128,flip=True))
def spoke(a0,s):
  st=np.linspace(0,1,15);V=[];F=[]
  for t in st:
    r=.052+.199*t;x=f-.004-.046*(1-t)**1.7-.004*t;lat=s*(.0105+.040*t**1.15);wd=(.0165-.0045*math.sin(math.pi*min(1,t*1.1))+.006*t**4);th=.034-.012*t
    for q,(l,d) in enumerate([(-wd,0),(wd,0),(wd*1.35,-th*.55),(wd*1.1,-th),(-wd*1.1,-th),(-wd*1.35,-th*.55)]):
      y=r;z=lat+l;V.append((x+d,y*math.cos(a0)-z*math.sin(a0),y*math.sin(a0)+z*math.cos(a0)))
  for i in range(len(st)-1):
    for q in range(6):F.append((i*6+q,i*6+(q+1)%6,(i+1)*6+(q+1)%6,(i+1)*6+q))
  o=obj('spoke',V,F,'rim');me=o.data;me.materials.append(mat('face'))
  for p in me.polygons:
    if p.index%6==0:p.material_index=1
  bm=__import__('bmesh').new();bm.from_mesh(me);__import__('bmesh').ops.recalc_face_normals(bm,faces=bm.faces);
  c=sum((fc.normal.x*fc.calc_area() for fc in bm.faces if fc.material_index==1))
  if c<0:__import__('bmesh').ops.reverse_faces(bm,faces=bm.faces)
  bm.to_mesh(me);bm.free();return bevel(o,.0022,2)
for i in range(5):
  for s in(-1,1):wheel.append(spoke(i*2*math.pi/5,s))
wheel.append(bevel(lathe([(f-.09,.066),(f-.052,.066),(f-.047,.060),(f-.047,.034),(f-.040,.031),(f-.0385,.028),(f-.0375,.0005)],'rim',64,flip=False),.0015))
wheel.append(lathe([(f-.0372,.0285),(f-.0355,.0275),(f-.0355,.0245),(f-.0372,.0235)],'face',48,flip=False))
for i in range(5):
  a=(i+.5)*2*math.pi/5;o=lathe([(f-.06,.0085),(f-.043,.0085),(f-.040,.006),(f-.040,.0004)],'steel',12,flip=False);o.data.transform(__import__('mathutils').Matrix.Translation((0,.049*math.cos(a),.049*math.sin(a))));wheel.append(o)
dx=.012
wheel.append(lathe([(dx-.017,.105),(dx-.017,.190),(dx-.010,.1915),(dx+.010,.1915),(dx+.017,.190),(dx+.017,.105)],'disc',96,flip=False))
wheel.append(lathe([(dx+.016,.108),(dx+.030,.100),(dx+.034,.06),(dx+.034,.01)],'graphite',64,flip=False))
for k in range(5):
  for i in range(18):
    a=(i+k*.42)*2*math.pi/18;r=.120+k*.0145;o=lathe([(dx+.0174,.0036),(dx+.0174,.0002)],'soot',7,flip=False);o.data.transform(__import__('mathutils').Matrix.Translation((0,r*math.cos(a),r*math.sin(a))));wheel.append(o)
A=np.linspace(-.62,.62,17);P=[]
for a in A:
  e=1-.25*abs(a/.62)**4;c=[(dx-.045,.128),(dx-.052,.150),(dx-.050,.200),(dx-.03,.214*e+.214*(1-e)*.96),(dx+.030,.214),(dx+.050,.203),(dx+.054,.150),(dx+.046,.128)]
  P.append([(x,r*math.cos(a),r*math.sin(a)) for x,r in c])
o=grid(P,'caliper',name='caliper',flip=True);me=o.data;bm=__import__('bmesh').new();bm.from_mesh(me);__import__('bmesh').ops.contextual_create(bm,geom=bm.verts[:8]);bm.verts.ensure_lookup_table();__import__('bmesh').ops.contextual_create(bm,geom=bm.verts[-8:]);__import__('bmesh').ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(me);bm.free();cal.append(bevel(o,.005,3))
def join(l,name):
  for q in bpy.context.selected_objects:q.select_set(False)
  for q in l:q.select_set(True)
  bpy.context.view_layer.objects.active=l[0];bpy.ops.object.join();o=bpy.context.view_layer.objects.active;o.name=o.data.name=name;return o
print('modelled',round(time.time()-t0,1))
glassy=[o for o in body if o.data.materials[0].name in('glass','lens','smoke')];solid=[o for o in body if o not in glassy]
B=join(solid,'body');G=join(glassy,'glass');W=join(wheel,'wheel');C=join(cal,'caliper')
# --- baked shading: body with stand-in wheels, wheel alone, ground shadow
sc.render.engine='CYCLES';sc.cycles.device='CPU';sc.cycles.samples=48;sc.render.threads_mode='FIXED';sc.render.threads=4
if not sc.world:sc.world=bpy.data.worlds.new('w')
sc.world.light_settings.distance=1.1
G.hide_render=True
stand=[]
for s in(-1,1):
  for z in(-AX,AX):
    for src in(W,C):
      o=src.copy();col.objects.link(o);o.location=(s*.862,R,z)
      o.rotation_euler=(0,0 if s>0 else math.pi,0);stand.append(o)
def ground(hw,hl,y=0):return obj('floor',[(-hw,y,-hl),(hw,y,-hl),(hw,y,hl),(-hw,y,hl)],[(0,3,2,1)],'floor',uv=[(0,1),(1,1),(1,0),(0,0)],smooth=False)
FL=ground(2,3.5)
def bake(o,s,hide):
  for h in hide:h.hide_render=True
  a=o.data.color_attributes.new('Color','BYTE_COLOR','POINT');o.data.color_attributes.active_color=a;o.data.color_attributes.render_color_index=0
  for q in bpy.context.selected_objects:q.select_set(False)
  o.select_set(True);bpy.context.view_layer.objects.active=o;sc.cycles.samples=s;bpy.ops.object.bake(type='AO',target='VERTEX_COLORS');
  for h in hide:h.hide_render=False
W.hide_render=C.hide_render=True;bake(B,48,[W,C]);W.hide_render=C.hide_render=False;print('body ao',round(time.time()-t0,1))
im=bpy.data.images.new('floor',256,448);n=mat('floor').node_tree;t=n.nodes.new('ShaderNodeTexImage');t.image=im;n.nodes.active=t
W.hide_render=C.hide_render=True
for q in bpy.context.selected_objects:q.select_set(False)
FL.select_set(True);bpy.context.view_layer.objects.active=FL;sc.cycles.samples=256;sc.world.light_settings.distance=1.6;bpy.ops.object.bake(type='AO',target='IMAGE_TEXTURES',margin=0)
im.filepath_raw=OUT+'_shadow.png';im.file_format='PNG';im.save()
for o in stand+[FL]:bpy.data.objects.remove(o,do_unlink=True)
B.hide_render=True;W.hide_render=C.hide_render=False;sc.world.light_settings.distance=.35;bake(W,32,[C]);bake(C,16,[W])
print('baked',round(time.time()-t0,1))
for q in bpy.context.selected_objects:q.select_set(False)
for o in(B,G,W,C):o.hide_render=False;o.select_set(True);print(o.name,len(o.data.polygons),[m.name for m in o.data.materials])
bpy.ops.export_scene.gltf(filepath=OUT+'.glb',export_format='GLB',use_selection=True,export_yup=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_normals=True)
print('done',round(time.time()-t0,1))
