"""Materials, wood, cloth and walls for the 3D rooms. Run inside Blender 4.5."""
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix, Euler
WORK=os.path.join(os.path.dirname(os.path.abspath(__file__)),'work').replace('\\','/')+'/'
PH=WORK+'assets/'; FT=.3048
random.seed(7)
MATS={}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()
def clear_shadows():
    for m in bpy.data.materials:
        if m.name in('glass','sheer','cane'): m.use_transparent_shadow=True
def img(path, raw=False):
    i=bpy.data.images.load(path, check_existing=True)
    if raw: i.colorspace_settings.name='Non-Color'
    return i
def nodes(name):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links
    return m,n,l,n['Principled BSDF']

def pbr(name, tid, size, rot=0, tint=None, hsv=(.5,1,1), rough=(0,1), nor=1, box=False, coat=0, sheen=0, bump=0, tone=None):
    """Scanned material. UVs are metres; `box` maps by position instead."""
    m,n,l,b=nodes(name); d=PH+'tex/'+tid+'/'
    co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/size,)*3
    if not box: mp.inputs['Rotation'].default_value=(0,0,rot)
    if box:
        l.new(co.outputs['Object'],mp.inputs['Vector'])
    else: l.new(co.outputs['UV'],mp.inputs['Vector'])
    def t(f,raw):
        x=n.new('ShaderNodeTexImage'); x.image=img(d+f,raw)
        if box: x.projection='BOX'; x.projection_blend=.1
        l.new(mp.outputs[0],x.inputs[0]); return x
    c=t('diff.jpg',False); h=n.new('ShaderNodeHueSaturation')
    for k,v in zip(('Hue','Saturation','Value'),hsv): h.inputs[k].default_value=v
    src=c.outputs[0]
    if tone:                                              # exact average colour, with the scan's grain deepened by a power
        mean,target,g,top=tone; ga=n.new('ShaderNodeGamma'); ga.inputs[1].default_value=g; l.new(src,ga.inputs[0]); mu=n.new('ShaderNodeVectorMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=[a/b**g for a,b in zip(target,mean)]; l.new(ga.outputs[0],mu.inputs[0]); src=mu.outputs[0]
        if top: mn=n.new('ShaderNodeVectorMath'); mn.operation='MINIMUM'; mn.inputs[1].default_value=[a*top for a in target]; l.new(src,mn.inputs[0]); src=mn.outputs[0]   # no pale sapwood
    l.new(src,h.inputs['Color']); out=h.outputs[0]
    if tint:
        x=n.new('ShaderNodeMix'); x.data_type='RGBA'; x.blend_type='MULTIPLY'; x.inputs[0].default_value=1; x.inputs[7].default_value=(*tint,1); l.new(out,x.inputs[6]); out=x.outputs[2]
    l.new(out,b.inputs['Base Color'])
    r=t('rough.jpg',True); mr=n.new('ShaderNodeMapRange'); mr.inputs[3].default_value=rough[0]; mr.inputs[4].default_value=rough[1]; l.new(r.outputs[0],mr.inputs[0]); l.new(mr.outputs[0],b.inputs['Roughness'])
    if not box:
        nn=t('nor.jpg',True); nm=n.new('ShaderNodeNormalMap'); nm.inputs[0].default_value=nor; l.new(nn.outputs[0],nm.inputs[1]); l.new(nm.outputs[0],b.inputs['Normal'])
    if bump:
        dd=t('disp.jpg',True); bp=n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=1; bp.inputs['Distance'].default_value=bump; l.new(dd.outputs[0],bp.inputs['Height'])
        if not box: l.new(nm.outputs[0],bp.inputs['Normal'])
        l.new(bp.outputs[0],b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.18
    b.inputs['Sheen Weight'].default_value=sheen; b.inputs['Sheen Roughness'].default_value=.4
    MATS[name]=m; return m
def flat(name, col, rough=.5, metal=0, emit=0, coat=0, spec=.5):
    m,n,l,b=nodes(name); b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal; b.inputs['Coat Weight'].default_value=coat; b.inputs['Specular IOR Level'].default_value=spec
    if emit: b.inputs['Emission Color'].default_value=(*col,1); b.inputs['Emission Strength'].default_value=emit
    MATS[name]=m; return m

def lin(h): return [((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in(0,2,4)]
def wood(finish, hexa=None, g=None):
    if finish=='teak': a=dict(tid='teak_veneer',size=1.0,rot=0,rough=(.18,.6),tone=((.434,.225,.095),lin(hexa or 'a67d52'),g or 1.15,0))
    else: a=dict(tid='sapele_veneer',size=.62,rot=math.pi/2,rough=(.16,.55),tone=((.566,.22,.101),lin(hexa or '6e4030'),g or 2.5,1.2))
    old=bpy.data.materials.get('wood'); m=pbr('wood_new',nor=.7,coat=.12,**a)
    if old: old.user_remap(m); bpy.data.materials.remove(old)
    m.name='wood'; MATS['wood']=m; return m

def materials():
    wood('mahogany')
    pbr('linen','rough_linen',.27,hsv=(.5,.06,1.18),tint=(1,.945,.86),nor=1,sheen=.25,rough=(.6,1))
    pbr('linen_white','rough_linen',.27,hsv=(.5,.02,1.42),tint=(1,.985,.955),nor=.6,sheen=.2,rough=(.6,1))
    pbr('linen_sand','rough_linen',.27,hsv=(.5,.05,.92),tint=(1,.87,.72),nor=1,sheen=.25,rough=(.6,1))
    pbr('linen_olive','rough_linen',.27,hsv=(.5,.05,.42),tint=(.93,1,.66),nor=1,sheen=.25,rough=(.6,1))
    pbr('linen_rust','rough_linen',.27,hsv=(.5,.05,.72),tint=(1,.45,.24),nor=1,sheen=.25,rough=(.6,1))
    pbr('rug','curly_teddy_natural',.336,hsv=(.5,.6,.95),nor=1.4,bump=.012,sheen=.3,rough=(.8,1))
    pbr('oak_floor','laminate_floor_02',1.7,hsv=(.5,1.05,.8),nor=.8,rough=(.12,.62))
    pbr('parquet','herringbone_parquet',2.6,hsv=(.5,.85,1.1),nor=.8,rough=(.15,.7))
    pbr('marble','marble_01',1.2,hsv=(.5,.35,1.15),nor=.2,rough=(.05,.2))
    pbr('wall','white_stucco',2,box=True,hsv=(.5,.6,1.0),tint=(1,.975,.93),rough=(.75,1),bump=.0012)
    pbr('wall_warm','white_stucco',2,box=True,hsv=(.5,.6,.86),tint=(1,.9,.78),rough=(.75,1),bump=.0014)
    pbr('wall_sage','white_stucco',2,box=True,hsv=(.5,.6,.62),tint=(.86,.93,.8),rough=(.75,1),bump=.0014)
    flat('ceiling',(.86,.85,.83),.9); flat('trim',(.82,.81,.78),.4)
    flat('bronze',(.045,.036,.03),.38,.7); flat('brass',(.75,.5,.22),.24,1); flat('steel',(.62,.62,.62),.25,1)
    flat('black',(.012,.012,.013),.35); flat('screen',(.004,.004,.005),.06,coat=1); flat('mirror',(.93,.94,.94),.012,1)
    flat('ceramic',(.8,.77,.71),.32,coat=.3); flat('paper',(.83,.8,.73),.8); flat('dark_in',(.12,.075,.045),.7)
    flat('lamp_glow',(1,.72,.42),.5,emit=9); flat('spot',(1,.86,.68),.5,emit=22); flat('soil',(.03,.02,.013),.95); flat('concrete',(.42,.4,.37),.85)
    # thin glass: clear, with a reflection at an angle
    m=bpy.data.materials.new('glass'); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.remove(n['Principled BSDF'])
    f=n.new('ShaderNodeFresnel'); f.inputs[0].default_value=1.45; t=n.new('ShaderNodeBsdfTransparent'); t.inputs[0].default_value=(.96,.98,.97,1); g=n.new('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value=0; x=n.new('ShaderNodeMixShader')
    l.new(f.outputs[0],x.inputs[0]); l.new(t.outputs[0],x.inputs[1]); l.new(g.outputs[0],x.inputs[2]); l.new(x.outputs[0],n['Material Output'].inputs[0]); MATS['glass']=m
    for name,col,clear in (('sheer',(.95,.94,.9),.38),('drape',(.8,.74,.65),0),('shade',(.93,.86,.74),0)):
        m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; n.remove(n['Principled BSDF'])
        d=n.new('ShaderNodeBsdfDiffuse'); t=n.new('ShaderNodeBsdfTranslucent'); d.inputs[0].default_value=t.inputs[0].default_value=(*col,1); x=n.new('ShaderNodeMixShader'); x.inputs[0].default_value=.5 if name!='drape' else .3
        l.new(d.outputs[0],x.inputs[1]); l.new(t.outputs[0],x.inputs[2]); o=x.outputs[0]
        co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(3.7,)*3; tn=n.new('ShaderNodeTexImage'); tn.image=img(PH+'tex/rough_linen/nor.jpg',True); nm=n.new('ShaderNodeNormalMap'); nm.inputs[0].default_value=.8
        l.new(co.outputs['UV'],mp.inputs[0]); l.new(mp.outputs[0],tn.inputs[0]); l.new(tn.outputs[0],nm.inputs[1]); l.new(nm.outputs[0],d.inputs['Normal'])
        if clear:
            tr=n.new('ShaderNodeBsdfTransparent'); y=n.new('ShaderNodeMixShader'); y.inputs[0].default_value=clear; l.new(o,y.inputs[1]); l.new(tr.outputs[0],y.inputs[2]); o=y.outputs[0]
        l.new(o,n['Material Output'].inputs[0]); MATS[name]=m
    cane()

def cane():
    import numpy as np
    N=256; y,x=np.mgrid[0:N,0:N]/N
    def strand(d,w): d=np.abs((d+.5)%1-.5); return np.clip(1-(d/w)**2,0,1)
    h=np.zeros((N,N))
    for o in (-.09,.09):
        h=np.maximum(h,strand(x-.0+o,.055)*(.75+.25*np.cos(2*np.pi*y))); h=np.maximum(h,strand(y+o,.055)*(.75+.25*np.sin(2*np.pi*x)))
    h=np.maximum(h,.9*strand((x+y),.075)); h=np.maximum(h,.9*strand((x-y),.075))
    a=(h>.04).astype(float); im=bpy.data.images.new('cane',N,N,alpha=True,float_buffer=False)
    col=np.stack([.88*(.5+.5*h),.79*(.5+.5*h),.65*(.5+.5*h),a],-1); im.pixels=col.astype('float32').ravel(); im.pack()
    m,n,l,b=nodes('cane'); co=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1/.013,)*3; t=n.new('ShaderNodeTexImage'); t.image=im
    l.new(co.outputs['UV'],mp.inputs[0]); l.new(mp.outputs[0],t.inputs[0]); l.new(t.outputs[0],b.inputs['Base Color']); l.new(t.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=.5; MATS['cane']=m

def obj(name, bm, mat, smooth=True):
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); bpy.context.scene.collection.objects.link(o)
    me.materials.append(MATS[mat]); 
    if smooth: me.shade_smooth()
    return o

def board(size, loc=(0,0,0), rot=(0,0,0), grain=None, bev=.0025, mat='wood', taper=1, tz=0, bend=0, bax=1, segs=2):
    """A piece of wood: grain along its longest side, softened edges, its own place in the scan."""
    size=Vector(size); g=grain if grain is not None else max(range(3),key=lambda i:size[i])
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1)
    if bend:
        e=[e for e in bm.edges if abs((e.verts[0].co-e.verts[1].co)[g])>.5]; bmesh.ops.subdivide_edges(bm,edges=e,cuts=14)
    for v in bm.verts: v.co=Vector(v.co[i]*size[i] for i in range(3))
    b=min(bev,min(size)*.45)
    if b>0:
        e=[e for e in bm.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>.5]; bmesh.ops.bevel(bm,geom=e,offset=b,segments=segs,profile=.5,affect='EDGES')
    uv=bm.loops.layers.uv.new(); ou,ov=random.random()*3,random.random()*3
    for f in bm.faces:
        n=max(range(3),key=lambda i:abs(f.normal[i])); a=[i for i in range(3) if i!=n]
        ua,va=(g,[i for i in a if i!=g][0]) if n!=g else (a[0],a[1])
        for lo in f.loops: lo[uv].uv=(lo.vert.co[ua]+ou+.37*n, lo.vert.co[va]+ov+.21*n)
    if taper!=1:
        for v in bm.verts:
            k=taper+(1-taper)*(v.co.z/size.z+.5); v.co.x*=k; v.co.y*=k
    if bend:
        h=size[g]/2
        for v in bm.verts: v.co[bax]+=bend*(1-(v.co[g]/h)**2)
    bm.transform(Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4()); o=obj('b',bm,mat,b>0)
    if b<=0: return o
    w=o.modifiers.new('w','WEIGHTED_NORMAL'); w.keep_sharp=False
    return o
def lathe(profile, loc=(0,0,0), mat='ceramic', n=40):
    bm=bmesh.new(); vs=[bm.verts.new((r,0,z)) for r,z in profile]; es=[bm.edges.new(p) for p in zip(vs,vs[1:])]
    bmesh.ops.spin(bm,geom=vs+es,cent=(0,0,0),axis=(0,0,1),dvec=(0,0,0),angle=2*math.pi,steps=n,use_merge=True); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
    uv=bm.loops.layers.uv.new()
    for f in bm.faces:
        for lo in f.loops: c=lo.vert.co; lo[uv].uv=(math.atan2(c.y,c.x)*.1,c.z)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.transform(Matrix.Translation(loc)); return obj('l',bm,mat)
def rod(r,a,b,mat='brass',n=16):
    a,b=Vector(a),Vector(b); d=b-a; bm=bmesh.new(); bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=d.length); bm.loops.layers.uv.new()
    bm.transform(Matrix.Translation((a+b)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4()); o=obj('r',bm,mat,False); return o
def plane(w,h,loc,rot=(0,0,0),mat='glass'):
    bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=1,y_segments=1,size=.5); uv=bm.loops.layers.uv.new()
    for v in bm.verts: v.co.x*=w; v.co.y*=h
    for f in bm.faces:
        for lo in f.loops: lo[uv].uv=lo.vert.co.xy
    bm.transform(Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4()); return obj('p',bm,mat,False)

def apply_mods(o):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); o.modifiers.clear(); o.data=me; return o
def group(objs, loc=(0,0,0), rz=0, pid=0, name='g'):
    """Joins the parts of one piece of furniture and puts it in the room."""
    objs=[o for o in objs if o]
    for o in objs:
        if o.modifiers: apply_mods(o)
        o.data.transform(o.matrix_world); o.matrix_world=Matrix()
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1: bpy.ops.object.join()
    o=objs[0]; o.name=name; o.location=loc; o.rotation_euler=(0,0,rz); o.pass_index=pid; bpy.context.view_layer.update(); return o
def copy(o, loc, rz=0):
    c=o.copy(); bpy.context.scene.collection.objects.link(c); c.location=loc; c.rotation_euler=(0,0,rz); bpy.context.view_layer.update(); return c

def simulate(o, frames, gravity=1, pressure=0, shrink=0, bend=.5, stiff=15, mass=.3, selfc=False, damp=0):
    sc=bpy.context.scene; sc.frame_start=1; sc.frame_end=frames; sc.frame_set(1)
    m=o.modifiers.new('c','CLOTH'); s=m.settings; s.quality=7; s.mass=mass; s.bending_stiffness=bend; s.tension_stiffness=s.compression_stiffness=s.shear_stiffness=stiff
    s.effector_weights.gravity=gravity; s.shrink_min=shrink; s.air_damping=1+damp
    if pressure: s.use_pressure=True; s.uniform_pressure_force=pressure
    m.collision_settings.distance_min=.004; m.collision_settings.use_self_collision=selfc; m.collision_settings.self_distance_min=.004
    m.point_cache.frame_start=1; m.point_cache.frame_end=frames
    for f in range(1,frames+1): sc.frame_set(f)
    apply_mods(o); sc.frame_set(1); return o
def solid(o):
    c=o.modifiers.new('k','COLLISION'); o.collision.thickness_outer=.006; o.collision.cloth_friction=12; return c

CUSH={}
def cushion(w,d,h,mat='linen',puff=6,shrink=-.03,cell=.022,seed=0,corner=0):
    """Fabric over a filling, inflated so that it creases on its own. Centre at the origin."""
    key=(w,d,h,puff,shrink,seed,corner)
    if key not in CUSH:
        bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); dims=(w,d,h)
        for ax in range(3):
            e=[e for e in bm.edges if abs((e.verts[0].co-e.verts[1].co)[ax])>.99]
            k=max(1,round(dims[ax]/cell)-1)
            if ax==2: k=max(1,round(h/cell)-1) if h>.05 else 1
            bmesh.ops.subdivide_edges(bm,edges=[x for x in bm.edges if abs((x.verts[0].co-x.verts[1].co)[ax])>.99],cuts=k,use_grid_fill=True)
        rnd=random.Random(seed)
        for v in bm.verts:
            u=v.co*2; v.co=Vector((v.co.x*w,v.co.y*d,v.co.z*h)); v.co+=Vector(rnd.uniform(-1,1) for _ in range(3))*.0015
            if corner: v.co.x*=1-corner*(u.y**2); v.co.y*=1-corner*(u.x**2)
        uv=bm.loops.layers.uv.new()
        for f in bm.faces:
            n=max(range(3),key=lambda i:abs(f.normal[i])); a=[i for i in range(3) if i!=n]
            for lo in f.loops: lo[uv].uv=(lo.vert.co[a[0]],lo.vert.co[a[1]])
        bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
        o=obj('cush',bm,mat); simulate(o,26,gravity=0,pressure=puff,shrink=shrink,bend=.6,stiff=22)
        q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=1; apply_mods(o); CUSH[key]=o.data; bpy.data.objects.remove(o)
    me=CUSH[key].copy(); me.materials.clear(); me.materials.append(MATS[mat]); me.shade_smooth(); o=bpy.data.objects.new('cush',me); bpy.context.scene.collection.objects.link(o); return o
def at(o,loc,rot=(0,0,0)):
    o.data.transform(Matrix.Translation(loc)@Euler(rot).to_matrix().to_4x4()); return o

def gltf(name, loc=(0,0,0), rz=0, scale=1, keep=None, center=True, pid=0):
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=PH+f'mod/{name}/{name}.gltf'); new=[o for o in bpy.data.objects if o not in before]
    ms=[o for o in new if o.type=='MESH' and (keep is None or keep(o.name))]; mats={o:o.matrix_world.copy() for o in ms}
    for o in ms: o.parent=None; o.matrix_world=mats[o]
    for o in new:
        if o not in ms: bpy.data.objects.remove(o)
    bpy.context.view_layer.update()
    for o in ms: o.data=o.data.copy(); o.data.transform(o.matrix_world); o.matrix_world=Matrix()
    o=group(ms,name=name)
    if center:
        v=[x.co for x in o.data.vertices]; cx=(min(a.x for a in v)+max(a.x for a in v))/2; cy=(min(a.y for a in v)+max(a.y for a in v))/2; cz=min(a.z for a in v); o.data.transform(Matrix.Translation((-cx,-cy,-cz)))
    o.location=loc; o.rotation_euler=(0,0,rz); o.scale=(scale,)*3; o.pass_index=pid; return o

# ---------- Room ----------
def wall(a,b,h,openings=(),mat='wall',t=.22):
    """From a to b (room on the left side), with openings (from, to, bottom, top)."""
    a,b=Vector((*a,0)),Vector((*b,0)); L=(b-a).length; ang=math.atan2(b.y-a.y,b.x-a.x); xs=sorted({0,L,*[x for o in openings for x in o[:2]]}); parts=[]
    for x0,x1 in zip(xs,xs[1:]):
        op=[o for o in openings if o[0]<=x0+1e-6 and o[1]>=x1-1e-6]
        for z0,z1 in ([(0,h)] if not op else [(0,op[0][2]),(op[0][3],h)]):
            if z1-z0>.001: parts.append(board((x1-x0,t,z1-z0),((x0+x1)/2,-t/2,(z0+z1)/2),bev=0,mat=mat))
    if not openings or True:
        for x0,x1 in zip(xs,xs[1:]):
            if not [o for o in openings if o[0]<=x0+1e-6 and o[1]>=x1-1e-6 and o[2]<.01]: parts.append(board((x1-x0,.014,.1),((x0+x1)/2,.007,.05),bev=.003,mat='trim'))
    g=group(parts,(a.x,a.y,0),ang,name='wall'); return g
def shell(W,D,H,floor,walls):
    x,y=W/2,D/2; plane(W+.6,D+.6,(0,0,0),mat=floor); c=plane(W+.6,D+.6,(0,0,H),(math.pi,0,0),mat='ceiling')
    co=[(-x,-y),(x,-y),(x,y),(-x,y)]
    for i,k in enumerate('SENW'): wall(co[i],co[(i+1)%4],H,*walls.get(k,((),'wall')))
    # cornice (two sides stop short of the corners: faces in the same place render black)
    for i in range(4):
        a,b=Vector(co[i]),Vector(co[(i+1)%4]); L=(b-a).length; e=i%2; group([board((L-.14*e,.07,.03),(L/2,.035,H-.015),mat='trim'),board((L-.06*e,.03,.07),(L/2,.015,H-.035),mat='trim')],(a.x,a.y,0),math.atan2(b.y-a.y,b.x-a.x))
def window(L,h,z,panes,frame='bronze'):
    """In a wall opening: origin at its left end, inside face at y=0."""
    p=[]; f=.055
    for zz in (z+f/2,z+h-f/2): p.append(board((L,.09,f),(L/2,-.11,zz),mat=frame))
    for i in range(panes+1): p.append(board((f,.09,h),(min(max(i*L/panes,f/2),L-f/2),-.11,z+h/2),mat=frame))
    if z>.05: p.append(board((L+.1,.26,.03),(L/2,-.08,z-.015),mat='trim'))
    return p
def curtain(w,h,mat='drape',folds=None,depth=.05,seed=1):
    """Hangs from y=0, x 0..w. Folds are uneven and open towards the floor."""
    r=random.Random(seed); folds=folds or max(3,round(w/.105)); nx,nz=folds*14,46; bm=bmesh.new(); uv=bm.loops.layers.uv.new(); ph=[r.uniform(-.5,.5) for _ in range(folds+2)]; am=[r.uniform(.65,1.2) for _ in range(folds+2)]
    g=[[None]*(nz+1) for _ in range(nx+1)]
    for i in range(nx+1):
        t=i/nx*folds; k=int(min(t,folds-1)); f=t-k
        a=am[k]*(1-f)+am[k+1]*f; p=ph[k]*(1-f)+ph[k+1]*f
        for j in range(nz+1):
            z=j/nz; low=(1-z); s=math.sin(2*math.pi*t+p*low); y=depth*a*(.55+.45*low)*(s+.25*math.sin(4*math.pi*t+3*p)); x=w*i/nx+.012*low*math.cos(2*math.pi*t+p)*a+.02*low*low*math.sin(t*1.3)
            g[i][j]=bm.verts.new((x,y+.006*math.sin(7*z+t),z*h+.012))
    for i in range(nx):
        for j in range(nz):
            f=bm.faces.new((g[i][j],g[i+1][j],g[i+1][j+1],g[i][j+1]))
            for lo,(a,b) in zip(f.loops,((i,j),(i+1,j),(i+1,j+1),(i,j+1))): lo[uv].uv=(a/nx*w*2,b/nz*h)
    return obj('curtain',bm,mat)
def light(kind,loc,rot=(0,0,0),power=100,size=1,size_y=None,col=(1,1,1),portal=False,angle=None):
    l=bpy.data.lights.new('l',kind); l.energy=power; l.color=col
    if kind=='AREA':
        l.size=size
        if size_y: l.shape='RECTANGLE'; l.size_y=size_y
        l.cycles.is_portal=portal
    elif kind in('POINT','SPOT'): l.shadow_soft_size=size
    if angle: l.angle=angle
    o=bpy.data.objects.new('l',l); o.location=loc; o.rotation_euler=rot; bpy.context.scene.collection.objects.link(o); return o
def daylight(loc,w,h,power):
    o=light('AREA',loc,(-math.pi/2,0,0),power,w,h,(.93,.97,1)); o.visible_camera=False; o.visible_glossy=False; return o
def world(hdri,rot,strength):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; n=w.node_tree.nodes; l=w.node_tree.links; e=n.new('ShaderNodeTexEnvironment'); e.image=img(PH+f'hdri/{hdri}.hdr'); m=n.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value=(0,0,rot); c=n.new('ShaderNodeTexCoord')
    l.new(c.outputs['Generated'],m.inputs[0]); l.new(m.outputs[0],e.inputs[0]); l.new(e.outputs[0],n['Background'].inputs[0]); n['Background'].inputs[1].default_value=strength
