#!/usr/bin/env python3
"""Split one character sheet into transparent layers with Nano Banana 3 (gemini-nano-banana-3:image, via the `lh` CLI).
usage: split.py <workdir>   (workdir has sheet_p.png = 1664x2496 white-bg character sheet, exactly 2:3)"""
import json,os,subprocess,sys,concurrent.futures as cf
W,H,HP=1664,2432,2496
FACE=(570,330,561,748); EYE=(597,480,480,270)
os.chdir(sys.argv[1]); HERE=os.path.dirname(os.path.abspath(__file__))
os.environ['NB_MODEL']='gemini-nano-banana-3:image'
def sh(*a): subprocess.run(a,check=True)
def upload(p): return json.loads(subprocess.run(['lh','file','upload',p,'--json'],capture_output=True,text=True,check=True).stdout)['url']
sh('convert','sheet_p.png','-crop',f'{W}x{H}+0+0','+repage','sheet.png')
sh('convert','sheet.png','-crop',f'{FACE[2]}x{FACE[3]}+{FACE[0]}+{FACE[1]}','+repage','facecrop.png')
sh('convert','sheet.png','-crop',f'{EYE[2]}x{EYE[3]}+{EYE[0]}+{EYE[1]}','+repage','-filter','Lanczos','-resize','200%','eyecrop.png')
U={k:upload(f) for k,f in {'sheet':'sheet_p.png','face':'facecrop.png','eye':'eyecrop.png'}.items()}
T="Output ONE transparent PNG layer of this illustration for a Live2D rig, same canvas, same position and scale as the input, fully transparent everywhere except the layer, no background. The layer is:"
jobs=[]
def add(out,prompt,url,aspect,res=True): jobs.append((out,prompt,url,f'aspectRatio={aspect}',*(['resolution=2K'] if res else [])))
# --- full sheet layers
add('L_back_hair.png',T+" the back hair only: the hair mass behind the head with both twin tails, their ribbons and the long loose strands, WITHOUT the front bangs; where the face and neck were, draw the hair mass as a solid shape. No face, no skin, no clothes.",U['sheet'],'2:3')
add('L_front_hair.png',T+" the front hair only: the crown with its parting, the bangs, and the locks of hair that frame the face. No ribbons, no twin tails, no loose strands below the shoulders, no face, no skin, no clothes.",U['sheet'],'2:3')
add('L_twintail_l.png',T+" only the twin tail on the LEFT side of the image, complete from its black ribbon at the root to the tips, including the pink inner streaks. Nothing else.",U['sheet'],'2:3')
add('L_twintail_r.png',T+" only the twin tail on the RIGHT side of the image, complete from its black ribbon at the root to the tips, including the pink inner streaks. Nothing else.",U['sheet'],'2:3')
add('L_torso.png',T+" the torso and legs only: frilled collar, blouse body, suspenders, belt, neck, choker, stockings, legs and shoes. No head, no hair, no arms or sleeves, no skirt, no bow. Paint the blouse sides and shoulders and thighs that those covered, naturally and completely.",U['sheet'],'2:3')
add('L_skirt.png',T+" the black skirt with its lace hem and the bows on it only. Nothing else.",U['sheet'],'2:3')
add('L_arm_l.png',T+" only the arm on the LEFT side of the image, complete as one piece: the whole puffy pink sleeve from the shoulder to the cuff, and the hand on the hip. Nothing else.",U['sheet'],'2:3')
add('L_arm_r.png',T+" only the arm on the RIGHT side of the image, complete as one piece: the whole puffy pink sleeve from the shoulder to the cuff, and the hand on the hip. Nothing else.",U['sheet'],'2:3')
add('L_bow.png',T+" only the black ribbon bow with the heart brooch and its hanging ribbon tails at the chest. Nothing else.",U['sheet'],'2:3')
# --- face close-up
add('F_face.png',T+" the bare face only as a complete smooth oval: skin, blush, nose, chin and ears. No hair, no eyes, no eyebrows, no mouth, no choker, no clothes; paint smooth skin where they were and complete the forehead and temples.",U['face'],'3:4')
add('F_mouth.png',T+" only the closed mouth line. Nothing else.",U['face'],'3:4',False)
vb="Edit this close-up anime face illustration. Keep EVERYTHING identical (hair, bangs, face shape, skin, blush, line art, colours, position, scale) and change ONLY:"
for k,v in {'v_closed':"both eyes are gently CLOSED: relaxed closed eyelids showing a curved dark lash line, no iris visible.",
 'v_smile':"both eyes are closed in a happy smiling arc shape (like ^ ^), joyful, curved upward lash lines.",
 'v_open':"the mouth is open as if saying 'eh': a small open mouth with a pink tongue and a hint of upper teeth.",
 'v_a':"the mouth is opened WIDE as if shouting 'ahh': a large open mouth with a visible pink tongue and upper teeth.",
 'v_i':"the mouth is wide and stretched sideways as if saying 'eee': lips pulled wide showing clenched upper and lower teeth.",
 'v_o':"the mouth is a small round 'o' shape, as if saying 'oh'.",
 'v_msmile':"the mouth is a gentle closed-lip smile, corners turned up."}.items():
    add(k+'.png',vb+' '+v,U['face'],'3:4',False)
# --- eye close-up layers
for k,v in {'sclera':"only the white of each eye (sclera): the complete eyeball shape of BOTH eyes, painting the part that the iris and the upper eyelid cover as the same eyeball shading. No iris, no highlights, no lashes, no skin.",
 'iris':"only the iris and pupil of BOTH eyes, each as a complete round disc (paint the part hidden under the upper eyelid), with the pink iris colour and dark pupil. No white sclera, no sparkles, no lashes, no skin.",
 'highlight':"only the small bright white highlight sparkles inside the irises of BOTH eyes. Nothing else.",
 'lashes':"only the dark eyelashes, upper eyelid line and eyeliner of BOTH eyes and the lower lash line. No sclera, no iris, no skin."}.items():
    add(f'E_{k}.png',T+' '+v,U['eye'],'16:9',False)
add('E_starry.png',"Edit this close-up of two anime eyes. Keep everything identical (same position, scale, line art, colours) and change ONLY: both eyes are wide open and sparkling, with big bright star-shaped highlights and extra small sparkles inside the irises, shiny excited eyes.",U['eye'],'16:9',False)
def run(j):
    if os.path.exists(j[0]): return j[0],'cached'
    for _ in range(3):
        r=subprocess.run([sys.executable,os.path.join(HERE,'generate.py'),*j],capture_output=True,text=True,env=os.environ)
        if os.path.exists(j[0]): return j[0],'ok'
        if 'Insufficient budget' in r.stdout+r.stderr: return j[0],'NO BUDGET'
    return j[0],'FAILED '+(r.stdout+r.stderr)[-120:].replace('\n',' ')
with cf.ThreadPoolExecutor(7) as ex:
    for n,s in ex.map(run,jobs): print(n,s,flush=True)
print('done',flush=True)
