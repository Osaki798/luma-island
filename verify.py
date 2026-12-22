from pathlib import Path
import struct,subprocess,re,os,hashlib,xml.etree.ElementTree as ET
os.chdir(Path(__file__).parent)
p=Path("Luma-Island-0.2.0-x64.exe")
b=p.read_bytes()
def u16(i):return struct.unpack_from('<H',b,i)[0]
def u32(i):return struct.unpack_from('<I',b,i)[0]
pe=u32(60)
assert b[:2]==b'MZ' and b[pe:pe+4]==b'PE\x00\x00'
o=pe+24
assert u16(pe+4)==0x8664 and u16(o)==0x20b and u16(o+68)==2
assert u16(o+70)&0x160==0x160
regions=[]
for i in range(u16(pe+6)):
 h=o+u16(pe+20)+i*40
 name=b[h:h+8].rstrip(b'\0').decode()
 va=u32(h+12); length=u32(h+16);start=u32(h+20)
 assert start+length<=len(b)
 assert (u32(h+36)&0xa0000000)!=0xa0000000
 regions.append((name,va,length,start))
def raw(rva):
 for name,base,n,ptr in regions:
  if base<=rva<base+n:return ptr+rva-base
 raise ValueError(rva)
def dir(i):return u32(o+112+8*i)
assert 0<raw(u32(o+16))<len(b)
root=raw(dir(2))
def res(kind,id):
 base=root
 for key in [kind,id,0]:
  table={u32(base+16+8*i):u32(base+20+8*i)&0x7fffffff for i in range(u16(base+14))}
  base=root+table[key]
 r=raw(u32(base));n=u32(base+4)
 return b[r:r+n]
assert res(23,1)==Path('obj/index.html').read_bytes()
assert res(24,1)==Path('src/luma.manifest').read_bytes()
ET.fromstring(res(24,1))
assert res(3,1)[:4]==b'\x89PNG'
assert len(res(14,1))==104
assert dir(3) and dir(5)
dump=subprocess.check_output(['objdump','-p',p],text=True)
assert set(re.findall('DLL Name: (.*)',dump))==set(n+'.dll' for n in ('KERNEL32','USER32','OLE32','SHELL32','GDI32','ADVAPI32'))
assert 'CreateWindowExW' in dump and 'RegGetValueW' in dump
assert 'CreateWebViewEnvironmentWithOptionsInternal'.encode()+b'\x00' in b
assert 'https://luma.example/index.html\0'.encode('utf-16le') in b
assert 'SOFTWARE\\Microsoft\\EdgeUpdate\\ClientState\\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}\0'.encode('utf-16le') in b
print('PE32+ x64 Windows GUI, resources, manifest, imports, layout OK')
print(hashlib.sha256(b).hexdigest())
subprocess.run(['node','test.cjs'],check=True)
os.environ['TMPDIR']=str(Path('obj').resolve())
subprocess.run('gcc -ffreestanding -fshort-wchar -mabi=ms -mno-red-zone -maccumulate-outgoing-args -ffunction-sections -fdata-sections -fno-strict-aliasing -O2 -Wl,--gc-sections host-test.c -o obj/host-test'.split(),check=True)
subprocess.run(['./obj/host-test'],check=True)
print('Host geometry, mouse and runtime path unit tests OK')
