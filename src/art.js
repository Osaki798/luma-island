// Original, locally drawn wallpapers and album covers.
function scene(mode){
 const palettes=[
 ['#567cc1','#7aaade','#b6d9f3','#ffead1','#fff4d0','#9cafe2','#687fbe','#485f99','#253f76','#182f55','#11203f','#597eb6','#ffe5b6','#eff8ff'],
 ['#363478','#7768bc','#dc94c3','#ffb295','#ffdb95','#b878a2','#825f9c','#574c8a','#33366a','#20284f','#101733','#755794','#ffb879','#ffded1'],
 ['#070f31','#20265e','#524a9e','#9665ac','#f5c2c7','#564f90','#343571','#252558','#161e48','#111739','#080e23','#38366b','#c1abff','#d6d6ff']
 ];
 const p=palettes[mode], sky=document.querySelector('#sky');
 let seed=41234;
 function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const f=n=>Math.round(n*10)/10;
 const path=(d,c,o=1)=>'<path d="'+d+'" fill="'+c+'" opacity="'+o+'"/>';
 const grad=(name,colors)=>'<linearGradient id="'+name+'" x2="0" y2="1">'+colors.map((c,i)=>'<stop offset="'+i/(colors.length-1)+'" stop-color="'+c+'"/>').join('')+'</linearGradient>';
 const h=920,w=Math.max(850,Math.round(h*innerWidth/innerHeight)), sunx=f(w*.813), suny=mode===2?310:500;
 let s='<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 '+w+' 920" preserveAspectRatio="none"><defs>'+grad('air',p.slice(0,5))+grad('water',[p[3],p[11],p[8],p[9]])+
 '<radialGradient id="halo"><stop stop-color="'+p[12]+'" stop-opacity=".85"/><stop offset="1" stop-color="'+p[12]+'" stop-opacity="0"/></radialGradient>'+
 '<radialGradient id="glint"><stop stop-color="'+p[4]+'" stop-opacity=".88"/><stop offset="1" stop-color="'+p[12]+'" stop-opacity="0"/></radialGradient></defs>';
 s+='<rect width="100%" height="650" fill="url(#air)"/><ellipse cx="'+sunx+'" cy="'+suny+'" rx="520" ry="420" fill="url(#halo)" opacity="'+(mode===2?.35:.85)+'"/>';
 for(let i=0;i<(mode===2?480:170);i++){
   const x=f(rnd()*w),y=f(440*rnd()**1.5),r=f(.32+rnd()**2*.95);
   if(mode!==0)s+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="#fff" opacity="'+f((1-y/500)*(.2+rnd()*.75))+'"/>';
   if(i%30===0&&mode!==0)s+=path(`M${x},${y-4}q0,4 3,4q-3,0 -3,4q0,-4 -3,-4q3,0 3,-4`,'#fff',.78);
 }
 s+='<circle cx="'+sunx+'" cy="'+suny+'" r="125" fill="url(#glint)"/><circle cx="'+sunx+'" cy="'+suny+'" r="'+(mode===2?37:48)+'" fill="'+(mode===2?p[13]:'#fff6d2')+'"/>';
 if(mode===2)s+='<circle cx="'+(sunx-13)+'" cy="'+(suny-9)+'" r="32" fill="#534d93"/>';
 for(let j=0;j<21;j++){
   let x=f(rnd()*w),y=f(125+rnd()*411);
   for(let q=0;q<7;q++){
     let a=f(x+120*rnd()-60),b=f(y+32*rnd()),l=f(25+220*rnd()),t=f(1+rnd()*6);
     s+=path(`M${a} ${b}q${l*.3} ${-t} ${l} ${-t*1.6}q${-l*.44} ${t*1.3} ${-l} ${t*1.6}`,p[13],f(.05+rnd()*.18)*(mode===2?.4:1));
   }
 }
 // Jagged ridgelines with receding silhouettes.
 function ridge(points,level,noise){
   let pts=points.map(([x,y])=>[x*w,y]);
   while(pts.length<350){
     let next=[pts[0]];
     for(let i=1;i<pts.length;i++){
       let [a,b]=pts[i-1],[x,y]=pts[i];
       next.push([f((x+a)/2),f((b+y)/2+(rnd()-.5)*noise)],pts[i]);
     }
     pts=next;noise*=.59;
   }
   s+=path('M'+pts.map(([x,y])=>f(x)+','+f(y)).join('L')+'V940H0Z',p[level]);
 }
 ridge([[0,412],[.1,460],[.23,431],[.28,497],[.39,475],[.44,514],[.54,494],[.645,568],[.714,522],[.794,561],[.898,522],[.96,483],[1,500]],5,38);
 ridge([[0,438],[.09,460],[.18,515],[.265,480],[.36,550],[.425,519],[.55,578],[.62,553],[.75,605],[.84,583],[.92,546],[1,488]],6,31);
 ridge([[0,521],[.052,468],[.145,537],[.27,554],[.35,605],[.41,584],[.559,622],[.68,593],[.757,629],[.89,601],[.96,526],[1,502]],7,28);
 s+='<rect y="629" width="100%" height="293" fill="url(#water)"/><ellipse cx="'+sunx+'" cy="637" rx="150" ry="288" fill="url(#halo)" opacity=".8"/>';
 for(let i=0;i<860;i++){
   let y=f(rnd()**1.65*290),x=f(rnd()*w),len=f(5+rnd()*(18+y*.31));
   s+=path(`M${x} ${y+630}l${len} -.6l${-len*.4} ${f(.5+y*.008)}Z`,rnd()<.6?p[7]:p[13],f(.06+rnd()*.36));
 }
 for(let i=0;i<160;i++){
   let y=f(rnd()**1.4*274),x=f(sunx+(rnd()-.5)*(41+y*.83)),len=f(2+rnd()*(31+y*.14));
   s+=path(`M${x-len/2} ${y+630}l${len} -.4l${-len*.6} ${f(1+y*.005)}Z`,p[13],f(.22+rnd()*.7));
 }
 function pine(x,y,z,c){
   let d='M'+f(x)+','+f(y-z);
   const branches=9;
   for(let i=0;i<branches;i++){
     let j=(i+1)/branches,a=z*(.046+j*.146)*(.65+.4*rnd());
     d+='L'+f(x+a)+','+f(y-z+z*j*.92)+'l'+f(-a*.55)+','+f(-z*.022);
   }
   d+='L'+f(x)+','+f(y);
   for(let i=branches-1;i>=0;i--){
     let j=(i+1)/branches,a=z*(.046+j*.146)*(.65+.4*rnd());
     d+='L'+f(x-a)+','+f(y-z+z*j*.92)+'l'+f(a*.55)+','+f(-z*.022);
   }
   return path(d+'Z',c);
 }
 function shore(parts,size,level){
   let d='',trees='';
   for(let j=1;j<parts.length;j++){
    let [a,b]=parts[j-1],[x,y]=parts[j],n=Math.ceil((x-a)*w/(1.7+size*.04));
    for(let i=0;i<n;i++){
     const px=f(w*(a+(x-a)*i/n)),py=f(b+(y-b)*i/n+rnd()*4);
     d+='L'+px+','+py;
     let z=size*(.35+.8*rnd()**2)*Math.min(1,(px-parts[0][0]*w+1)/w*12,(parts.at(-1)[0]*w-px)/w*14);
     trees+=pine(px,py+z*.12,z,p[level]);
    }
   }
   let last=parts.at(-1);
   s+=path('M'+w*parts[0][0]+','+parts[0][1]+d+'L'+w*last[0]+','+last[1]+'H'+w*parts[0][0]+'Z',p[level])+trees;
 }
 shore([[-.1,423],[.04,527],[.15,580],[.255,616],[.37,623],[.48,653],[.559,659]],18,8);
 shore([[.681,651],[.815,638],[.89,598],[1.1,449],[1.11,650]],19,8);
 shore([[-.1,474],[.05,601],[.16,639],[.23,689],[.35,708],[.418,716]],48,9);
 shore([[.863,732],[.947,671],[1.08,493],[1.1,733]],48,9);
 shore([[-.1,567],[.05,692],[.15,747],[.26,832],[.39,849],[.58,920],[.62,943]],107,10);
 shore([[.713,953],[.86,855],[.933,809],[1.1,670],[1.12,951]],116,10);
 for(let [x,y,z] of [[.013,792,336],[.074,793,244],[.127,845,254],[.205,865,177],[.26,943,150],[.963,935,254],[.995,926,365],[.896,915,131]])s+=pine(x*w,y,z,p[10]);
 for(let [x,y,z] of [[.147,361,12],[.167,372,8],[.185,354,11],[.136,390,6],[.887,421,5],[.897,418,7]]){
   s+=path(`M${f(x*w)} ${y}q${z*.45} ${-z*.6} ${z} ${-z*.35}q${-z*.5} 0 ${-z} ${z*.6}q${-z*.31} ${-z*.74} ${-z} ${-z*.74}q${z*.45} ${-z*.13} ${z} ${z*.49}`,p[9],.84);
 }
 sky.innerHTML=s+'</svg>';
}
function cover(i){
 let [a,b,c]=[['#281f62','#d569ba','#ffb575'],['#182b4b','#20869f','#7dffcf'],['#531c51','#e35262','#ffe497']][i];
 let art=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><defs><linearGradient id="h" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".49" stop-color="${b}"/><stop offset=".67" stop-color="${c}"/><stop offset="1" stop-color="${a}"/></linearGradient><radialGradient id="s"><stop stop-color="${c}" stop-opacity="1"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs><rect width="120" height="120" fill="url(#h)"/><circle cx="64" cy="51" r="54" fill="url(#s)"/><circle cx="64" cy="51" r="26" fill="#fff3cd"/><path fill="${a}" opacity=".57" d="M0 49L14 38L42 61L51 58L72 72L101 47L120 52V77H0"/><path fill="${a}" d="M0 44L14 55L29 58L52 76H0M120 32L105 50L93 55L72 76H120"/><path fill="#120f2c" d="M0 63L9 67L14 76L22 77L42 92L70 96L104 81L120 59V120H0"/><path fill="#ffc799" opacity=".8" d="M51 78H77L58 80L71 81L56 83L69 84L62 85L69 88L58 89L62 85L54 84L64 82L58 81L64 79Z"/><g fill="#100f28"><circle cx="43" cy="72" r="2.7"/><path d="M39 76Q43 73 47 76L48 86L46 86L45 80L46 94H44L43 86L41 94H39L40 81L39 85H37Z"/></g><g fill="#fff">${Array.from({length:44},(_,k)=>`<circle cx="${(k*71)%116}" cy="${(k*13)%41}" r="${k%4===0?.85:.45}"/>`).join('')}<path d="M8 36L40 16L10 36Z"/></g></svg>`;
 return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(art).replace(/'/g,'%27');
}
