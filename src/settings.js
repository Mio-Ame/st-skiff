export const flags = ['groupsOn','checks','notices','iosTileWake','altGreetingsGuard',
    'preventZoom','reduceMotion','box','spikes','mobileEditor','builtinStash','repairPrompt'];
export const strategies = ['normal','first','skip'];
export const policies = ['normal','3','7','30','inbox','mute'];
export const defaults = ['优先更新','日常常用','美化与主题','暂不更新'];
export const recipes = {
    'diag-only': {groupsOn:true, checks:true, box:true},
    balanced: {groupsOn:true, checks:true, box:true, reduceMotion:true},
    'ios-low-mem': {groupsOn:true, checks:true, box:true, reduceMotion:true, blurGuard:'cap', altGreetingsGuard:true},
};
export function recipe(name) {
    return { ...Object.fromEntries(flags.map(k=>[k,false])), blurGuard:'off', ...recipes[name] };
}
const record = v => v && typeof v === 'object' && !Array.isArray(v);
const pick = (choices,v) => choices.includes(v) ? v : choices[0];
export function label(v) {
    return typeof v === 'string' && /^[\p{L}\p{N} _.()@+-]{1,100}$/u.test(v) ? v.trim() : '';
}
function unique(items,key,limit) {
    const names = new Set();
    return (Array.isArray(items) ? items : []).slice(0,limit).filter(i=>{
        const n = record(i) && label(i[key]);
        if (!n || names.has(n)) return false;
        names.add(n);
        return true;
    });
}
function selector(value) {
    return typeof value === 'string' ? value.trim().slice(0,500) : '';
}
export function clean(v={}) {
    if (!record(v)) throw Error('配方格式错误');
    const groups = unique(v.groups ?? defaults.map(name=>({name})), 'name',64)
        .map(g=>({name:label(g.name), folded:g.folded===true, policy:pick(strategies,g.policy)}));
    return {
        schema:1, mode:pick(['auto','light','dark'],v.mode),
        color:typeof v.color==='string' && /^#[a-f\d]{6}$/i.test(v.color) ? v.color : '#4e6882',
        ...Object.fromEntries(flags.map(k=>[k,v[k]===true])),
        builtinKeep:Array.isArray(v.builtinKeep)?[...new Set(v.builtinKeep.filter(k=>
            typeof k==='string'&&/^[a-zA-Z]{1,20}$/.test(k)))].slice(0,32):[],
        editorMode:pick(['fold','focus'],v.editorMode),
        editorAllow:selector(v.editorAllow),
        editorDeny:selector(v.editorDeny),
        blurGuard:pick(['off','cap','disable'],v.blurGuard),
        groups,
        entries:unique(v.entries,'id',1024).map(e=>({id:label(e.id),
            group:groups.some(g=>g.name===e.group)?e.group:'',policy:pick(strategies,e.policy)})),
        rules:unique(v.rules,'keyword',128).map(r=>({keyword:label(r.keyword),policy:pick(policies,r.policy)})),
    };
}
export function parseRecipe(raw) {
    if (raw.length>300000) throw Error('配方过大');
    const v=JSON.parse(raw);
    if(v?.schema!==1 || !['groups','entries','rules'].every(k=>Array.isArray(v[k]))) throw Error('配方格式错误');
    return clean(v);
}
export const serialize = v=>JSON.stringify(clean(v));

export function storage(store,ctx,local) {
    const namespace='tauritavern-guard';
    let queue=Promise.resolve();
    async function access(key,value) {
        const write=value!==undefined;
        if(store?.tryGetJson && store.setJson) {
            try {
                if(write) return await store.setJson({namespace,key,value});
                const data=await store.tryGetJson({namespace,key});
                if(data.found) return data.value;
            } catch { /* restricted or unavailable */ }
        }
        const id=namespace+'.'+key;
        const settings=ctx?.extensionSettings;
        if(key!=='log' && settings && ctx.saveSettingsDebounced) {
            try {
                if(write) {
                    settings[id]=value;
                    ctx.saveSettingsDebounced();
                    return;
                }
                if(settings[id]!==undefined) return settings[id];
            } catch { /* frozen settings */ }
        }
        if(write) return local.setItem(id,JSON.stringify(value));
        return JSON.parse(local?.getItem(id)??'null');
    }
    return {
        read:key=>queue.then(()=>access(key)).catch(()=>null),
        write(key,v) {
            const snapshot=JSON.parse(JSON.stringify(v));
            queue=queue.then(()=>access(key,snapshot)).then(()=>true,()=>false);
            return queue;
        },
    };
}
