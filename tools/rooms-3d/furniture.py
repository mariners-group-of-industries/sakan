"""The furniture we sell, at its real size, and the things around it. The number in each comment is the product id."""
from kit import *
P=math.pi
def leg(x,y,h,s=.04,taper=.62,z=0,**k): return board((s,s,h),(x,y,z+h/2),taper=taper,**k)
def rug(w,d,loc,rz=0,mat='rug'):
    o=board((w,d,.016),(0,0,.009),bev=.006,mat=mat); return group([o],loc,rz,name='rug')

def sofa(seats,loc,rz):                                   # 9: open frame, slatted back, loose cushions
    W=.62*seats+.16; D=.8; p=[]; sh=.30
    for s in(-1,1):
        x=s*(W/2-.025)
        p+=[board((.042,.058,.6),(x,-D/2+.07,.3),rot=(-.07,0,0),taper=.7), board((.042,.06,.8),(x,D/2-.12,.385),rot=(-.24,0,0),taper=.78),
            board((.062,.8,.028),(x,-.02,.605),rot=(.045,0,0),bev=.011,segs=4,bend=.012,bax=2), board((.034,.62,.06),(x,-.02,sh-.02),rot=(.06,0,0))]
    p+=[board((W-.05,.036,.075),(0,-D/2+.1,sh)),board((W-.05,.036,.06),(0,D/2-.2,sh-.04)),board((W-.02,.034,.06),(0,D/2-.01,.80),rot=(-.24,0,0),bev=.01,segs=3)]
    n=round((W-.1)/.085)
    for i in range(n): p.append(board((.02,.014,.46),(-W/2+.07+(W-.14)*i/(n-1),D/2-.075,.55),rot=(-.24,0,0)))
    for i in range(7): p.append(board((W-.08,.045,.014),(0,-D/2+.15+i*.082,sh+.03-i*.006),rot=(.06,0,0)))
    cw=(W-.11)/seats
    for i in range(seats):
        x=-W/2+.055+cw*(i+.5)
        p.append(at(cushion(round(cw-.012,3),.62,.115,'linen',5,-.02,seed=i+seats*3),(x,-.045,sh+.105),(.06,0,0)))
        p.append(at(cushion(round(cw-.03,3),.46,.10,'linen',7,-.03,seed=i+9+seats),(x,.215,sh+.36),(P/2-.27,0,0)))
    return group(p,loc,rz,9,'sofa')
def scatter(mat,loc,rot,s=.43,seed=1): return group([at(cushion(s,s,.03,mat,9,-.06,seed=seed,corner=.06),(0,0,0),rot)],loc,0,9,'pillow')
def tea_table(loc,rz):                                    # 10: rounded loop with a shelf
    L,W,H=3.5*FT,2*FT,1.5*FT; p=[]; t=.05
    p+=[board((L,W,t),(0,0,H-t/2),bev=.018,segs=5),board((L-.02,W-.02,.042),(0,0,.125),bev=.012,segs=4)]
    for s in(-1,1): 
        p+=[board((t,W-.004,H-.1),(s*(L/2-t/2),0,(H+.1)/2-.012),grain=2,bev=.018,segs=5)]
        for u in(-1,1): p.append(board((.1,.07,.105),(s*(L/2-.17),u*(W/2-.08),.0525),grain=2))
        for z in(H-t,.146):                               # quarter rounds in the corners
            bm=bmesh.new(); r=.075; k=1 if z<.2 else -1; pts=[(0,0)]+[(r-r*math.sin(a),r-r*math.cos(a)) for a in [P/2*i/10 for i in range(11)]]; uv=bm.loops.layers.uv.new()
            f=bm.faces.new([bm.verts.new((s*(L/2-t+.001-a),-(W-.03)/2,z+k*b)) for a,b in pts]); e=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,verts=[v for v in e['geom'] if isinstance(v,bmesh.types.BMVert)],vec=(0,W-.03,0)); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
            for f in bm.faces:
                for lo in f.loops: lo[uv].uv=(lo.vert.co.y+.3*k,lo.vert.co.x+lo.vert.co.z)
            p.append(obj('q',bm,'wood',False))
    return group(p,loc,rz,10,'tea')
def drawer(w,h,x,z,y,pull=None,t=.02,slab=True):
    p=[board((w-.005,t,h-.005),(x,y-t/2,z),grain=0,bev=.002)] if slab else []
    if pull=='knob': p+=[lathe([(0,.022),(.009,.021),(.012,.014),(.007,.006),(.006,0)],mat='brass',n=20)]; p[-1].data.transform(Matrix.Translation((x,y-t,z))@Euler((P/2,0,0)).to_matrix().to_4x4())
    if pull=='bar': p+=[rod(.005,(x-.06,y-t-.024,z),(x+.06,y-t-.024,z)),rod(.004,(x-.045,y-t,z),(x-.045,y-t-.024,z)),rod(.004,(x+.045,y-t,z),(x+.045,y-t-.024,z))]
    return p
def nightstand(loc,rz,pid=13):                            # 13: two drawers, finger pull, low shelf
    W,D,H=1.6*FT,1.4*FT,1.8*FT; p=[board((W,D,.022),(0,0,H-.011),bev=.004)]; b=.235; y=-D/2
    for s in(-1,1):
        for u in(-1,1): p.append(board((.036,.036,H-.022),(s*(W/2-.02),u*(D/2-.02),(H-.022)/2),taper=.7))
        p.append(board((.018,D-.05,b),(s*(W/2-.014),0,H-.022-b/2),grain=1))
    p+=[board((W-.06,.014,b),(0,D/2-.02,H-.022-b/2),grain=0),board((W-.07,D-.03,.012),(0,0,H-.022-b)),board((W-.05,D-.05,.018),(0,0,.17),grain=0),board((W-.08,.01,b-.01),(0,y+.035,H-.022-b/2),mat='dark_in')]
    h=(b-.012)/2; p+=drawer(W-.082,h-.006,0,H-.028-h/2,y+.03); p+=drawer(W-.082,h-.006,0,H-.034-h*1.5,y+.03)
    p+=[board((.15,.012,.014),(0,y+.012,H-.031-h),mat='dark_in')]
    return group(p,loc,rz,pid,'nightstand')
def bed(loc,rz):                                          # 1: slatted headboard, tapered feet
    W,L=6*FT,7*FT; p=[]; hy=L/2-.03
    for s in(-1,1): p+=[board((.065,.055,1.12),(s*(W/2+.02),hy,.56),taper=.85),board((.075,.075,.34),(s*(W/2+.015),-L/2+.02,.17),taper=.6),board((.03,L-.1,.13),(s*(W/2+.02),0,.26))]
    p+=[board((W+.1,.05,.075),(0,hy,1.12),bev=.006),board((W-.02,.035,.09),(0,hy,.52)),board((W-.02,.034,.14),(0,-L/2+.02,.255))]
    n=25
    for i in range(n): p.append(board((.028,.016,.54),(-W/2+.055+(W-.11)*i/(n-1),hy,.82)))
    for i in range(9): p.append(board((W-.02,.09,.018),(0,-L/2+.18+i*.225,.30)))
    base=group(p,loc,rz,1,'bed'); M=base.matrix_world.copy()
    mw,ml,mz=W-.07,L-.13,.315; mt=.23
    mat=board((mw,ml,mt),(0,-.02,mz+mt/2),bev=.055,segs=6,mat='linen_white'); mat.pass_index=1
    apply_mods(mat); solid(mat); bpy.context.view_layer.update()
    top=mz+mt
    def sheet(w,l,cx,cy,z,m,frames,cell=.02,seed=4,fold=None):
        nx,ny=int(w/cell),int(l/cell); bm=bmesh.new(); bmesh.ops.create_grid(bm,x_segments=nx,y_segments=ny,size=.5); uv=bm.loops.layers.uv.new(); r=random.Random(seed); f1,f2,f3=[r.uniform(0,6) for _ in range(3)]
        for f in bm.faces:
            for lo in f.loops: lo[uv].uv=(lo.vert.co.x*w,lo.vert.co.y*l)
        for v in bm.verts:
            x,y=v.co.x*w,v.co.y*l; v.co=Vector((cx+x+.01*math.sin(9*y+f1),cy+y+.01*math.sin(8*x+f2),z+.012*math.sin(7*x+f1)*math.sin(6*y+f3)+.006*math.sin(19*x+11*y+f2)))
        o=obj('sheet',bm,m); simulate(o,frames,shrink=-.035,bend=.25,stiff=10,mass=.35,selfc=True); return o
    duvet=sheet(W+.52,1.62,0,-L/2+.02+.70,top+.05,'linen_white',46)
    t=duvet.modifiers.new('t','SOLIDIFY'); t.thickness=.022; t.offset=1; q=duvet.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=1; apply_mods(duvet); solid(duvet)
    throw=sheet(W+.50,.72,0,-L/2+.5,top+.16,'linen_sand',44,.018,11)
    t=throw.modifiers.new('t','SOLIDIFY'); t.thickness=.007; t.offset=1; q=throw.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=1; apply_mods(throw)
    soft=[mat,duvet,throw]
    for i,(x,m,yy,tilt,sd) in enumerate([(-.45,'linen_white',.89,1.12,3),(.45,'linen_white',.89,1.1,5),(-.42,'linen_sand',.70,.95,6),(.44,'linen_sand',.69,.98,8)]):
        soft.append(at(cushion(.70 if i<2 else .62,.46 if i<2 else .42,.04,m,10,-.05,seed=sd,corner=.05),(x,yy-.02,top+.245-(.03 if i>1 else 0)),(tilt,0,.04*(-1)**i)))
    for o in soft: o.modifiers.clear()
    g=group(soft,(0,0,0),0,1,'bedding'); g.matrix_world=M; return base
def dressing(loc,rz):                                     # 6: table, tall mirror, stool
    W,D=3*FT,1.5*FT; H=.76; p=[board((W,D,.022),(0,0,H-.011),bev=.005)]; y=-D/2
    for s in(-1,1):
        for u in(-1,1): p+=[board((.036,.036,H-.022),(s*(W/2-.035),u*(D/2-.035),(H-.022)/2),taper=.55),rod(.0125,(s*(W/2-.035),u*(D/2-.035),0),(s*(W/2-.035),u*(D/2-.035),.045))]
        p.append(board((.018,D-.09,.11),(s*(W/2-.035),0,H-.077)))
    p+=[board((W-.09,.016,.11),(0,D/2-.035,H-.077)),board((W-.09,.012,.1),(0,y+.06,H-.075),mat='dark_in')]
    for s in(-1,1): p+=drawer((W-.095)/2,.1,s*(W-.095)/4,H-.075,y+.045,'knob')
    mw,mh=.52,5.5*FT-H-.02; my=D/2-.06; z=H+mh/2+.01
    for s in(-1,1): p+=[board((.04,.03,mh),(s*(mw/2-.02),my,z)),board((mw-.075,.03,.04),(0,my,z+s*(mh/2-.02)))]
    p+=[plane(mw-.07,mh-.07,(0,my-.006,z),(P/2,0,0),'mirror'),board((mw-.02,.008,mh-.02),(0,my+.012,z),mat='dark_in')]
    sx,sy=0,y-.16
    p.append(board((.44,.32,.05),(sx,sy,.40)))
    for s in(-1,1):
        for u in(-1,1): p.append(board((.034,.034,.38),(sx+s*.2,sy+u*.14,.19),taper=.65))
    p.append(at(cushion(.445,.325,.075,'linen',6,-.02,seed=21),(sx,sy,.465)))
    return group(p,loc,rz,6,'dressing')
def almirah(loc,rz):                                      # 4: three doors with cane panels
    W,D,H=5*FT,2*FT,6.5*FT; p=[]; b=.12; y=-D/2
    for s in(-1,1):
        p.append(board((.024,D-.02,H-b),(s*(W/2-.012),.01,b+(H-b)/2),grain=2))
        for u in(-1,1): p.append(board((.045,.045,b),(s*(W/2-.07),u*(D/2-.07),b/2),taper=.65))
    p+=[board((W+.02,D+.01,.028),(0,0,H-.002),bev=.005),board((W-.04,D-.03,.024),(0,.01,b+.012)),board((W-.05,.01,H-b),(0,D/2-.01,b+(H-b)/2),grain=2,mat='dark_in')]
    dw=(W-.052)/3; dh=H-b-.05; z=b+.03+dh/2; f=.06
    for i in range(3):
        x=-W/2+.026+dw*(i+.5); w=dw-.004
        for s in(-1,1): p+=[board((f,.022,dh),(x+s*(w/2-f/2),y+.011,z)),board((w-2*f,.022,f+.01),(x,y+.011,z+s*(dh/2-f/2)))]
        p+=[board((w-2*f,.02,.05),(x,y+.012,z)),plane(w-2*f+.01,dh-2*f,(x,y+.016,z),(P/2,0,0),'cane'),board((w-.02,.008,dh-.02),(x,y+.03,z),grain=2,mat='dark_in')]
    for x in(-W/2+.026+dw-.03,-W/2+.026+dw+.03,W/2-.026-dw+.03):
        k=lathe([(0,.026),(.012,.025),(.015,.017),(.008,.007),(.007,0)],mat='brass',n=24); k.data.transform(Matrix.Translation((x,y,z-.02))@Euler((P/2,0,0)).to_matrix().to_4x4()); p.append(k)
    return group(p,loc,rz,4,'almirah')
def door(loc,rz):                                         # 39 in its frame: flat slab with a lever
    W,H=3.0*FT,6.9*FT; p=[board((W,.04,H/4-.0012),(0,.02,H/8+i*H/4),grain=0,bev=.0015) for i in range(4)]
    for s in(-1,1): p+=[board((.07,.09,H+.002),(s*(W/2+.038),.02,H/2)),]
    p+=[board((W+.146,.09,.07),(0,.02,H+.038)),board((W+.3,.01,H+.25),(0,.15,(H+.25)/2),mat='wall',bev=0)]
    x=W/2-.065; p+=[board((.045,.008,.16),(x,-.004,1.0),mat='steel',bev=.003),rod(.009,(x,-.008,1.03),(x,-.05,1.03),'steel'),board((.125,.014,.02),(x-.05,-.055,1.03),mat='steel',bev=.006,segs=4)]
    return group(p,loc,rz,39,'door')
def console(loc,rz):                                      # 12: TV cabinet, two doors and open bay
    W,D,H=5*FT,1.5*FT,1.8*FT; b=.14; y=-D/2; p=[board((W,D,.024),(0,0,H-.012),bev=.005),board((W-.03,D-.02,.022),(0,.005,b+.011))]
    for s in(-1,1):
        p.append(board((.022,D-.02,H-b-.024),(s*(W/2-.02),.005,b+(H-b-.024)/2),grain=2))
        for u in(-1,1): p.append(board((.04,.04,b),(s*(W/2-.12),u*(D/2-.07),b/2),taper=.6,rot=(0,-s*.12,0)))
    h=H-b-.05; z=b+.022+h/2; bw=.5; dw=(W-.045-bw)/2
    p.append(board((W-.05,.01,h),(0,D/2-.02,z),mat='dark_in'))
    for s in(-1,1):
        p.append(board((.02,D-.03,h),(s*bw/2,.005,z),grain=2)); x=s*(bw/2+dw/2+.01)
        p.append(board((dw-.006,.02,h-.006),(x,y+.012,z),grain=0)); n=round((dw-.03)/.024)
        for i in range(n): p.append(board((.013,.01,h-.03),(x-dw/2+.02+(dw-.04)*i/(n-1),y-.002,z),bev=.003))
    p.append(board((bw-.02,D-.05,.016),(0,.01,z)))
    p+=[board((.34,.2,.045),(0,-.02,z+.032),mat='black',bev=.006),board((.2,.15,.02),(-.09,-.02,b+.034),mat='paper'),board((.21,.155,.022),(-.09,-.02,b+.055),mat='linen_olive',bev=.002)]
    return group(p,loc,rz,12,'console')
def tv(loc,rz,w=1.24):
    h=w*.5625; return group([board((w+.012,.03,h+.012),(0,0,h/2),mat='black',bev=.004),plane(w,h,(0,-.0155,h/2),(P/2,0,0),'screen')],loc,rz,0,'tv')
def bookshelf(loc,rz):                                    # 14
    W,D,H=3*FT,1.2*FT,5.5*FT; p=[]
    for s in(-1,1):
        for u in(-1,1): p.append(board((.048,.048,H),(s*(W/2-.024),u*(D/2-.024),H/2)))
        for z in(.17,H-.03): p.append(board((.03,D-.09,.05),(s*(W/2-.024),0,z)))
    zs=[.17,.55,.93,1.31,H-.02]
    for z in zs: p+=[board((W-.01,D-.012,.024),(0,0,z),grain=0),board((W-.095,.022,.045),(0,-D/2+.02,z-.022)),board((W-.095,.022,.045),(0,D/2-.02,z-.022))]
    return group(p,loc,rz,14,'bookshelf'),[z+.012 for z in zs]
def glazed(W,D,H,pid,cols,rows,loc,rz,base=0,crown=True):  # 30, 31: glazed doors, moulded top, plinth
    p=[]; y=-D/2; z0=.1; t=.024
    p+=[board((W+.03,D+.02,.05),(0,0,.05),bev=.006),board((W+.012,D+.01,.02),(0,0,.085),bev=.006)]
    for s in(-1,1): p.append(board((t,D-.01,H-z0-.06),(s*(W/2-t/2),0,z0+(H-z0-.06)/2),grain=2))
    p.append(board((W-.02,.012,H-z0-.06),(0,D/2-.012,z0+(H-z0-.06)/2),grain=2))
    if crown: p+=[board((W+.02,D+.015,.05),(0,0,H-.085),bev=.006),board((W+.05,D+.03,.03),(0,0,H-.05),bev=.012,segs=4),board((W+.085,D+.05,.026),(0,0,H-.018),bev=.006)]
    top=H-.11; gz0=z0+base; gh=top-gz0; shelves=[]
    if base:
        p.append(board((W-.04,D-.03,.022),(0,0,gz0),grain=0)); n=2; dw=(W-.052)/n
        for i in range(n):
            x=-W/2+.026+dw*(i+.5); w=dw-.004; h=base-.03; z=z0+.005+h/2; f=.06
            for s in(-1,1): p+=[board((f,.02,h),(x+s*(w/2-f/2),y+.01,z)),board((w-2*f,.02,f),(x,y+.01,z+s*(h/2-f/2)))]
            p+=[board((w-2*f+.01,.012,h-2*f+.01),(x,y+.016,z),grain=2)]; p+=drawer(.02,.02,x+(1-2*i)*(w/2-.03),z+h*.25,y+.02,'knob',slab=False)
    dw=(W-.052)/cols; f=.05; z=gz0+.012+(gh-.012)/2; h=gh-.016
    for i in range(cols):
        x=-W/2+.026+dw*(i+.5); w=dw-.004
        for s in(-1,1): p+=[board((f,.022,h),(x+s*(w/2-f/2),y+.011,z)),board((w-2*f,.022,f),(x,y+.011,z+s*(h/2-f/2)))]
        for r in range(1,rows): p.append(board((w-2*f+.002,.016,.016),(x,y+.011,z-h/2+f+(h-2*f)*r/rows)))
        p.append(board((.016,.016,h-2*f+.002),(x,y+.011,z))); p.append(plane(w-2*f+.004,h-2*f+.004,(x,y+.013,z),(P/2,0,0),'glass'))
        s=1 if i<cols/2 else -1; p+=drawer(.02,.02,x+s*(w/2-.025),z,y+.02,'knob',slab=False)
    for r in range(rows):
        zz=z-h/2+f+(h-2*f)*r/rows
        if r: p.append(board((W-.05,D-.06,.018),(0,.008,zz),grain=0))
        shelves.append((zz if r else gz0)+.011)
    return group(p,loc,rz,pid,'cabinet'),shelves
def chair(pid=7):
    p=[]; w,d=.45,.43; sh=.44; r=.17
    for s in(-1,1):
        x=s*(w/2-.02); p+=[board((.036,.036,sh),(x,-d/2+.02,sh/2),taper=.72),board((.036,.04,sh+.01),(x,d/2-.02,sh/2),taper=.8,rot=(.05,0,0)),
            board((.034,.036,.6),(x,d/2-.02+math.sin(r)*.285,sh+.285),rot=(-r,0,0),taper=1.0),board((.022,d-.06,.055),(x,0,sh-.035)),board((.018,d-.05,.024),(x,.005,.17))]
    p+=[board((w-.05,.022,.055),(0,-d/2+.02,sh-.035)),board((w-.05,.022,.055),(0,d/2-.02,sh-.035)),board((w-.05,.018,.024),(0,0,.17))]
    zt=sh+.555; yt=d/2-.02+math.sin(r)*.55
    p+=[board((w+.005,.024,.085),(0,yt,zt),rot=(-r,0,0),bev=.009,segs=3,bend=.026),board((w-.06,.02,.04),(0,d/2-.02+math.sin(r)*.13,sh+.13),rot=(-r,0,0),bend=.022)]
    for i in range(6):
        x=-w/2+.075+(w-.15)*i/5; k=.024*(1-(x/(w/2))**2); p.append(board((.026,.011,.42),(x,d/2-.02+math.sin(r)*.33+k,sh+.335),rot=(-r,0,0)))
    p.append(at(cushion(.44,.415,.045,'linen',6,-.02,seed=31),(0,-.005,sh+.016))); return group(p,(0,0,-9),0,pid,'chair')
def dining(loc,rz):                                       # 7
    L,W,H=5.5*FT,3*FT,.76; p=[]
    n=5
    for i in range(n): p.append(board((L,W/n-.0006,.03),(0,-W/2+W/n*(i+.5),H-.015),bev=.0012))
    for s in(-1,1):
        for u in(-1,1): p.append(board((.075,.075,H-.03),(s*(L/2-.06),u*(W/2-.06),(H-.03)/2),taper=.66))
        p.append(board((.024,W-.17,.085),(s*(L/2-.06),0,H-.073)))
    for u in(-1,1): p.append(board((L-.17,.024,.085),(0,u*(W/2-.06),H-.073)))
    t=group(p,loc,rz,7,'table'); M=Matrix.Translation(loc)@Matrix.Rotation(rz,4,'Z'); c=chair(); r=random.Random(3)
    for x,y,a in [(-.40,-.60,P),(.40,-.63,P),(-.40,.60,0),(.40,.61,0),(-1.02,0,P/2),(1.03,.02,-P/2)]:
        q=M@Vector((x,y,0)); copy(c,q,rz+a+r.uniform(-.05,.05))
    bpy.data.objects.remove(c); return t
def trolley(loc,rz):                                      # 24: two tiers on castors
    L,W,H=2.8*FT,1.6*FT,2.8*FT; p=[]
    for s in(-1,1):
        for u in(-1,1):
            x,y=s*(L/2-.06),u*(W/2-.025); p+=[board((.032,.032,H-.2),(x,y,.08+(H-.2)/2)),board((.02,.03,.04),(x,y,.07),mat='steel')]
            k=lathe([(0,-.011),(.028,-.011),(.032,-.006),(.032,.006),(.028,.011),(0,.011)],mat='black',n=24); k.data.transform(Matrix.Translation((x,y,.033))@Euler((P/2,0,0)).to_matrix().to_4x4()); p.append(k)
        p+=[board((.03,.036,.16),(s*(L/2-.045),-W/2+.025,H-.07),rot=(0,s*.18,0)),board((.03,.036,.16),(s*(L/2-.045),W/2-.025,H-.07),rot=(0,s*.18,0)),board((.034,W-.01,.03),(s*(L/2-.028),0,H-.0),bev=.012,segs=4)]
    zs=[.24,H-.14]
    for z in zs:
        p.append(board((L-.09,W-.04,.018),(0,0,z)))
        for u in(-1,1): p.append(board((L-.09,.014,.05),(0,u*(W/2-.025),z+.02)))
        for s in(-1,1): p.append(board((.014,W-.05,.05),(s*(L/2-.055),0,z+.02)))
    return group(p,loc,rz,24,'trolley'),[z+.009 for z in zs]
# ---------- Things on and around the furniture ----------
def table_lamp(loc,pid=0,s=1):
    p=[lathe([(0,0),(.055,0),(.062,.01),(.078,.06),(.082,.11),(.07,.16),(.04,.195),(.024,.215),(.022,.24),(0,.24)],mat='ceramic'),rod(.006,(0,0,.24),(0,0,.33)),lathe([(.135,.27),(.105,.47)],mat='shade'),lathe([(0,.36),(.02,.365),(.028,.39),(.02,.415),(0,.42)],mat='lamp_glow',n=20)]
    o=group(p,loc,0,pid,'lamp'); o.scale=(s,)*3; light('POINT',(loc[0],loc[1],loc[2]+.39*s),power=7,size=.03,col=(1,.7,.42)); return o
def plant(loc,h=1.5,which='d',rz=0,pot=.19):
    o=gltf('pachira_aquatica_01',(0,0,0),0,1,lambda n:n.endswith('_'+which) or ('_'+which+'.') in n); k=h/o.dimensions.z; o.scale=(k,)*3; o.location=(loc[0],loc[1],loc[2]+pot*1.55); o.rotation_euler=(0,0,rz)
    lathe_=[lathe([(0,0),(pot*.72,0),(pot*.76,.01),(pot,pot*1.75),(pot*.93,pot*1.75),(pot*.9,pot*1.5),(0,pot*1.5)],mat='ceramic'),lathe([(0,pot*1.56),(pot*.91,pot*1.55)],mat='soil')]; group(lathe_,loc,0,0,'pot'); return o
def books(loc,rz,n,start=0,pid=0,scale=1):
    g=gltf('book_encyclopedia_set_01',loc,rz,scale,lambda s:int(s[s.index('book',10)+4:][:2] if s[s.index('book',10)+4:][:2].isdigit() else 0) in range(start+1,start+n+1),pid=pid); return g
def plain_books(loc,rz,n,seed=1,pid=0,hmax=.24,d=.16):
    """A row of cloth-bound books in quiet colours."""
    r=random.Random(seed); p=[]; x=0; C=['linen','linen_sand','linen_olive','linen_white','linen_rust','paper']
    for i in range(n):
        t=r.uniform(.016,.036); h=r.uniform(hmax*.76,hmax); dd=r.uniform(d*.85,d); m=r.choice(C); lean=0 if i<n-1 else r.uniform(.1,.22); xx=x+t/2+(math.sin(lean)*h/2 if lean else 0)
        p+=[board((t,dd,h),(xx,0,h/2),mat=m,bev=.0015,rot=(0,-lean,0)),board((t-.005,dd-.004,h-.006),(xx,.004,h/2+.0032),mat='paper',bev=0,rot=(0,-lean,0))]; x+=t+.0012
    for o in p: o.data.transform(Matrix.Translation((-x/2,0,0)))
    return group(p,loc,rz,pid,'books')
def stack(loc,rz,seed=2,n=3,pid=0):
    r=random.Random(seed); p=[]; z=0
    for i in range(n):
        t=r.uniform(.018,.034); w=.29-.03*i; d=.215-.02*i; a=r.uniform(-.12,.12); m=['linen_olive','linen','linen_rust','linen_sand'][(i+seed)%4]
        p+=[board((w,d,.0025),(0,0,z+.00125),(0,0,a),mat=m,bev=.0008),board((w,d,.0025),(0,0,z+t),(0,0,a),mat=m,bev=.0008),board((w-.008,d-.006,t-.003),(0,.0,z+t/2),(0,0,a),mat='paper',bev=0)]; z+=t+.003
    return group(p,loc,rz,pid,'stack'),z
def picture(w,h,loc,rz,kind=0):
    """An abstract landscape in soft bands, framed."""
    import numpy as np
    N=256; y,x=np.mgrid[0:N,0:N]/N; r=np.random.default_rng(kind+4); hor=.42+.05*np.sin(3*x+kind)+.02*np.sin(11*x+kind*2); n=r.normal(size=(N,N)); 
    for _ in range(6): n=(n+np.roll(n,1,0)+np.roll(n,1,1)+np.roll(n,-1,1)*2)/3.2
    n=n/(n.std()+1e-6)*.02; sky=np.array([[.80,.74,.64],[.72,.73,.68],[.84,.72,.58]][kind%3]); land=np.array([[.42,.30,.18],[.26,.30,.22],[.47,.24,.13]][kind%3]); k=1/(1+np.exp((y-hor)*60)); band=np.exp(-((y-hor*.55)/.06)**2)*.35
    c=(sky*(.86+.2*y[...,None]))*(1-k[...,None])+land*k[...,None]*(1+band[...,None]*1.3)+n[...,None]; im=bpy.data.images.new(f'art{kind}',N,N); im.pixels=np.concatenate([np.clip(c,0,1),np.ones((N,N,1))],-1).astype('float32').ravel(); im.pack()
    m,nn,l,b=nodes(f'art{kind}'); t=nn.new('ShaderNodeTexImage'); t.image=im; l.new(t.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.85; MATS[m.name]=m
    p=[]; f=.022
    for s in(-1,1): p+=[board((f,.03,h),(s*(w/2-f/2),-.015,0),mat='bronze'),board((w-2*f,.03,f),(0,-.015,s*(h/2-f/2)),mat='bronze')]
    a=plane(1,1,(0,0,0),mat=m.name)
    for lo in a.data.uv_layers[0].data: lo.uv=(lo.uv[0]+.5,lo.uv[1]+.5)
    a.data.transform(Matrix.Translation((0,-.008,0))@Euler((P/2,0,0)).to_matrix().to_4x4()@Matrix.Diagonal((w-.18,h-.18,1,1))); p+=[a,plane(w-.03,h-.03,(0,-.006,0),(P/2,0,0),'paper')]
    return group(p,loc,rz,0,'art')
def spots(pts,H):
    for x,y in pts: group([lathe([(0,H-.004),(.032,H-.004)],mat='spot',n=24),lathe([(.032,H-.004),(.044,H-.006),(.046,H)],mat='trim',n=24)]); (lambda o:(setattr(o.data,'spot_size',2.3),setattr(o.data,'spot_blend',1)))(light('SPOT',(x,y,H-.02),power=14,size=.03,col=(1,.82,.62)))
