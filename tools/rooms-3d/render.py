"""Pictures of a room. Run: blender -b -P render.py -- <room> <mahogany|teak> <width> <samples> <name> [ids=1] [look=yaw,pitch fov=60]
Without `look` it is a 360 degree picture; `ids=1` writes the map of product ids."""
import bpy,sys,os,time,math; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import kit
a=sys.argv[sys.argv.index('--')+1:]; room,finish,w,spp,out=a[0],a[1],int(a[2]),int(a[3]),a[4]; opt=dict(x.split('=') for x in a[5:])
bpy.ops.wm.open_mainfile(filepath=kit.WORK+f'{room}.blend'); kit.wood(finish,opt.get('hex'),float(opt['g']) if 'g' in opt else None); sc=bpy.context.scene
sc.render.engine='CYCLES'; c=sc.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=float(opt.get('thr',.02)); c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; c.denoising_prefilter='ACCURATE'
c.max_bounces=10; c.diffuse_bounces=5; c.glossy_bounces=4; c.transmission_bounces=6; c.transparent_max_bounces=16; c.sample_clamp_indirect=4; c.blur_glossy=.5; c.caustics_reflective=False; c.caustics_refractive=False; c.use_light_tree=True
cam=sc.camera
if 'look' in opt:
    yaw,pitch=[math.radians(float(x)) for x in opt['look'].split(',')]; cam.rotation_euler=(math.pi/2+pitch,0,-yaw); cam.data.angle=math.radians(float(opt.get('fov',75))); sc.render.resolution_x=w; sc.render.resolution_y=int(w*.66)
else:
    cam.data.type='PANO'
    try: cam.data.panorama_type='EQUIRECTANGULAR'
    except Exception: cam.data.cycles.panorama_type='EQUIRECTANGULAR'
    sc.render.resolution_x=w; sc.render.resolution_y=w//2
sc.render.resolution_percentage=100; sc.view_settings.view_transform='AgX'; sc.view_settings.look=opt.get('grade','AgX - Medium High Contrast'); sc.view_settings.exposure=float(opt.get('ev',1.1))
f=sc.render.image_settings; f.file_format='PNG'; sc.render.filepath=kit.WORK+f'out/{out}.png'
if 'ids' in opt:
    sc.view_layers[0].use_pass_object_index=True; c.samples=1; c.use_denoising=False; c.max_bounces=0; f.file_format='OPEN_EXR_MULTILAYER'; f.color_depth='32'; sc.render.filepath=kit.WORK+f'out/{out}.exr'
if 'box' in opt:                                        # only this part, in pixels: left,top,right,bottom
    x0,y0,x1,y1=[int(v) for v in opt['box'].split(',')]; r=sc.render; r.use_border=r.use_crop_to_border=True; r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=x0/w,x1/w,1-y1/(w//2),1-y0/(w//2)
sc.render.use_persistent_data=False; t=time.time(); bpy.ops.render.render(write_still=True); print('RENDERED',out,round(time.time()-t),'s')
if 'ids' in opt:
    import OpenImageIO as oiio, numpy as np
    i=oiio.ImageInput.open(sc.render.filepath); s=i.spec(); px=i.read_image(format='float'); k=[n for n in s.channelnames if 'IndexOB' in n][0]; m=np.rint(px[:,:,s.channelnames.index(k)]).astype('uint8')
    o=oiio.ImageOutput.create(kit.WORK+f'out/{out}.png'); o.open(kit.WORK+f'out/{out}.png',oiio.ImageSpec(m.shape[1],m.shape[0],1,'uint8')); o.write_image(m[:,:,None].copy()); o.close(); print('IDS',{int(a):int(b) for a,b in zip(*np.unique(m,return_counts=True))})
