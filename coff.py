"""Assemble Win64 GCC assembly through LLVM's x86-64 COFF object writer."""
from ctypes import *
import re,sys
from pathlib import Path
ll=CDLL("libLLVM.so.19.1")
ptr=c_void_p;string=c_char_p;num=c_int
def api(sym,r,*a):
 fn=getattr(ll,'LLVM'+sym);fn.argtypes=a;fn.restype=r;return fn
def assemble(code,name):
 for stage in ('TargetInfo','Target','TargetMC','AsmParser','AsmPrinter'):
  api('InitializeX86'+stage,None)()
 triple=b'x86_64-pc-windows-msvc'
 target=ptr();err=string()
 if api('GetTargetFromTriple',num,string,POINTER(ptr),POINTER(string))(triple,byref(target),byref(err)):raise RuntimeError(err.value)
 tm=api('CreateTargetMachine',ptr,ptr,string,string,string,num,num,num)(target,triple,b'x86-64',b'',2,0,0)
 m=api('ModuleCreateWithName',ptr,string)(b'Luma')
 api('SetTarget',None,ptr,string)(m,triple)
 asm=code.encode()
 api('SetModuleInlineAsm2',None,ptr,string,c_size_t)(m,asm,len(asm))
 if api('TargetMachineEmitToFile',num,ptr,ptr,string,num,POINTER(string))(tm,m,str(name).encode(),1,byref(err)):raise RuntimeError(err.value)
def convert(code):
 out=[];bss=[];inside=False;inproc=False;stack=0;last=0
 for line in code.splitlines():
  s=line.strip().replace('@PLT','')
  if not s:continue
  if s.startswith(('.file','.ident','.size','.LFB','.LFE')):continue
  if s.startswith('.local'):continue
  if s.startswith('.comm'):
   symbol,n,alignment=s.split()[1].split(',')
   bss.extend(['.balign '+alignment,symbol+':','.zero '+n])
   continue
  if s.startswith('.value'):s=s.replace('.value','.short',1)
  if s.startswith('.section'):
   section=s.split()[1].split(',')[0]
   if section.startswith('.note'):continue
   if section.startswith('.rodata'):s='.section .rdata,"dr"'
   elif section.startswith('.data.rel.ro'):s='.section .rdata,"dr"'
   elif section.startswith('.data'):s='.data'
   elif section=='.text.startup':s='.text'
   else:raise ValueError(s)
  if s.startswith('.type'):
   if '@function' in s:
    label=s.split()[1].split(',')[0]
    out.append('.seh_proc '+label)
    inproc=True;inside=True;stack=0;last=len(out)
   continue
  if s.startswith('.cfi_endproc'):
   out.insert(last+1,'.seh_endprologue')
   out.append('.seh_endproc')
   inproc=inside=False
   continue
  if s.startswith('.cfi_'):continue
  if inside:
   if s.endswith(':') and s[:-1]==label:last=len(out)
   if re.fullmatch(r'pushq\s+%\w+',s):
    out.extend([s,'.seh_pushreg '+s.split()[-1]])
    last=len(out)-1;stack+=8;continue
   if re.fullmatch(r'subq\s+\$\d+, %rsp',s):
    size=int(s.split('$')[1].split(',')[0])
    out.extend([s,'.seh_stackalloc '+str(size)]);last=len(out)-1
    stack+=size
    if stack>=4096:raise ValueError('frame requires stack probe '+label)
    inside=False
    continue
   if s.startswith(('call','jmp','popq','ret')):inside=False
  if s.startswith('.string'):s=s.replace('.string','.asciz',1)
  if s.startswith('.align'):s=s.replace('.align','.balign',1)
  out.append(s)
 out.extend(['.bss']+bss)
 return '\n'.join(out)+'\n'
if __name__=='__main__':
 path=Path(sys.argv[1])
 result=convert(path.read_text())
 path.with_suffix('.win.s').write_text(result)
 assemble(result,path.with_suffix('.obj'))
