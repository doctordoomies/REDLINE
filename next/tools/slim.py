import bpy,sys
# usage: slim.py out.glb jpgquality file:object_ratio...
out=sys.argv[1];bpy.ops.wm.read_factory_settings(use_empty=True)
for s in sys.argv[2:]:
  f,t=s.rsplit(':',1);old=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=f)
  for o in set(bpy.data.objects)-old:
    if o.type!='MESH':continue
    n=len(o.data.loop_triangles) or sum(len(p.vertices)-2 for p in o.data.polygons);r=min(1,float(t)/n)
    bpy.context.view_layer.objects.active=o
    for q in bpy.context.selected_objects:q.select_set(False)
    o.select_set(True);o.location=(0,0,0)
    if r<1:
      m=o.modifiers.new('d','DECIMATE');m.ratio=r;m.use_collapse_triangulate=True;bpy.ops.object.modifier_apply(modifier='d')
    print(o.name,n,'->',len(o.data.polygons),[round(v,2) for v in o.dimensions])
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_yup=True)
