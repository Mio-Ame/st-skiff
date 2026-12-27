const coreKeys = new Set([
    'disabledExtensions','api','apiUrl','apiKey','apiKeys','autoConnect','notifyUpdates',
    'expressionOverrides','memory','note','regex','regex_presets','character_allowed_regex','preset_allowed_regex',
    'tts','translate','variables','vectors','caption','expressions','gallery','quickReply','sd','chromadb','summarize',
    'connectionManager','dice','objective','randomizer','speech_recognition','rvc','hypebot',
    'attachments','character_attachments','disabled_attachments','tauritavern-guard','st-skiff',
    'websearch','webllm','quick_reply','translation','idle','captioning','assets','typing_indicator','timelines',
    'message_limit','injects','accuweather','voice','ui','extensions','extension_settings',
    '__proto__','constructor','prototype',
].map(normalize));
const encoder = new TextEncoder();
const unavailable = '宿主配置尚未就绪。请稍后重新扫描。';

function normalize(key) {
    return key.normalize('NFKC').toLowerCase().replace(/^(?:st|sillytavern)[\s_-]+/,'').replace(/[^\p{L}\p{N}]/gu,'');
}

function aliases(key) {
    const path=key.split(/[\\/]/).filter(Boolean);
    const name=(path.at(-1)||key).replace(/\.git$/i,'');
    const prefix=/^(?:(?:extension[-_. ]?settings|third[-_. ]?party)[-_. :]+)+/i;
    const suffix=/(?:[-_. :]+(?:extension[-_. ]?settings|settings|config|prefs|preferences|options|v\d+))+$/i;
    const base=name.replace(prefix,'').replace(suffix,'').replace(/(?:Settings|Config|Preferences|Options|Prefs)$/,'');
    return new Set([normalize(key),normalize(name),normalize(base)].filter(Boolean));
}

const knownAliases=[
    ['JS-Slash-Runner','TavernHelper','tavern_helper','酒馆助手'],
    ['Worldbook Organizer','worldbook_organizer','wbo'],
    ['ST-BaiBai-Tools','baibaitt','st_baibai_tools','柏宝箱'],
    ['Prompt Template','prompt_template','ST-Prompt-Template'],
    ['Curio','snapshot','chrono','时匣'],
    ['Folio','st-folio','folio_settings'],
].map(group=>group.flatMap(name=>[...aliases(name)]));

export function configSignals(win,host,installed) {
    const names=new Set(installed);
    for(const name of installed) {
        try {
            const display=host.getExtensionManifest?.(name)?.display_name;
            if(typeof display==='string') names.add(display);
        } catch { /* optional host API */ }
    }
    const doc=win.document;
    for(const el of doc.querySelectorAll('#extensions_settings [id],#extensions_settings2 [id]')) {
        const id=el.id;
        names.add(id.replace(/[-_](?:container|settings|panel|drawer|root)$/i,''));
    }
    if(win.TavernHelper||doc.querySelector('#tavern_helper,script[src*="JS-Slash-Runner" i]')) names.add('TavernHelper');
    return names;
}

function guard(installed,removed=[]) {
    const ids=new Set([...installed].flatMap(id=>[...aliases(id)]));
    const retired=new Set([...removed].flatMap(id=>[...aliases(id)]));
    for(const family of knownAliases) if(family.some(name=>ids.has(name))) {
        for(const name of family) ids.add(name);
    }
    const helper=ids.has(normalize('TavernHelper'));
    return key=>{
        const names=aliases(key);
        const namespace=normalize(key.split(/[.:/]/,1)[0]);
        if(coreKeys.has(namespace)||[...names].some(name=>coreKeys.has(name))) return 'core';
        if(helper&&/^th[-_.:]/i.test(key)) return 'installed';
        if([...names].some(name=>ids.has(name))) return 'installed';
        if(key.split(/[.:]/).slice(0,-1).some(part=>ids.has(normalize(part)))) return 'installed';
        return [...names].some(name=>retired.has(name))?'residual':'unknown';
    };
}

const canSelect=kind=>kind==='residual'||kind==='unknown';

function settingsOf(ctx) {
    const settings=ctx?.extensionSettings;
    return settings && typeof settings==='object' && !Array.isArray(settings) ? settings : null;
}

function readOnlyReason(ctx,settings,installed) {
    if(!settings) return unavailable;
    if(typeof ctx.saveSettingsDebounced!=='function'||!Object.isExtensible(settings)) return '宿主配置为只读或保存接口不可用。';
    if(!installed) return '安装清单尚未就绪，暂不可清理。';
    return '';
}

function serializeEntry(key,value) {
    const json=JSON.stringify(value);
    if(json===undefined) throw Error('配置项无法序列化。');
    return {json,bytes:encoder.encode(JSON.stringify(key)+':'+json).byteLength};
}

export function estimateEntryBytes(key,value) {
    return serializeEntry(key,value).bytes;
}

export function formatConfigBytes(bytes) {
    if(bytes===null) return '—';
    if(bytes<1024) return bytes+' B';
    const megabytes=bytes>=1024**2;
    return (bytes/(megabytes?1024**2:1024)).toFixed(2)+' '+(megabytes?'MB':'KB');
}

export function scanConfig(ctx,installed,removed=[]) {
    const source=settingsOf(ctx);
    const reason=readOnlyReason(ctx,source,installed);
    const status=guard(installed||[],removed);
    const rows=source ? Object.keys(source).map(key=>{
        const descriptor=Object.getOwnPropertyDescriptor(source,key);
        const kind=status(key);
        let bytes=null;
        if(descriptor && 'value' in descriptor) {
            try {bytes=estimateEntryBytes(key,descriptor.value);} catch { /* unreadable */ }
        }
        const selectable=!reason && canSelect(kind) && bytes!==null && descriptor.configurable && descriptor.writable;
        return {key,bytes,kind,selectable:!!selectable};
    }) : [];
    const order={residual:0,unknown:1,core:2,installed:2};
    rows.sort((a,b)=>order[a.kind]-order[b.kind]||
        (b.bytes??-1)-(a.bytes??-1)||a.key.localeCompare(b.key));
    return {source,reason,rows};
}

function selectedEntries(ctx,installed,keys,expected,deleting) {
    const settings=settingsOf(ctx);
    if(!settings||settings!==expected) throw Error('宿主配置已切换，请重新扫描。');
    const reason=readOnlyReason(ctx,settings,installed);
    if(deleting && reason) throw Error(reason);
    const status=guard(installed||[]);
    const selected=[...new Set(keys)];
    if(!selected.length) throw Error('请先逐项勾选配置。');
    return selected.map(key=>{
        const descriptor=Object.getOwnPropertyDescriptor(settings,key);
        if(!canSelect(status(key))||!descriptor?.enumerable||!descriptor.configurable||!descriptor.writable) {
            throw Error('选中项已变更或受保护，请重新扫描。');
        }
        let serialized;
        try {serialized=serializeEntry(key,descriptor.value);} catch {throw Error('选中项无法备份，请重新扫描。');}
        return {key,descriptor,...serialized};
    });
}

export function backupConfig(ctx,installed,keys,expected) {
    const entries=selectedEntries(ctx,installed,keys,expected,false);
    return '{\n'+entries.map(({key,json})=>'  '+JSON.stringify(key)+': '+json).join(',\n')+'\n}\n';
}

export async function cleanSelectedConfig(ctx,installed,keys,expected) {
    const entries=selectedEntries(ctx,installed,keys,expected,true);
    const removed=[];
    try {
        for(const entry of entries) {
            if(!Reflect.deleteProperty(expected,entry.key)) throw Error();
            removed.push(entry);
        }
        await ctx.saveSettingsDebounced();
    } catch {
        for(const {key,descriptor} of removed) {
            if(!Object.hasOwn(expected,key)) Reflect.defineProperty(expected,key,descriptor);
        }
        throw Error('清理或保存请求失败，请重新扫描核对。');
    }
    return {count:entries.length,bytes:entries.reduce((sum,entry)=>sum+entry.bytes,0)};
}
