"""Builds one room. Run: blender -b -P rooms.py -- living|bedroom|dining"""
import sys, os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from kit import *; from furniture import *
import time
def camera(loc):
    c=bpy.data.cameras.new('cam'); o=bpy.data.objects.new('cam',c); o.location=loc; o.rotation_euler=(P/2,0,0); bpy.context.scene.collection.objects.link(o); bpy.context.scene.camera=o; c.clip_start=.02

def living():
    W,D,H=6.4,5.2,2.85; dx=2.15
    shell(W,D,H,'oak_floor',{'N':([(1.3,5.6,.06,2.5)],'wall'),'S':([(W/2+dx-.53,W/2+dx+.53,0,2.175)],'wall_warm'),'W':((),'wall'),'E':((),'wall')})
    group(window(4.3,2.44,.06,3),(W/2-1.3,D/2,0),P,name='window')
    for x,w,s in((-2.98,.62,1),(1.62,.62,2)): group([curtain(w,2.68,'drape',6,.055,s)],(x,D/2-.12,0),0)
    group([curtain(1.35,2.68,'sheer',12,.035,5)],(-2.5,D/2-.055,0),0)
    group([rod(.013,(-3.05,D/2-.1,2.7),(2.35,D/2-.1,2.7),'bronze')])
    door((dx,-D/2-.01,0),P)
    rug(2.9,2.3,(-1.25,-.05,0))
    sofa(2,(-2.68,.05,0),P/2); sofa(2,(-1.2,-2.0,0),P); sofa(1,(-.75,1.62,0),-.28)
    scatter('linen_olive',(-2.62,.52,.66),(1.18,0,P/2+.12),.42,1); scatter('linen_rust',(-1.72,-2.03,.66),(1.18,0,P+.1),.42,2); scatter('linen_sand',(-.72,1.70,.65),(1.2,0,-.2),.40,3)
    tea_table((-1.2,-.05,0),P/2); z=1.5*FT
    st,h=stack((-1.18,.22,z),1.4,2,3,10); gltf('ceramic_vase_02',(-1.18,-.28,z),.5,.62,pid=10); gltf('wooden_bowl_01',(-1.2,.0,z-.31),1,.8,pid=10)
    nightstand((-2.86,1.42,0),P/2); table_lamp((-2.86,1.42,1.8*FT),13,1.05)
    console((2.93,.55,0),-P/2); tv((3.165,.55,1.02),-P/2)
    gltf('potted_plant_04',(2.93,1.12,1.8*FT),1,1,pid=12); gltf('ceramic_vase_01',(2.95,-.02,1.8*FT),1,.8,pid=12)
    b,zs=bookshelf((3.0,-1.55,0),-P/2)
    X=2.99
    plain_books((X,-1.75,zs[0]),-P/2,10,1,14); gltf('wicker_basket_01',(X,-1.32,zs[0]),P/2,.85,pid=14); plain_books((X,-1.46,zs[2]),-P/2,8,7,14); gltf('ceramic_vase_04',(X,-1.82,zs[1]),0,.8,pid=14); stack((X,-1.36,zs[1]),P/2,5,3,14); plain_books((X,-1.38,zs[3]),-P/2,7,4,14); gltf('antique_ceramic_vase_01',(X,-1.80,zs[2]),0,.55,pid=14); gltf('brass_vase_01',(X,-1.8,zs[3]),0,.42,pid=14); gltf('potted_plant_04',(X,-1.42,zs[4]),2,1.1,pid=14)
    c,zs=glazed(3.2*FT,1.3*FT,6*FT,31,2,4,(.55,-2.375,0),P)
    for i,z in enumerate(zs): plain_books((.55+.22,-2.40,z),P,9,10+i,31,.27); plain_books((.55-.22,-2.40,z),P,8,20+i,31,.26) if i!=2 else gltf('antique_ceramic_vase_01',(.33,-2.40,z),0,.62,pid=31)
    picture(1.15,.8,(-3.2,.05,1.72),P/2,0); picture(.62,.82,(-1.62,-2.6,1.62),P,1); picture(.62,.82,(-.86,-2.6,1.62),P,2)
    plant((2.72,2.12,0),1.55,'d',.6,.2)
    spots([(-1.9,-1.4),(-1.9,.9),(0,-1.4),(0,.9),(1.9,-1.4),(1.9,.9)],H)
    daylight((-.25,D/2+.25,1.35),4.2,2.4,85)
    world('chinese_garden',2.2,.9); light('SUN',(0,0,5),(-.88,0,-.42),power=5.5,col=(1,.88,.72),angle=.012)
    camera((1.0,-.15,1.42))
def bedroom():
    W,D,H=5.4,4.8,2.85; dy=-1.35
    shell(W,D,H,'parquet',{'N':([(1.0,3.6,.5,2.45)],'wall'),'E':([(D/2+dy-.53,D/2+dy+.53,0,2.175)],'wall'),'W':((),'wall_sage')})
    group(window(2.6,1.95,.5,2),(W/2-1.0,D/2,0),P,name='window')
    group([curtain(2.95,2.66,'sheer',26,.035,3)],(-1.05,D/2-.075,0)); group([curtain(.55,2.66,'drape',6,.055,4)],(-1.5,D/2-.15,0)); group([curtain(.55,2.66,'drape',6,.055,6)],(1.75,D/2-.15,0)); group([rod(.013,(-1.6,D/2-.12,2.69),(2.4,D/2-.12,2.69),'brass')])
    door((W/2+.01,dy,0),-P/2)
    by=.05; rug(2.6,3.0,(-1.0,by,0))
    bed((-W/2+7*FT/2+.05,by,0),P/2)
    for s,k in((1,1),(-1,2)): nightstand((-W/2+.27,by+s*1.27,0),P/2); table_lamp((-W/2+.25,by+s*1.27+.03,1.8*FT),13,1.1)
    st,h=stack((-W/2+.36,by-1.13,1.8*FT),1.5,3,2,13); gltf('ceramic_vase_04',(-W/2+.40,by+1.12,1.8*FT),0,.42,pid=13)
    almirah((-.35,-D/2+.32,0),P)
    dressing((W/2-.26,1.0,0),-P/2); gltf('ceramic_vase_01',(W/2-.2,1.36,.76),0,.5,pid=6); gltf('wooden_bowl_01',(W/2-.25,.68,.76-.0),0,.5,pid=6)
    picture(.6,.8,(-W/2,by-.36,1.75),P/2,2); picture(.6,.8,(-W/2,by+.36,1.75),P/2,1)
    plant((W/2-.42,2.0,0),1.35,'c',.6,.18); gltf('wicker_basket_01',(1.05,-D/2+.3,0),.1,1.2)
    spots([(-1.6,-1.2),(-1.6,1.2),(.9,-1.2),(.9,1.2)],H)
    daylight((.4,D/2+.25,1.5),2.5,1.9,85)
    world('roof_garden',1.2,1.1); light('SUN',(0,0,5),(-.95,0,-.5),power=7,col=(1,.86,.68),angle=.012)
    camera((1.0,-.35,1.45))
def dining_room():
    W,D,H=5.6,4.8,2.85; dx=-1.75
    shell(W,D,H,'marble',{'N':([(1.2,4.4,.06,2.5)],'wall'),'S':([(W/2+dx-.53,W/2+dx+.53,0,2.175)],'wall'),'W':((),'wall_warm')})
    group(window(3.2,2.44,.06,2),(W/2-1.2,D/2,0),P,name='window')
    for x,w,s in((-2.25,.62,1),(1.45,.62,2)): group([curtain(w,2.68,'drape',6,.055,s)],(x,D/2-.12,0),0)
    group([rod(.013,(-2.35,D/2-.1,2.7),(2.2,D/2-.1,2.7),'bronze')])
    door((dx,-D/2-.01,0),P); rug(3.0,2.3,(-.75,.25,0),P/2*0)
    dining((-.75,.25,0),0); z=.76
    gltf('wooden_bowl_01',(-.75,.25,z),0,1.15,pid=7); gltf('food_pears_asian_01',(-.76,.25,z+.035),0,1.25,pid=7); gltf('ceramic_vase_02',(-.25,.32,z),0,.8,pid=7)
    c,zs=glazed(4*FT,1.6*FT,6.5*FT,30,3,3,(-W/2+.27,.25,0),P/2,.62)
    for i,z in enumerate(zs):
        x=-W/2+.28
        if i==0: gltf('tea_set_01',(x-.02,.25,z),0,.7,pid=30)
        if i==1: [gltf('ceramic_vase_01',(x,.25+k*.36,z),0,.62,pid=30) for k in(-1,1)]; gltf('jug_01',(x,.25,z),.4,.9,pid=30)
        if i==2: gltf('antique_ceramic_vase_01',(x,.60,z),0,.62,pid=30); gltf('ceramic_vase_04',(x,.25,z),0,.75,pid=30); gltf('wooden_bowl_01',(x,-.1,z),0,.8,pid=30)
    t,zs=trolley((W/2-.32,.35,0),-P/2); gltf('jug_01',(W/2-.32,.62,zs[1]),2,.85,pid=24); gltf('potted_plant_04',(W/2-.32,.08,zs[1]),0,1,pid=24); gltf('wicker_basket_01',(W/2-.32,.35,zs[0]),P/2,1,pid=24)
    picture(.85,1.05,(W/2,.35,1.68),-P/2,0); picture(.75,.95,(.45,-D/2,1.6),P,2); picture(.75,.95,(1.4,-D/2,1.6),P,1)
    for x in(-1.2,-.3):
        gltf('modern_ceiling_lamp_01',(x,.25,1.88),0,1); light('POINT',(x,.25,1.98),power=16,size=.1,col=(1,.74,.48))
    plant((2.3,1.85,0),1.6,'d',2.4,.2); plant((W/2-.4,-D/2+.4,0),1.0,'c',.4,.17)
    spots([(-2,-1.3),(.6,-1.3),(2,-1.3),(2,1.0),(-2,1.5)],H)
    daylight((0,D/2+.25,1.35),3.1,2.4,85)
    world('studio_garden',.6,.9); light('SUN',(0,0,5),(-.86,0,.45),power=5,col=(1,.88,.72),angle=.012)
    camera((1.25,-.75,1.45))
name=sys.argv[sys.argv.index('--')+1]; t0=time.time(); reset(); materials(); {'living':living,'bedroom':bedroom,'dining':dining_room}[name]()
clear_shadows()
bpy.ops.wm.save_as_mainfile(filepath=WORK+f'{name}.blend'); print('BUILT',name,round(time.time()-t0),'s',len(bpy.data.objects))
