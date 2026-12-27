import {label} from './settings.js';
import {watchAdded} from './lifetime.js';

export function assign(prefs,id,patch) {
    const row=prefs.entries.find(e=>e.id===id);
    if(row) Object.assign(row,patch);
    else prefs.entries.push({id,group:'',policy:'normal',...patch});
}
export function organize(ids,prefs,query='') {
    const buckets=[...prefs.groups,{name:'',policy:'normal'}].map(g=>({...g,items:[]}));
    const index=new Map(buckets.map(g=>[g.name,g]));
    const entries=new Map(prefs.entries.map(e=>[e.id,e]));
    for(const id of new Set(ids)) {
        const row=entries.get(id);
        const group=index.get(row?.group)||index.get('');
        if(!(id+' '+group.name).toLowerCase().includes(query.trim().toLowerCase())) continue;
        const policy=row?.policy||'normal';
        const effective=[policy,group.policy].includes('skip')?'skip':
            [policy,group.policy].includes('first')?'first':'normal';
        group.items.push({id,policy,effective});
    }
    return buckets;
}
export function targets(ids,prefs,onlyFirst) {
    return organize(ids,prefs).flatMap(g=>g.items)
        .filter(e=>e.effective==='first'||(!onlyFirst&&e.effective!=='skip'))
        .sort((a,b)=>Number(b.effective==='first')-Number(a.effective==='first')).map(e=>e.id);
}
export function catalog(host,doc=document) {
    const types=host.extensionTypes||{};
    const list=new Map();
    function include(key,type) {
        const id=label(key.replace(/^(?:third-party)?\/?/,''));
        if(id) list.set(id,{type,key});
    }
    for(const key of host.extensionNames||Object.keys(types)) {
        if(key.startsWith('third-party/')||['global','local'].includes(types[key])) include(key,types[key]);
    }
    for(const block of doc.querySelectorAll('.extension_block[data-name]')) {
        if(block.closest('#chat')) continue;
        const key=block.dataset.name;
        if(/^(third-party)?\//.test(key)&&!list.has(key.split('/').pop())) include(key);
    }
    return list;
}
export async function checkVersions(ids,list,ctx,signal,report,remember=()=>{}) {
    for(const id of ids) {
        if(signal.aborted) return;
        const type=list.get(id)?.type;
        if(!['global','local'].includes(type)||!ctx.getRequestHeaders) {
            report(id,'请在原生面板检查');
            continue;
        }
        try {
            const response=await fetch('/api/extensions/version',{
                method:'POST',headers:ctx.getRequestHeaders(),signal,
                body:JSON.stringify({extensionName:'/'+id,global:type==='global'}),
            });
            if(!response.ok) throw Error();
            const data=await response.json();
            if(typeof data.isUpToDate!=='boolean') throw Error();
            if(!signal.aborted) {
                remember({name:id,global:type==='global'},data);
                report(id,data.isUpToDate?'已最新':'可更新');
            }
        } catch {
            if(!signal.aborted) report(id,'检查失败，请用原生面板');
        }
    }
}
export function enhance(scope,render) {
    const panels=new Map();
    watchAdded(scope,'.extension_block[data-name]',block=>{
        if(block.closest('#chat')) return;
        const parent=block.closest('dialog,.popup,[role="dialog"]')||block.parentElement;
        if(!parent||panels.has(parent)) return;
        const host=document.createElement('div');
        host.style.gridColumn='1 / -1';
        block.before(host);
        panels.set(parent,host);
        render(host);
    });
    scope.observe(document.body,()=>{
        for(const [parent,host] of panels) if(!host.isConnected) panels.delete(parent);
    });
    scope.add(()=>{ for(const host of panels.values()) host.remove(); });
}

export function nativeTarget(id,doc=document) {
    return Array.from(doc.querySelectorAll('.extension_block[data-name]')).find(el=>
        !el.closest('#chat')&&el.dataset.name.replace(/^(?:third-party)?\/?/,'')===id);
}
