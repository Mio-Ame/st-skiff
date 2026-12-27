import {ring} from './blackbox.js';

const registry=[
    ['omnic-core-engine','智械核芯','[id^="omnic-"],[data-omnic]', ['blurGuard','reduceMotion','iosTileWake','box']],
    ['st-baibai-tools','柏宝箱','[id^="baibai-"],[data-baibai]', ['preventZoom','reduceMotion','altGreetingsGuard']],
    ['baibaitt','柏宝箱 TT','[id^="baibaitt-"]', ['preventZoom','reduceMotion','altGreetingsGuard']],
    ['cocktail','鸡尾酒','[id^="cocktail-"]:not([id^="cocktail-plus"])', ['iosTileWake']],
    ['cocktail-plus','鸡尾酒 Plus','[id^="cocktail-plus"]', ['iosTileWake']],
    ['st-mate','砚台','[id^="st-mate"],[data-st-mate]', ['iosTileWake','reduceMotion','blurGuard']],
];
const normalize=id=>id.toLowerCase().split('/').pop().replace(/\.git$/,'');
const REGION_MAP=[
    ['#chat','聊天消息区'],
    ['#extensions_settings','扩展设置区'],
    ['#extensions_settings2','扩展设置区'],
    ['#top-settings-holder','顶部设置抽屉'],
    ['#left-nav-panel','左侧设置抽屉'],
    ['#right-nav-panel','右侧角色抽屉'],
    ['#world_popup','世界书面板'],
    ['#WorldInfo','世界书面板'],
    ['#shadow_popup','系统弹窗层'],
    ['#dialogue_popup','对话弹窗层'],
    ['#form_sheld','底部输入栏'],
];

const TEXTAREA_MAP=[
    ['#description_textarea','角色描述框'],
    ['#firstmessage_textarea','角色开场白框'],
    ['#personality_textarea','角色性格框'],
    ['#scenario_textarea','场景设定框'],
    ['#mes_example_textarea','对话示例框'],
    ['#creator_notes_textarea','作者备注框'],
    ['#system_prompt','主系统提示词'],
    ['#jailbreak_prompt','越狱/后置提示词'],
    ['#custom_css','自定义主题 CSS'],
    ['.alternate_greeting_text','其他开场白编辑框'],
    ['.alternate_greetings_list','其他开场白编辑区'],
    ['#world_info_content','世界书条目正文'],
];

const knownTags=new Set(['div','section','article','aside','main','dialog','textarea','img',
    'button','input','span','label','form','ul','li','p','body','html','canvas','svg']);
const knownClasses=new Set(['drawer','overlay','popup','alternate_greetings_list','world_entry_edit']);
const knownSelectors=new Set([...REGION_MAP,...TEXTAREA_MAP].map(([selector])=>selector));
const knownLabels=new Set([...REGION_MAP,...TEXTAREA_MAP].map(([,label])=>label));
const labelPrefixes=new Set([...knownLabels,'页面浮层/顶层','扩展面板','设置抽屉']);

function safeTarget(value) {
    if(typeof value!=='string') return '元素';
    if(knownSelectors.has(value)) return value;
    const [tag,...classes]=value.split('.');
    if(!knownTags.has(tag)) return '元素';
    return [tag,...classes.filter(c=>knownClasses.has(c)).slice(0,2)].join('.');
}

function safeTag(el) {
    if(!el?.tagName) return '元素';
    const id='#'+el.id;
    if(knownSelectors.has(id)) return id;
    const tag=el.tagName.toLowerCase();
    if(!knownTags.has(tag)) return '元素';
    const classes=Array.from(el.classList||[]).filter(c=>knownClasses.has(c)).slice(0,2);
    return [tag,...classes].join('.');
}

function describeElement(el) {
    const region=REGION_MAP.find(([selector])=>el?.closest?.(selector))?.[1] || '页面浮层/顶层';
    const target=safeTag(el);
    return {target,label:`${region} › ${target}`};
}

function describeTextarea(el) {
    const known=TEXTAREA_MAP.find(([selector])=>el.matches(selector)||el.closest(selector));
    return known ? {target:known[0],label:known[1]} : describeElement(el);
}

function safeLabel(value,target) {
    const safe=safeTarget(target);
    if(knownLabels.has(value)) return value;
    const prefix=typeof value==='string'?value.split(' › ',1)[0]:'';
    return labelPrefixes.has(prefix)?`${prefix} › ${safe}`:safe;
}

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
        const match=s=>normalize(s)===id;
        const dom=!!doc?.querySelector(selector);
        const installed=ids.some(match);
        const off=disabled.some(match);
        if(!installed&&!dom) continue;
        plugins.push({id,name,status:off?'已禁用':dom?'检测到界面':'已安装'});
        if(!off) for(const key of keys) hint(key,name);
    }
    return {host:isTT?'TT':'ST',version,tier,plugins,hints};
}

export function radius(filter) {
    return Math.max(0,...Array.from((filter||'').matchAll(/blur\(([\d.]+)px\)/g),m=>Number(m[1])));
}

export function examine(doc=document) {
    const t0=typeof performance!=='undefined'?performance.now():Date.now();
    const all=doc.querySelectorAll('*');
    const total=all.length;
    let filters=0,heavy=0,largeText=0,images=0,hidden=0,willChange=0,animated=0;
    const filterMap=new Map();
    const heavyMap=new Map();
    const largeTextItems=[];
    const imageItems=[];

    for(const el of all) {
        const style=getComputedStyle(el);
        if(style.display==='none') hidden++;
        if(style.willChange&&style.willChange!=='auto') willChange++;
        if(style.animationName&&style.animationName!=='none') animated++;
        const filter=style.backdropFilter||style.webkitBackdropFilter;
        if(filter && filter!=='none') {
            filters++;
            const px=radius(filter);
            const info=describeElement(el);
            const prev=filterMap.get(info.label)||{label:info.label,target:info.target,count:0,maxBlur:0};
            prev.count++;
            if(px>prev.maxBlur) prev.maxBlur=px;
            filterMap.set(info.label,prev);
            if(px>12) {
                heavy++;
                const visible=style.display!=='none'&&style.visibility!=='hidden';
                const hKey=`${info.label}|${visible?1:0}`;
                const hPrev=heavyMap.get(hKey)||{label:info.label,target:info.target,blurPx:px,visible,count:0};
                hPrev.count++;
                hPrev.blurPx=Math.max(hPrev.blurPx,Math.round(px*10)/10);
                heavyMap.set(hKey,hPrev);
            }
        }
        if(el.tagName==='TEXTAREA' && el.textLength>12000) {
            largeText++;
            if(largeTextItems.length<10) {
                const tInfo=describeTextarea(el);
                largeTextItems.push({label:tInfo.label,target:tInfo.target,chars:el.textLength});
            }
        }
        if(el.tagName==='IMG' && el.naturalWidth*el.naturalHeight>4000000 &&
            el.clientWidth && el.naturalWidth>el.clientWidth*2) {
            images++;
            if(imageItems.length<10) {
                const iInfo=describeElement(el);
                imageItems.push({
                    label:iInfo.label,target:iInfo.target,
                    natural:`${el.naturalWidth}x${el.naturalHeight}`,
                    displayWidth:Math.round(el.clientWidth),
                });
            }
        }
    }

    const regionMap=new Map();
    for(const [sel,label] of REGION_MAP) {
        const node=doc.querySelector(sel);
        if(!node) continue;
        const count=node.querySelectorAll('*').length+1;
        const prev=regionMap.get(label)||{label,target:sel,nodes:0};
        prev.nodes+=count;
        regionMap.set(label,prev);
    }
    const regions=[...regionMap.values()]
        .map(r=>({...r,pct:total?Math.min(100,Math.round(r.nodes/total*1000)/10):0}))
        .sort((a,b)=>b.nodes-a.nodes)
        .slice(0,7);

    // Sub-container breakdown for heavy extension / settings drawers
    const subPanels=[];
    for(const parentSel of ['#extensions_settings','#extensions_settings2','#top-settings-holder']) {
        const hostNode=doc.querySelector(parentSel);
        if(!hostNode) continue;
        for(const child of hostNode.children) {
            if(child.id==='tauritavern-guard') continue;
            const count=child.querySelectorAll('*').length+1;
            if(count<120) continue;
            const t=safeTag(child);
            subPanels.push({
                label:`${parentSel.includes('extension')?'扩展面板':'设置抽屉'} › ${t}`,
                target:t,nodes:count,pct:total?Math.round(count/total*1000)/10:0,
            });
        }
    }
    const topPanels=subPanels.sort((a,b)=>b.nodes-a.nodes).slice(0,6);

    const heavyItems=[...heavyMap.values()]
        .sort((a,b)=>Number(b.visible)-Number(a.visible)||b.blurPx-a.blurPx||b.count-a.count)
        .slice(0,8);

    const filterHotspots=[...filterMap.values()]
        .sort((a,b)=>b.maxBlur-a.maxBlur||b.count-a.count)
        .slice(0,8);

    const t1=typeof performance!=='undefined'?performance.now():Date.now();
    const scanMs=Math.max(0,Math.round(t1-t0));
    const risk=Number(total>6000)+Number(filters>20||heavy>0)+Number(largeText>0)+Number(images>0);
    return {
        nodes:total,filters,heavy,largeText,images,
        score:risk>=3||total>20000?'🔴 高':risk?'🟡 中':'🟢 低',
        detail:{
            scanMs,
            hiddenNodes:hidden,
            willChange,
            animated,
            regions,
            topPanels,
            filterHotspots,
            heavyItems,
            largeTextItems,
            imageItems,
        },
    };
}

const number=v=>Number.isFinite(v)?Math.max(0,v):0;
const list=(v,limit,project)=>(Array.isArray(v)?v:[]).filter(Boolean).slice(0,limit).map(project);

function reportStats(stats) {
    if(!stats) return undefined;
    const {nodes,filters,heavy,largeText,images,score,detail:d}=stats;
    const record={nodes:number(nodes),filters:number(filters),heavy:number(heavy),largeText:number(largeText),
        images:number(images),score:['🔴 高','🟡 中','🟢 低'].includes(score)?score:'🟢 低'};
    if(d) record.detail={
        scanMs:number(d.scanMs),hiddenNodes:number(d.hiddenNodes),willChange:number(d.willChange),animated:number(d.animated),
        regions:list(d.regions,8,r=>({
            label:safeLabel(r.label,r.target),target:safeTarget(r.target),
            nodes:number(r.nodes),pct:Math.min(100,number(r.pct)),
        })),
        topPanels:list(d.topPanels,6,p=>({label:safeLabel(p.label,p.target),target:safeTarget(p.target),
            nodes:number(p.nodes),pct:Math.min(100,number(p.pct))})),
        heavyItems:list(d.heavyItems,8,h=>({label:safeLabel(h.label,h.target),target:safeTarget(h.target),
            blurPx:number(h.blurPx),visible:h.visible===true,count:number(h.count)})),
        filterHotspots:list(d.filterHotspots,8,f=>({label:safeLabel(f.label,f.target),target:safeTarget(f.target),count:number(f.count),maxBlur:number(f.maxBlur)})),
        largeTextItems:list(d.largeTextItems,10,t=>({label:safeLabel(t.label,t.target),target:safeTarget(t.target),chars:number(t.chars)})),
        imageItems:list(d.imageItems,10,img=>({
            label:safeLabel(img.label,img.target),target:safeTarget(img.target),natural:/^\d{1,8}x\d{1,8}$/.test(img.natural)?img.natural:'未知',
            displayWidth:number(img.displayWidth),
        })),
    };
    return record;
}

function safeVersion(version) {
    return typeof version==='string' && /^\d{1,3}\.\d{1,3}(?:\.\d{1,4})?$/.test(version)?version:'未知';
}

export function formatReport({version='0.1.0',environment,stats,previous=[],events=[]}) {
    version=safeVersion(version);
    stats=reportStats(stats);
    previous=ring(previous);
    events=ring(events);
    environment={
        host:['TT','ST'].includes(environment?.host)?environment.host:'未知',
        version:safeVersion(environment?.version),
        plugins:registry.filter(([id])=>environment?.plugins?.some(p=>p?.id===id))
            .map(([id,name])=>({id,name})),
    };
    const lines=['# 轻舟脱敏性能诊断报告',''];
    const envVer=environment?.version&&environment.version!=='未知'?' '+environment.version:'';
    lines.push(`- 宿主环境：${environment?.host||'未知'}${envVer}（轻舟 v${version}）`);
    if(stats) {
        const riskText=stats.score?.includes('高')?'高风险':stats.score?.includes('中')?'中风险':'低风险';
        lines.push(`- 综合评估：${riskText}`);
        lines.push(`- 核心指标：页面元素 ${stats.nodes}｜毛玻璃滤镜 ${stats.filters}｜重度模糊(>12px) ${stats.heavy}｜超长编辑框 ${stats.largeText}｜超大原图 ${stats.images}`);
        const d=stats.detail;
        if(d) {
            lines.push(`- 流畅度概况：本次扫描耗时 ${d.scanMs}ms｜隐藏元素 ${d.hiddenNodes}｜运行中动画 ${d.animated}｜高开销合成层 ${d.willChange}`);
            if(d.regions?.length) {
                lines.push('','## 页面元素分布（按区域 Top，含父子嵌套）');
                for(const r of d.regions) lines.push(`- ${r.label}（${r.target}）：${r.nodes} 个元素（约 ${r.pct}%）`);
            }
            if(d.topPanels?.length) {
                lines.push('','## 较重的设置/扩展子面板');
                for(const p of d.topPanels) lines.push(`- ${p.label}：${p.nodes} 个元素（约 ${p.pct}%）`);
            }
            if(d.heavyItems?.length) {
                lines.push('','## 重度毛玻璃来源（>12px）');
                for(const h of d.heavyItems) lines.push(`- ${h.label} × ${h.count}：blur(${h.blurPx}px)（${h.visible?'当前可见':'当前隐藏'}）`);
            }
            if(d.filterHotspots?.length) {
                lines.push('','## 毛玻璃滤镜分布');
                for(const f of d.filterHotspots) lines.push(`- ${f.label} × ${f.count}（最高 ${f.maxBlur}px）`);
            }
            if(d.largeTextItems?.length) {
                lines.push('','## 超长文本框（>12,000 字）');
                for(const t of d.largeTextItems) lines.push(`- ${t.label}（${t.target}）：约 ${t.chars} 字符`);
            }
            if(d.imageItems?.length) {
                lines.push('','## 超大原图');
                for(const img of d.imageItems) lines.push(`- ${img.label}：原图 ${img.natural}，显示宽度 ${img.displayWidth}px`);
            }
        }
    } else {
        lines.push('- 尚未执行本次性能体检');
    }
    const longTasks=events.filter(e=>e.type==='long');
    const spikes=events.filter(e=>e.type==='growth');
    if(longTasks.length||spikes.length||previous.length) {
        lines.push('','## 异常与卡顿记录');
        if(longTasks.length) {
            const maxLong=Math.max(...longTasks.map(e=>e.value||0));
            lines.push(`- 主线程卡顿（>100ms）：${longTasks.length} 次，最长 ${maxLong}ms`);
        }
        if(spikes.length) {
            const maxSpike=Math.max(...spikes.map(e=>e.value||0));
            lines.push(`- 页面元素突增（≥500）：${spikes.length} 次，单批最高 +${maxSpike}`);
        }
        if(previous.length) lines.push(`- 上次疑似异常中断前事件：${previous.map(e=>e.type+(e.value?'('+e.value+')':'')).join(' → ')}`);
    }
    lines.push('','> 报告仅包含宿主类型、已知扩展、渲染统计与固定事件摘要。');
    lines.push('','```json',JSON.stringify({version,environment,stats,previous,events}),'```');
    return lines.join('\n');
}
