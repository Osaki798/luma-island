// Load the embedded upload client over HTTP exactly like the QR link on a phone.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function test(){
 const urlfile='obj/loopback.url',folder='obj/testbox';
 fs.rmSync(urlfile,{force:true});
 const browser=await chromium.launch({channel:'msedge'});
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 const server=spawn('dist/Luma-Island-0.4.0-x64.exe',['--transfer-test']);
 try{
  for(let i=0;i<100&&!fs.existsSync(urlfile);i++)await wait(50);
  const url=fs.readFileSync(urlfile,'utf8');
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/#[a-f0-9]{32}$/);
  await page.goto(url);
  const buffer=Buffer.from('Привет с телефона!'.repeat(1024));
  await page.setInputFiles('#files',{name:'Фото летом.jpg',mimeType:'image/jpeg',buffer});
  fs.mkdirSync('screens',{recursive:true});
  await page.screenshot({path:'screens/phone.png'});
  const request=page.waitForResponse(resp=>resp.url().endsWith('/upload'),{timeout:8000});
  await page.tap('#upload');
  const response=await request;
  assert.equal(response.status(),201);
  await page.getByText('Готово!',{exact:false}).waitFor({timeout:3000});
  const match=fs.readdirSync(folder).find(name=>name.endsWith('_Фото летом.jpg'));
  assert.ok(match);
  const dest=folder+'/'+match;
  assert.deepEqual(fs.readFileSync(dest),buffer);
  fs.unlinkSync(dest);
  console.log('Mobile HTTP client and Windows upload receiver round trip OK');
 } finally{
  if(server.exitCode===null)server.kill();
  fs.rmSync(urlfile,{force:true});await browser.close();
 }
}
test().catch(error=>{console.error(error);process.exitCode=1});

