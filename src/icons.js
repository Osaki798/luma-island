const shapes={
 phone:'<rect x="6" y="2" width="12" height="20" rx="3"/><path d="M10 5h4m-3 14h2"/>',
 mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3"/>',
 assistant:'<path d="M3 13Q11 12 12 3Q13 12 21 13Q13 14 12 22Q11 14 3 13Z"/><path d="M19 2v5m-2.5-2.5h5"/>',
 folder:'<path d="M2 7V5a1 1 0 0 1 1-1h6l2 3h10a1 1 0 0 1 1 1v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2ZM2 10h20"/>',
 send:'<path d="M12 20V4m-7 7 7-7 7 7"/>',

 music:'<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="18" cy="15.5" rx="3" ry="2.5"/>',
 expand:'<path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/>',
 shrink:'<path d="M3 9h6V3m6 0v6h6M9 21v-6H3m18 0h-6v6"/>',
 chevron:'<path d="m6 9 6 6 6-6"/>',
 back10:'<path d="M4 5v5h5M4 10a9 9 0 1 1 1 7"/><path d="M8 13l1-1v5m4-3v1a1.7 2 0 0 0 3.4 0v-1a1.7 2 0 0 0-3.4 0" stroke-width="1.4"/>',
 forward10:'<path d="M20 5v5h-5m5 0a9 9 0 1 0-1 7"/><path d="M8 13l1-1v5m4-3v1a1.7 2 0 0 0 3.4 0v-1a1.7 2 0 0 0-3.4 0" stroke-width="1.4"/>',
 home:'<rect x="3" y="3" width="7" height="7" rx="2.2"/><rect x="14" y="3" width="7" height="7" rx="2.2"/><rect x="3" y="14" width="7" height="7" rx="2.2"/><rect x="14" y="14" width="7" height="7" rx="2.2"/>',
 tasks:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
 clip:'<rect x="5" y="5" width="14" height="16" rx="3"/><rect x="9" y="3" width="6" height="4" rx="1.5" fill="var(--base)"/><path d="M9 12h6m-6 4h4"/>',
 text:'<path d="M3 19 9 5l6 14m-9.6-5h7.2m1.4-5h8m-4 0v10m-2.5 0h5"/>',
 notes:'<path d="M5 3.5h14A1.5 1.5 0 0 1 20.5 5v9.5l-6 6H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5ZM14 20v-4a2 2 0 0 1 2-2h4M8 9h8m-8 4h3"/>',
 weather:'<path d="M7.4 19H6a4 4 0 0 1-.2-8A6 6 0 0 1 17 10a4.5 4.5 0 1 1 .5 9Z"/>',
 settings:'<circle cx="12" cy="12" r="3.3"/><path d="m9.2 4 .5-2h4.6l.5 2 2.2 1.3 2.1-.6 2.3 4-1.6 1.6v3.2l1.6 1.7-2.3 4-2.1-.6-2.2 1.3-.5 2H9.7l-.5-2L7 18.6l-2.1.6-2.3-4 1.6-1.7v-3.2L2.6 8.7l2.3-4 2.1.6z"/>',
 pin:'<path d="M7 3h10m-9 0v7l-3 3v2h14v-2l-3-3V3m-4 12v6"/>',
 up:'<path d="m6 14 6-6 6 6"/>',down:'<path d="m6 10 6 6 6-6"/>',back:'<path d="m14 6-6 6 6 6"/>',
 wifi:'<path d="M2 8a16 16 0 0 1 20 0M5.5 12a10.5 10.5 0 0 1 13 0M9 16a5 5 0 0 1 6 0"/><circle cx="12" cy="19.4" r="1.15" fill="currentColor" stroke="none"/>',
 bt:'<path d="m6 7 12 10-6 5V2l6 5L6 17"/>', display:'<rect x="2.5" y="4" width="19" height="13" rx="3"/><path d="M12 17v3m-4 0h8"/>',
 moon:'<path d="M20.7 14.2A9 9 0 0 1 9.8 3.3a9 9 0 1 0 10.9 10.9Z"/>',
 focus:'<circle cx="12" cy="12" r="7"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
 sun:'<circle cx="12" cy="12" r="4.3"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4"/>',
 sunset:'<path d="M2 16h20M6 20h12M6 16a6 6 0 0 1 12 0M12 4v3M3.3 7l2 2m15.4-2-2 2"/>',
 vol:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM15 9q3 3 0 6m3-9q6 6 0 12"/>',
 mute:'<path d="M11 4 5.5 9H2v6h3.5l5.5 5ZM16 10l5 5m0-5-5 5"/>',
 sound:'<path d="M4 20v-5m0-4V4m8 16V9m0-4V4m8 16v-3m0-4V4M1 13h6m2-6h6m2 8h6"/>',
 play:'<path stroke="none" fill="currentColor" d="M6 4.5Q6 1 9 2.9l12 7.3q2.6 1.8 0 3.6L9 21q-3 2-3-1.5Z"/>',
 pause:'<rect x="5" y="3" height="18" width="5" rx="1.8" fill="currentColor" stroke="none"/><rect x="14" y="3" height="18" width="5" rx="1.8" fill="currentColor" stroke="none"/>',
 next:'<path d="M4 5.5Q4 3 6 4L16 11Q17 12 16 13L6 20Q4 21 4 18.5Z" fill="currentColor" stroke="none"/><path d="M19 5v14" stroke-width="3.5"/>',
 shuffle:'<path d="M3 6h2c5 0 7 12 12 12h4m-3-3 3 3-3 3M3 18h2q2 0 4-3M15 7q1-1 2-1h4m-3-3 3 3-3 3"/>',
 repeat:'<path d="M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3m4 4v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3"/>',
 plus:'<path d="M5 12h14M12 5v14"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',check:'<path d="m4 12 5 5 11-11"/>',
 edit:'<path d="M4 16 16 4q2-2 4 0t0 4L8 20l-5 1zM14 6l4 4"/>',
 copy:'<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M15 6V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1"/>',
 clear:'<path d="M3 6h18m-15 0 1 13q0 2 2 2h6q2 0 2-2l1-13M9 6V3h6v3m-5 4v7m4-7v7"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="M16 16l5 5"/>',
 reload:'<path d="M20 5v5h-5m5 0a8 8 0 1 0-1 7"/>',
 star:'<path d="m12 2 3.1 6.4 7 1-5 5 1.2 7L12 18l-6.3 3.4 1.2-7-5-5 7-1z"/>',
 undo:'<path d="M8 5 3 10l5 5m-5-5h12a5 5 0 1 1 0 10h-4"/>',
 arrow:'<path d="M6 18 18 6H8m10 0v10"/>',stop:'<rect x="5" y="5" width="14" height="14" fill="currentColor" rx="2"/>',
 win:'<path d="M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z" fill="currentColor" stroke="none"/>',
 brand:'<path d="M2 13Q10.6 11.6 12.5 2Q14 11 22 11Q13 13 11.5 22Q10 13.5 2 13" fill="currentColor"/><path d="M17 5h4m-2-2v4"/>'
};
function icon(k,z=19){return `<svg aria-hidden="true" width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" ${k==='prev'?'style="transform:scaleX(-1)"':''}>${shapes[k==='prev'?'next':k]||''}</svg>`}
function metIcon(c,day=true,size=26){
 let clear=c===0,cloud=c!==0&&c!==1,wet=c>=50,snow=(c>=71&&c<=77)||c===85||c===86;
 return `<svg class="weatherIcon" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 32 32">${c<=2?`<g transform="translate(${clear?16:21} ${clear?16:11}) scale(${clear?1.24:.94})">${day?'<circle r="7.5" fill="#ffca54"/><path d="M0 -9v-2M0 9v2M9 0h2M-9 0h-2M6.6 -6.6l1.6 -1.6M-6.6 6.6l-1.6 1.6M6.6 6.6l1.6 1.6M-6.6 -6.6l-1.6 -1.6" stroke="#ffe59a" stroke-linecap="round" stroke-width="1.7"/>':'<path d="M-1 -9a9.5 9.5 0 1 0 10 11A9 9 0 0 1 -1 -9" fill="#ffe49a"/>'}</g>`:''}
 ${cloud||c===1?`<g transform="translate(${c===1?2:0} ${wet?-4:0})"><path d="M8 27a6.6 6.6 0 1 1 .4-13.2A8 8 0 0 1 23.7 16 5.6 5.6 0 1 1 23 27" fill="#d4e5ff"/><path d="M8 27a6.6 6.6 0 0 1-2-12.8 6.5 6.5 0 0 0 3.5 10.3H23a6 6 0 0 0 5-2.2A5.7 5.7 0 0 1 22 27" fill="#acc6ef"/></g>`:''}
 ${wet?`<path d="${snow?'M9 27h.1M15 28h.1M21 27h.1':c>=95?'M17 21l-4 5h4l-3 5':'M10 25l-2 4m8-4-2 4m8-4-2 4'}" stroke="${snow?'#fff':c>=95?'#ffcd57':'#7fcaff'}" stroke-width="2.6" stroke-linecap="round" fill="none"/>`:''}</svg>`
}
