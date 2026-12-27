const popupSelector='dialog.popup,.popup,[role="alertdialog"],#dialogue_popup';
const failure=/更新失败|无法更新|failed to update extension|extension update failed|shallow file could not be locked/i;
const remedy=/删掉|删除|卸载|重装|重新安装|重新装|shallow file could not be locked|failed to update extension|extension update failed|本地文件.{0,25}(?:对不上|不一致)/i;
const ack=/^(?:知道了|好的|OK|Got it|Close|关闭)[.!。！]?$/i;

export function matchUpdateFailure(title,body,rows) {
    if(!failure.test(body)||!remedy.test(body)) return null;
    const name=title.trim().replace(/^third-party\//i,'').toLowerCase();
    const possible=[...rows.values()].filter(row=>(row.name.toLowerCase()===name||row.label?.trim().toLowerCase()===name));
    return possible.length===1?possible[0]:null;
}

export function observeReinstallPrompt(scope,inventory,open,doc=document) {
    const buttons=new Map();
    let queued=false;
    const candidates=new Set();
    function refresh() {
        queued=false;
        for(const [popup,button] of buttons) if(!popup.isConnected||
            !popup.getClientRects().length||popup.matches('dialog:not([open])')||!button.isConnected) {
            button.onclick=null;button.remove();buttons.delete(popup);
        }
        for(const popup of candidates) {
            if(buttons.has(popup)||!popup.isConnected||popup.closest('#chat,template')||
                popup.matches('dialog:not([open]),[hidden]')||!popup.getClientRects().length) continue;
            const content=popup.querySelector('.popup-content,#dialogue_popup_text')||popup;
            const title=content.querySelector('.popup-header,h3,h2')?.textContent||'';
            const ok=popup.querySelector('.popup-button-ok,#dialogue_popup_ok');
            const cancel=popup.querySelector('.popup-button-cancel,#dialogue_popup_cancel');
            if(!ok||!ack.test(ok.textContent.trim())||!ok.getClientRects().length||
                (cancel?.getClientRects().length&&doc.defaultView.getComputedStyle(cancel).visibility!=='hidden')) continue;
            const row=matchUpdateFailure(title,content.textContent,inventory());
            if(!row) continue;
            const button=doc.createElement('button');
            button.type='button';
            button.className='menu_button';
            button.dataset.skiffReinstall='';
            button.textContent='一键卸载并重装';
            button.onclick=event=>{
                event.stopPropagation();
                ok.click();
                scope.frame(()=>open(row.id));
            };
            ok.after(button);
            buttons.set(popup,button);
        }
        candidates.clear();
    }
    function add(node) {
        if(node.nodeType!==1&&node.nodeType!==3) return;
        const el=node.nodeType===1?node:node.parentElement;
        const popup=el?.closest(popupSelector);
        if(popup) candidates.add(popup);
        el?.querySelectorAll(popupSelector).forEach(item=>candidates.add(item));
    }
    function schedule() {
        if(queued) return;
        queued=true;
        scope.frame(refresh);
    }
    add(doc.body);
    schedule();
    scope.observe(doc.body,records=>{
        for(const r of records) {
            const el=r.target.nodeType===1?r.target:r.target.parentElement;
            const popup=el?.closest(popupSelector);
            if(popup) candidates.add(popup);
            for(const node of r.addedNodes) add(node);
        }
        if(candidates.size||buttons.size) schedule();
    },{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['open','hidden','style','class']});
    scope.add(()=>{for(const button of buttons.values()) {button.onclick=null;button.remove();}buttons.clear();candidates.clear();});
}
