import {clean,storage} from './src/settings.js';
import {detect,examine,formatReport} from './src/diagnostics.js';
import {track,previous,ring} from './src/blackbox.js';
import {lifetime} from './src/lifetime.js';
import {optimize} from './src/optimizers.js';
import {catalog,checkVersions,enhance,targets} from './src/ext-manager.js';
import {guard,sanitizeLedger,SCRIPT_NOTICE_ID} from './src/update-notice-guard.js';
import {panel} from './src/panel.js';
import {installMobileEditor} from './src/mobile-editor.js';
import {actionableExtensions,createExtensionAdmin,createExtensionRequest} from './src/extension-admin.js';
import {observeReinstallPrompt} from './src/reinstall-prompt.js';
import {configSignals} from './src/config-cleanup.js';
import {observeBuiltinDrawers} from './src/builtin-drawers.js';
import {bindModalViewport} from './src/modal-viewport.js';

const SVG_NS='http://www.w3.org/2000/svg';
let session, persistSafety, activeModal;

function createMenuItem(onToggle) {
    const item=document.createElement('div');
    item.id='tauritavern-guard-menu-item';
    item.className='list-group-item flex-container flexGap5 interactable';
    item.setAttribute('role','button');
    item.tabIndex=0;
    const svg=document.createElementNS(SVG_NS,'svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('width','16');
    svg.setAttribute('height','16');
    svg.setAttribute('fill','none');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('stroke-width','1.85');
    svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('stroke-linejoin','round');
    svg.setAttribute('aria-hidden','true');
    svg.style.flexShrink='0';
    svg.style.opacity='0.88';
    for(const d of ['M12 3L4.5 6.8v5.7c0 4.8 3.2 7.8 7.5 8.8 4.3-1 7.5-4 7.5-8.8V6.8L12 3z','M9.2 12.4l2 2 3.8-4.2']) {
        const path=document.createElementNS(SVG_NS,'path');
        path.setAttribute('d',d);
        svg.append(path);
    }
    const labelEl=document.createElement('span');
    labelEl.textContent='轻舟';
    item.append(svg,labelEl);
    item.onclick=onToggle;
    item.onkeydown=e=>{
        if(e.key==='Enter'||e.key===' ') {e.preventDefault();onToggle();}
    };
    return item;
}

export function disable() {
    persistSafety?.(true);
    session?.stop();
    session=null;
    activeModal=null;
}

export function open() { activeModal?.open(); }
export function close() { activeModal?.close(); }

export async function enable(win=window,explicit=true) {
    if(session) return;
    const life=session=lifetime();
    try {
        await (win.__TAURITAVERN__?.ready??win.__TAURITAVERN_MAIN_READY__);
    } catch { /* ST storage fallback */ }
    const host=await import('../../../extensions.js').catch(()=>({}));
    const ctx=win.SillyTavern?.getContext?.()||{};
    let local;
    try {local=win.localStorage;} catch { /* restricted webview */ }
    const db=storage(win.__TAURITAVERN__?.api?.extension?.store??win.api?.extension?.store,ctx,local);
    const [prefs,log,ledger,safety]=await Promise.all(['prefs','log','ledger','safety'].map(k=>db.read(k)));
    if(life.closed) return;
    persistSafety=value=>db.write('safety',value);
    if(safety===true&&!explicit) {life.stop();session=null;return;}
    if(explicit) persistSafety(false);

    const hostEl=document.createElement('div');
    hostEl.id='tauritavern-guard';
    const popups=new Set();
    let controller,controls,recorder,events=ring(log),readLog=()=>events;
    let escHandler=null, modalLife, redrawPending=false;
    const backupUrls=new Map();

    function releaseBackupUrl(url) {
        clearTimeout(backupUrls.get(url));
        backupUrls.delete(url);
        win.URL.revokeObjectURL(url);
    }

    function detachEsc() {
        if(escHandler) {
            win.removeEventListener('keydown',escHandler,true);
            escHandler=null;
        }
    }

    const selfName=decodeURIComponent(new URL('.',import.meta.url).pathname.split('/').filter(Boolean).at(-1)||'');
    function manifest(name) {
        try {return host.getExtensionManifest?.(name)||null;}
        catch {return null;}
    }
    function headers() {
        const live=win.SillyTavern?.getContext?.()||ctx;
        if(typeof live.getRequestHeaders!=='function') throw Error('宿主扩展接口未就绪');
        return live.getRequestHeaders();
    }

    const s={
        p:clean(prefs?.schema===1?prefs:{}),page:'体检',tool:'ext',query:'',noticeQuery:'',crash:previous(events),
        results:new Map(),ledger:sanitizeLedger(ledger),message:'',isOpen:false,
        batchMode:false,selected:new Set(),addingGroup:false,detailOpen:false,
        stop:disable,
        view:()=>s.p.groupsOn?s.p:{...s.p,groups:[]},
        events:()=>readLog(),
        async prepareReinstall(id) {
            if(life.closed||s.extensionAdmin.busy) return;
            s.page='工具';
            s.tool='extension-admin';
            s.adminAttempted=true;
            const task={id,loading:true};
            s.reinstallPlan=task;
            if(!s.isOpen) s.open();
            else s.draw(true);
            try {
                const plan=await s.extensionAdmin.prepare(id);
                if(!life.closed&&s.reinstallPlan===task) s.reinstallPlan=plan;
            } catch(error) {
                if(!life.closed&&s.reinstallPlan===task) {s.reinstallPlan=null;s.tell(error.message);}
            }
            if(!life.closed) s.adminRender?.();
        },
        reloadForExtensions() {
            if(!life.closed&&!s.extensionAdmin.busy&&s.extensionAdmin.pending) win.location.reload();
        },
        releaseBackupUrl(url) {
            backupUrls.set(url,win.setTimeout(()=>releaseBackupUrl(url),1000));
        },
        configContext() {
            const ids=host.extensionNames;
            const types=Object.keys(host.extensionTypes||{});
            return {
                ctx:win.SillyTavern?.getContext?.(),
                installed:ids?.length||types.length ? configSignals(win,host,new Set([...catalog(host).keys(),...(ids||[]),...types])) : null,
                removed:s.extensionAdmin?.removed||[],
            };
        },
        open() {
            if(life.closed||s.isOpen) return;
            s.isOpen=true;
            refresh();
            if(!hostEl.isConnected) document.body.append(hostEl);
            if(!escHandler) {
                escHandler=e=>{
                    if(e.key==='Escape') {e.preventDefault();s.close();}
                };
                win.addEventListener('keydown',escHandler,true);
            }
            s.draw();
            modalLife=lifetime();
            modalLife.add(()=>{for(const url of backupUrls.keys()) releaseBackupUrl(url);});
            bindModalViewport(modalLife,hostEl,win);
            modalLife.listen(hostEl.shadowRoot,'focusout',()=>{
                if(redrawPending) modalLife.frame(()=>{if(redrawPending) s.draw();});
            });
        },
        close() {
            s.isOpen=false;
            redrawPending=false;
            s.reinstallPlan=null;
            modalLife?.stop();
            modalLife=null;
            detachEsc();
            hostEl.remove();
        },
        draw(force=false) {
            if(life.closed) return;
            if(s.isOpen&&hostEl.isConnected) {
                const active=hostEl.shadowRoot?.activeElement;
                redrawPending=!force && !!active?.matches('input:not([type="checkbox"],[type="color"],[type="radio"]),textarea,select');
                if(!redrawPending) panel(hostEl,s,false);
                else s.tell(s.message);
            }
            for(const popup of popups) {
                if(!popup.isConnected) popups.delete(popup);
                else panel(popup,s,true);
            }
        },
        tell(message) {
            s.message=message;
            for(const el of [hostEl,...popups]) {
                if(!el.isConnected) continue;
                const output=el.shadowRoot?.querySelector('output');
                if(output) output.textContent=message||'运行中';
            }
        },
        scan() {
            refresh();
            s.stats=examine();
            s.draw();
        },
        async copy() {
            const report=formatReport({version:'0.1.0',environment:s.env,stats:s.stats,previous:s.crash,events:readLog()});
            try {
                await navigator.clipboard.writeText(report);
                s.tell('已复制脱敏诊断报告');
            } catch {
                if(!life.closed) win.prompt('请手动复制脱敏诊断报告',report);
            }
        },
        set(k,v,msg) {s.p[k]=v;s.save(msg);},
        save(msg='已应用') {
            s.p=clean(s.p);
            s.message=msg;
            db.write('prefs',s.p).then(ok=>{if(!ok) s.tell('无法写入存储，仅本次生效');});
            apply();
            s.draw();
        },
        release(id) {
            s.ledger.inbox=s.ledger.inbox.filter(e=>e.id!==id);
            s.ledger.seen=s.ledger.seen.filter(e=>e.id!==id);
            db.write('ledger',s.ledger);
            s.message=id+' 有可用更新，请在原生管理扩展面板核实。';
            s.draw();
        },
        cancel() { controller?.abort();s.busy=false;s.draw(); },
        async check(first) {
            if(s.busy) return;
            refresh();
            const ids=targets(s.list.keys(),s.view(),first);
            if(!ids.length) return s.tell('没有符合策略的扩展');
            const run=controller=new AbortController();
            s.busy=true;
            s.results.clear();
            s.draw();
            s.tell('正在检查 '+ids.length+' 项…');
            await checkVersions(ids,s.list,ctx,run.signal,(id,result)=>{
                s.results.set(id,result);
                s.tell(id+' · '+result+' （'+s.results.size+'/'+ids.length+'）');
            },(row,data)=>s.extensionAdmin.remember(row,data));
            if(!run.signal.aborted) {s.busy=false;s.draw();}
        },
    };
    s.extensionAdmin=createExtensionAdmin(life,{
        request:createExtensionRequest(life,headers,win.fetch.bind(win)),manifest,local,selfName,
        notify:()=>{
            if(!s.isOpen) return;
            s.adminRender?.();
            s.pendingExtensionRender?.();
        },
    });
    activeModal=s;

    const menuItem=createMenuItem(()=>{if(s.isOpen) s.close(); else s.open();});
    function mountMenu() {
        const menu=document.querySelector('#extensionsMenu');
        if(menu&&!menu.contains(menuItem)) menu.append(menuItem);
    }
    mountMenu();
    life.observe(document.body,()=>{mountMenu();},{childList:true,subtree:true});

    function refresh() {
        s.list=catalog(host);
        s.env=detect(win,[...s.list.keys()],ctx.extensionSettings?.disabledExtensions||[]);
    }
    function apply() {
        controls?.stop();
        controls=lifetime();
        const p=s.p;
        if(!p.checks) {controller?.abort();s.busy=false;s.results.clear();}
        if(p.box!==!!recorder||recorder&&recorder.spikes!==p.spikes) {
            recorder?.stop();
            events=readLog();
            recorder=null;
            if(p.box) {
                recorder=lifetime();
                recorder.spikes=p.spikes;
                readLog=track(recorder,db,events,p.spikes);
            }
        }
        controls.add(optimize(p,()=>{
            const live=win.SillyTavern?.getContext?.()||ctx;
            return live.characters?.[live.characterId];
        }));
        if(p.builtinStash) observeBuiltinDrawers(controls,p.builtinKeep,document);
        if(p.mobileEditor) installMobileEditor(controls,p,win);
        if(p.groupsOn||p.checks) {
            controls.add(()=>popups.clear());
            enhance(controls,el=>{
                refresh();
                popups.add(el);
                panel(el,s,true);
            });
        }
        if(p.repairPrompt) observeReinstallPrompt(controls,()=>{
            if(s.extensionAdmin.loaded) return s.extensionAdmin.rows;
            const rows=[...catalog(host)].map(([id,row])=>({name:id,type:row.type}));
            return actionableExtensions(rows,manifest,selfName);
        },s.prepareReinstall,document);
        if(p.notices) guard(controls,[...s.list.keys(),SCRIPT_NOTICE_ID],p.rules,s.ledger,()=>{
            db.write('ledger',s.ledger);
            if(s.page==='工具'&&s.tool==='notice') s.draw();
        });
    }
    life.add(()=>{
        controller?.abort();
        controls?.stop();
        recorder?.stop();
        s.close();
        menuItem.remove();
    });
    refresh();
    apply();
}
if(typeof window!=='undefined') {
    window.TauriTavernGuard={enable,disable,open,close};
    enable(window,false).catch(()=>{disable();console.warn('轻舟启动失败，已关闭');});
}
