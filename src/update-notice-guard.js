import {watchAdded} from './lifetime.js';
import {label} from './settings.js';

// Accept complete, inert version announcements only. Unknown copy fails open.
export function identify(message,names) {
    if(typeof message!=='string'||message.length>200||
        /授权|许可|删除|移除|权限|失败|错误|保存|安全|密钥|信任|确认安装|delete|remove|grant|permission|authoriz|security|save|error|fail|trust|access/i.test(message)) return;
    const match=message.trim().match(/^(?:插件\s*|扩展\s*|Extension\s+)?(.{1,100}?)\s*(?:有可用更新|有新版本|发现新版本|可更新|更新可用|update available|has an update)(?:\s*[:：]?\s*v?\d+(?:\.\d+){1,3})?[！!。.]?$/iu);
    return names.find(name=>name&&name===match?.[1].trim());
}
export function sanitizeLedger(data) {
    const rows=k=>(Array.isArray(data?.[k])?data[k]:[]).slice(-128)
        .filter(r=>label(r?.id)&&Number.isSafeInteger(r.at)&&r.at>=0)
        .map(({id,at})=>({id,at}));
    return {seen:rows('seen'),inbox:rows('inbox').slice(-30)};
}
export function decide(id,rules,ledger,now=Date.now()) {
    if(!id) return 'show';
    const mode=rules.find(r=>id.toLowerCase().includes(r.keyword.toLowerCase()))?.policy;
    if(!mode||mode==='normal') return 'show';
    if(mode==='mute') return 'mute';
    const last=ledger.seen.find(r=>r.id===id)?.at;
    if(mode!=='inbox'&&(!last||now-last>=Number(mode)*86400000)) {
        ledger.seen=ledger.seen.filter(r=>r.id!==id).slice(-127).concat({id,at:now});
        return 'show';
    }
    ledger.inbox=ledger.inbox.filter(r=>r.id!==id).slice(-29).concat({id,at:now});
    return 'inbox';
}
export function guard(scope,names,rules,ledger,save) {
    const selector='#toast-container .toast-info,#toast-container .toast-success,dialog[data-extension-update]';
    const processed=new WeakSet();
    watchAdded(scope,selector,el=>{
        if(processed.has(el)||el.closest('#chat')||
            el.matches('.toast-error,.toast-warning,[role="alertdialog"]')||
            el.querySelector('input,textarea,select,a,form,[contenteditable]')) return;
        const dialog=el.tagName==='DIALOG';
        if(dialog&&(!el.open||!el.querySelector('[data-update-cancel]'))) return;
        if(!dialog&&el.querySelector('button:not(.toast-close-button)')) return;
        const body=dialog?el.querySelector('[data-update-message]'):el.querySelector('.toast-message')||el;
        const id=identify(body?.textContent,names);
        if(!id||dialog&&el.dataset.extensionUpdate!==id) return;
        const extra=el.cloneNode(true);
        extra.querySelectorAll('.toast-close-button,.toast-message,[data-update-message]').forEach(n=>n.remove());
        if(body!==el&&!/^(?:更新|取消|稍后|update|cancel|later|\s)*$/i.test(extra.textContent)) return;
        processed.add(el);
        const action=decide(id,rules,ledger);
        if(action!=='show') {
            if(dialog) el.close('cancel');
            else el.remove();
        }
        save();
    });
}
