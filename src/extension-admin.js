const folderPattern=/^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,99}$/u;
const cacheKey='tauritavern-guard.extension-admin';
export const extensionId=(name,global)=>`${global?'global':'local'}:${name}`;
const ownNames=new Set(['stskiff','skiff','tauritavernguard','轻舟','轻舟tauritavernguard']);
const compact=text=>String(text??'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
function branchName(value) {
    if(typeof value!=='string'||!value||value.length>180||value==='@'||value.startsWith('-')||
        /[\x00-\x20\x7f~^:?*\[\\]/.test(value)||value.includes('..')||value.includes('@{')||
        value.split('/').some(part=>!part||part.startsWith('.')||part.endsWith('.')||part.endsWith('.lock'))) return '';
    return value;
}

function folderName(value) {
    if(typeof value!=='string') return '';
    const name=value.replace(/^(?:third-party\/|\/)/,'');
    return folderPattern.test(name)&&name.trim()===name&&!ownNames.has(compact(name))?name:'';
}

export function gitUrl(value) {
    if(typeof value!=='string'||value.length>1000||!/^https?:\/\/[^\s\\]+$/i.test(value.trim())) return '';
    try {
        const url=new URL(value.trim());
        if(url.username||url.password||url.search||url.hash) return '';
        const path=url.pathname.replace(/\/$/,'');
        const parts=path.split('/').slice(1).map(decodeURIComponent);
        if(parts.length<2||parts.some(part=>!part||part==='.'||part==='..'||!folderPattern.test(part))) return '';
        if(/^(github\.com|codeberg\.org|bitbucket\.org)$/i.test(url.hostname)&&parts.length!==2) return '';
        if(parts.includes('-')||/\.(?:html?|zip|tar|gz)$/i.test(parts.at(-1))) return '';
        url.pathname=path;
        return url.href;
    } catch {return '';}
}

export function actionableExtensions(items,manifest=()=>null,selfName='') {
    const rows=new Map();
    for(const item of Array.isArray(items)?items:[]) {
        const type=String(item?.type??item?.extensionType??'').toLowerCase();
        if(type!=='local'&&type!=='global') continue;
        const name=folderName(item.name);
        if(!name||compact(name)===compact(selfName)) continue;
        const meta=manifest(name)||{};
        if(ownNames.has(compact(meta.display_name))) continue;
        const global=type==='global';
        const id=extensionId(name,global);
        const version=typeof meta.version==='string'&&/^[\da-z.+_-]{1,40}$/i.test(meta.version)?meta.version:'';
        const label=typeof meta.display_name==='string'?meta.display_name.trim().slice(0,100):'';
        rows.set(id,{id,name,global,version,label});
    }
    return rows;
}

function requestBody(row) {
    return {extensionName:row.name,global:row.global};
}

export function createExtensionRequest(scope,headers,transport=globalThis.fetch,timeout=45000) {
    const pending=new Set();
    scope.add(()=>{for(const controller of pending) controller.abort();});
    return async function request(route,body,json=false) {
        if(scope.closed) throw Error('操作已取消');
        const controller=new AbortController();
        pending.add(controller);
        const aborted=new Promise((_,reject)=>{
            controller.signal.addEventListener('abort',()=>reject(Error(scope.closed?'操作已取消':'请求超时，结果请刷新核对')),{once:true});
        });
        const timer=setTimeout(()=>controller.abort(),timeout);
        try {
            return await Promise.race([aborted,(async()=>{
                const manifest=route==='manifest';
                if(manifest&&!folderName(body)) throw Error();
                const path=manifest?`/scripts/extensions/third-party/${encodeURIComponent(body)}/manifest.json`:'/api/extensions/'+route;
                const opts={method:body===undefined||manifest?'GET':'POST',headers:headers(),signal:controller.signal,redirect:'error'};
                if(opts.method==='POST') opts.body=JSON.stringify(body);
                const response=await transport(path,opts);
                if(!response.ok) throw Error(`宿主请求失败（HTTP ${response.status}）`);
                if(json) return await response.json();
                if(response.headers.get('content-type')?.includes('application/json')) {
                    const data=await response.json();
                    if(data===false||data?.ok===false||data?.success===false) throw Error('宿主未确认变更成功');
                }
                return true;
            })()]);
        } catch(error) {
            // Do not surface transport errors containing URLs or host paths.
            if(controller.signal.aborted||error.message==='宿主未确认变更成功'||/^宿主请求失败（HTTP \d+）$/.test(error.message)) throw error;
            throw Error('宿主扩展接口不可用');
        } finally {
            clearTimeout(timer);
            pending.delete(controller);
        }
    };
}

export async function resolveExtensionRemote(row,{request,cached,manifest,manual=''}) {
    let version;
    try {version=await request('version',requestBody(row),true);} catch { /* a damaged repository may not report its remote */ }
    const branch=branchName(version?.currentBranchName)||branchName(cached?.branch);
    for(const [value,source] of [[manual,'手动提供'],[version?.remoteUrl,'版本接口'],[cached?.remoteUrl,'本地缓存']]) {
        const remoteUrl=gitUrl(value);
        if(remoteUrl) return {remoteUrl,branch,source};
    }
    let meta;
    try {meta=typeof manifest==='function'?await manifest():manifest;} catch { /* optional fallback */ }
    const candidate=gitUrl(meta?.homePage??meta?.homepage);
    const repoOrigin=candidate&&new URL(candidate);
    const remoteUrl=repoOrigin&&(repoOrigin.pathname.endsWith('.git')||
        /^(github\.com|gitlab\.com|codeberg\.org|bitbucket\.org|gitee\.com)$/i.test(repoOrigin.hostname))?candidate:'';
    return {remoteUrl,branch,source:remoteUrl?'扩展清单':''};
}

function loadCache(local) {
    try {return JSON.parse(local?.getItem(cacheKey)||'{}')||{};}
    catch {return {};}
}

function cachedRows(items) {
    const rows=new Map();
    for(const item of (Array.isArray(items)?items:[]).slice(-200)) {
        const name=folderName(item?.name);
        const remoteUrl=gitUrl(item?.remoteUrl);
        if(!name||!remoteUrl||typeof item.global!=='boolean') continue;
        const id=extensionId(name,item.global);
        rows.set(id,{id,name,global:item.global,remoteUrl,branch:branchName(item.branch)});
    }
    return rows;
}

export function createExtensionAdmin(scope,{request,manifest=()=>null,local,notify=()=>{},selfName=''}) {
    const stored=loadCache(local);
    const cache=cachedRows(stored.cache);
    const recovery=cachedRows(stored.recovery);
    for(const [id,row] of recovery) if(compact(row.name)===compact(selfName)) recovery.delete(id);
    const removed=new Set((Array.isArray(stored.removed)?stored.removed:[]).map(folderName).filter(Boolean));
    const changed=new Set();
    const results=new Map();
    let rows=new Map(),busy=false,loaded=false;

    function persist() {
        try {local?.setItem(cacheKey,JSON.stringify({
            cache:[...cache.values()].slice(-200),recovery:[...recovery.values()].slice(-200),removed:[...removed].slice(-200),
        }));} catch { /* optional storage, recovery stays available in the session */ }
    }
    async function discover() {
        rows=actionableExtensions(await request('discover',undefined,true),manifest,selfName);
        loaded=true;
        for(const row of rows.values()) removed.delete(row.name);
        return rows;
    }
    function status(id,text) {
        results.set(id,text);
        if(!scope.closed) notify();
    }
    async function run(task) {
        if(busy||scope.closed) throw Error('已有扩展操作进行中');
        busy=true;
        notify();
        try {return await task();}
        finally {
            busy=false;
            if(!scope.closed) notify();
        }
    }
    async function remove(row) {
        await request('delete',requestBody(row));
        changed.add(row.id);
        removed.add(row.name);
        rows.delete(row.id);
        persist();
    }
    async function install(row) {
        await request('install',{url:row.remoteUrl,branch:row.branch||undefined,global:row.global});
        changed.add(row.id);
        removed.delete(row.name);
        recovery.delete(row.id);
        persist();
    }
    function remember(row,data) {
        const remoteUrl=gitUrl(data?.remoteUrl);
        const name=folderName(row?.name);
        if(!remoteUrl||!name||typeof row.global!=='boolean'||compact(name)===compact(selfName)) return;
        const id=extensionId(name,row.global);
        cache.set(id,{id,name,global:row.global,remoteUrl,branch:branchName(data.currentBranchName)});
        persist();
    }
    const api={
        remember,
        get rows(){return rows;},
        get pending(){return changed.size;},
        get busy(){return busy;},
        get loaded(){return loaded;},
        cache,recovery,removed,results,
        refresh:()=>run(discover),
        readBranch:id=>run(async()=>{
            const row=rows.get(id);
            if(!row) throw Error('扩展不在当前清单');
            const version=await request('version',requestBody(row),true);
            remember(row,version);
            const branch=branchName(version?.currentBranchName);
            status(id,branch?'分支 '+branch:'宿主未报告分支');
        }),
        prepare:id=>run(async()=>{
            // Resolve against the current native inventory, including extensions that failed to load.
            const row=(await discover()).get(id);
            if(!row) throw Error('扩展已不存在或不允许重装');
            const resolved=await resolveExtensionRemote(row,{request,cached:cache.get(id),manifest:async()=>{
                const meta=manifest(row.name);
                return meta?.homePage||meta?.homepage?meta:request('manifest',row.name,true);
            }});
            if(scope.closed) throw Error('操作已取消');
            if(resolved.remoteUrl) {
                cache.set(id,{...row,...resolved});
                persist();
            }
            return {...row,...resolved};
        }),
        deleteSelected:ids=>run(async()=>{
            const live=await discover();
            for(const id of new Set(ids)) {
                if(scope.closed) break;
                const row=live.get(id);
                if(!row) {status(id,'已跳过：不在当前可卸载清单');continue;}
                status(id,'正在删除');
                try {await remove(row);status(id,'删除成功，待刷新');}
                catch(error) {status(id,error.message);}
            }
        }),
        reinstall:(id,remoteUrl,branch)=>run(async()=>{
            const valid=gitUrl(remoteUrl);
            if(!valid) throw Error('请先确认有效的 Git 仓库地址');
            const row=(await discover()).get(id);
            if(!row) throw Error('扩展已不存在或不允许重装');
            const plan={...row,remoteUrl:valid,branch:branchName(branch)};
            cache.set(id,plan);
            // Store before deleting so interrupted requests still have a recoverable repository.
            recovery.set(id,plan);
            persist();
            status(id,'正在删除旧目录');
            try {await remove(row);}
            catch(error) {status(id,error.message);throw error;}
            status(id,'正在安装');
            try {await install(plan);status(id,'重装成功，待刷新');}
            catch(error) {status(id,'旧目录已删除，可重试安装');throw error;}
        }),
        retry:id=>run(async()=>{
            const plan=recovery.get(id);
            if(!plan||!gitUrl(plan.remoteUrl)) throw Error('没有可恢复的安装记录');
            if((await discover()).has(id)) throw Error('宿主仍报告扩展已安装，不执行续装');
            status(id,'正在重试安装');
            try {await install(plan);status(id,'安装成功，待刷新');}
            catch(error) {status(id,'安装失败，可再次重试');throw error;}
        }),
    };
    return api;
}
