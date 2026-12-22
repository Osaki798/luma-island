"""Cross-build the native Win64 application using GCC (MS x64 ABI), LLVM and GNU ld."""
import os,subprocess,re,sys,struct
from pathlib import Path
from coff import assemble,convert
os.chdir(Path(__file__).parent)
src=Path('src');obj=Path('obj')
obj.mkdir(exist_ok=True)
os.environ['TMPDIR']=str(obj.resolve())
outfile=Path('Luma-Island-0.2.0-x64.exe')
def run(*args):
 subprocess.run(list(map(str,args)),check=True)
def u16(s):return (s+'\0').encode('utf-16le')
def pad(b):return b+b'\0'*(-len(b)%4)
def num(*args):return struct.pack('<'+'H'*len(args),*args)
def blk(name,body=b'',text=False,children=()):
 a=pad(num(0,len(body)//(2 if text else 1),int(text))+u16(name))+body
 for c in children:a=pad(a)+c
 return num(len(a))+a[2:]
def version():
 pairs={'FileDescription':'Luma Island','FileVersion':'0.2.0.0','InternalName':'Luma Island','OriginalFilename':outfile.name,'ProductName':'Luma Island','ProductVersion':'0.2.0'}
 strings=blk('StringFileInfo',text=True,children=[blk('041904B0',text=True,children=[blk(k,u16(v),True) for k,v in pairs.items()])])
 translate=blk('VarFileInfo',text=True,children=[blk('Translation',num(1049,1200))])
 fixed=struct.pack('<13I',0xfeef04bd,0x10000,2,0,2,0,0x3f,0,0x40004,1,0,0,0)
 return blk('VS_VERSION_INFO',fixed,False,[strings,translate])
def ui():
 out=(src/'layout.html').read_text()
 for key,path in [('CSS','style.css'),('ART','art.js'),('ICON','icons.js'),('PLAYER','player.js'),('APP','actions.js')]:
  out=out.replace('/*'+key+'*/',(src/path).read_text())
 (obj/'index.html').write_text(out)
 return out.encode('utf8')
def resources():
 # RT_ICON, RT_GROUP_ICON, RT_VERSION, RT_HTML and RT_MANIFEST.
 ico=(src/'Luma.ico').read_bytes()
 count=struct.unpack_from('<H',ico,4)[0]
 group=ico[:6];items={}
 for i in range(count):
  pos=6+i*16
  length,start=struct.unpack_from('<II',ico,pos+8)
  items[i+1]=ico[start:start+length]
  group+=ico[pos:pos+12]+num(i+1)
 tree={3:items,14:{1:group},16:{1:version()},23:{1:ui()},24:{1:(src/'luma.manifest').read_bytes()}}
 assembly=['.section .rsrc,"dr"','.balign 4']
 def directory(key,children):
  assembly.extend([key+':','.long 0,0,0','.short 0,'+str(len(children))])
  for n,sub,branch in children:
   assembly.append('.long '+str(n)+', '+sub+'-root'+(' + 0x80000000' if branch else ''))
 directory('root',[(k,'type'+str(k),True) for k in tree])
 entries=[]
 for k,sub in tree.items():
  directory('type'+str(k),[(n,'id%d_%d'%(k,n),True) for n in sub])
  for n,bs in sub.items():
   suffix=str(k)+'_'+str(n)
   directory('id'+suffix,[(1049 if k==16 else 0,'desc'+suffix,False)])
   entries.append((suffix,bs))
 for suffix,bs in entries:
  assembly.extend(['desc'+suffix+':','.rva bytes'+suffix,'.long '+str(len(bs))+',0,0'])
 for suffix,bs in entries:
  assembly.extend(['.balign 4','bytes'+suffix+':'])
  for i in range(0,len(bs),100):
   assembly.append('.byte '+','.join(map(str,bs[i:i+100])))
 assembly.append('.balign 4')
 assemble('\n'.join(assembly)+'\n',obj/'res.obj')
resources()
flags='-ffreestanding -fshort-wchar -Werror -Wall -Wextra -Wno-cast-function-type -fPIE -fno-stack-protector -fno-strict-aliasing -mabi=ms -mno-red-zone -maccumulate-outgoing-args -fno-jump-tables -fno-shrink-wrap -Os'.split()
run('gcc',*flags,'-S',src/'luma.c','-o',obj/'luma.s')
code=convert((obj/'luma.s').read_text())
(obj/'luma.win.s').write_text(code)
assemble(code,obj/'luma.obj')
exports=re.findall(r'^api\((\w+),[^,]+,(\w+),',(src/'win.h').read_text(),flags=re.M)
(obj/'windows.def').write_text('IMPORTS\n'+''.join(dll+'.'+sym+'\n' for dll,sym in exports))
run('ld','-mi386pep','--subsystem','windows:6.1','--no-insert-timestamp','--dynamicbase','--nxcompat','--high-entropy-va','--enable-reloc-section','-e','entry','-s','-o',outfile,obj/'luma.obj',obj/'res.obj',obj/'windows.def')
print(outfile,outfile.stat().st_size)
