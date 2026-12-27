const registry=[
    ['omnic-core-engine','智械核芯','[id^="omnic-"],[data-omnic]', ['blurGuard','reduceMotion','iosTileWake','box']],
    ['st-baibai-tools','柏宝箱','[id^="baibai-"],[data-baibai]', ['preventZoom','reduceMotion','altGreetingsGuard']],
    ['baibaitt','柏宝箱 TT','[id^="baibaitt-"]', ['preventZoom','reduceMotion','altGreetingsGuard']],
    ['cocktail','鸡尾酒','[id^="cocktail-"]:not([id^="cocktail-plus"])', ['iosTileWake']],
    ['cocktail-plus','鸡尾酒 Plus','[id^="cocktail-plus"]', ['iosTileWake']],
    ['st-mate','砚台','[id^="st-mate"],[data-st-mate]', ['iosTileWake','reduceMotion','blurGuard']],
    ['wbo','WBO','[class^="wbo-"],[id^="weg-"]', ['blurGuard']],
    ['snapshot','时匣','[id^="st-chrono-"],[data-chrono-root]', ['blurGuard']],
];
const normalize=id=>id.toLowerCase().split('/').pop().replace(/\.git$/,'');
export function detect(win,ids=[],disabled=[],doc=win.document) {
    const tt=win.__TAURITAVERN__ || win.TauriTavern;
    const isTT=!!(tt||win.__TAURITAVERN_MAIN_READY__||win.__TAURI_INTERNALS__||win.__TAURI__);
    const raw=isTT ? tt?.appVersion??tt?.version??tt?.app?.version??win.__TAURITAVERN_VERSION__ :
        win.SillyTavern?.version??win.currentVersion;
    const version=String(raw).match(/\d{1,3}\.\d{1,3}(?:\.\d{1,4})?/)?.[0]||'未知';
    const [major,minor]=version.split('.').map(Number);
    const tier=!isTT?'ST':!major?'未知':major>2 || major===2&&minor>=5?'≥2.5':major===2&&minor===4?'2.4':'<2.4';
    const hints={};
    function hint(k,msg) { (hints[k]??=[]).push(msg); }
    if(tier==='≥2.5') {
        hint('preventZoom','宿主已部分修复，按需开启');
        hint('iosTileWake','TT 原生聊天渲染');
    }
    const plugins=[];
    for(const [id,name,selector,keys] of registry) {
        const match=s=>[id,...(id==='snapshot'?['chrono','st-chrono']:id==='wbo'?['worldbook-organizer']:[])].includes(normalize(s));
        const dom=!!doc?.querySelector(selector);
        const off=disabled.some(match);
        if(!ids.some(match)&&!dom&&!off) continue;
        plugins.push({id,name,status:off?'已禁用':dom?'检测到界面':ids.some(match)?'已安装，未列为禁用':'未知'});
        if(!off) for(const key of keys) hint(key,name);
    }
    return {host:isTT?'TT':'ST',version,tier,plugins,hints};
}
export function radius(filter) {
    return Math.max(0,...Array.from((filter||'').matchAll(/blur\(([\d.]+)px\)/g),m=>Number(m[1])));
}
export function examine(doc=document) {
    const all=doc.querySelectorAll('*');
    let filters=0,heavy=0,largeText=0,images=0;
    for(const el of all) {
        const style=getComputedStyle(el);
        const filter=style.backdropFilter||style.webkitBackdropFilter;
        if(filter && filter!=='none') filters++;
        if(radius(filter)>12) heavy++;
        if(el.tagName==='TEXTAREA' && el.textLength>12000) largeText++;
        if(el.tagName==='IMG' && el.naturalWidth*el.naturalHeight>4000000 &&
            el.clientWidth && el.naturalWidth>el.clientWidth*2) images++;
    }
    const risk=Number(all.length>6000)+Number(filters>20||heavy>0)+Number(largeText>0)+Number(images>0);
    return {nodes:all.length,filters,heavy,largeText,images,score:risk>=3||all.length>20000?'🔴 高':risk?'🟡 中':'🟢 低'};
}
