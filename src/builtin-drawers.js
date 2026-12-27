export const builtinDrawers={
    vectors:['向量存储','vectors_container','vectors_settings'],
    sd:['图像生成','sd_container','sd_settings'],
    summarize:['摘要','summarize_container','summarize_settings','memory_settings'],
    tts:['TTS','tts_container','tts_settings'],
    translate:['翻译','translation_container','translation_settings','translate_settings'],
    expressions:['表情','expressions_container','expressions_settings'],
    objective:['客观性','objective_container','objective_settings'],
    dice:['骰子','dice_container','dice_settings'],
    websearch:['网页搜索','websearch_container','websearch_settings'],
    attachments:['附件','attachments_container','attachments_settings'],
    regex:['正则','regex_container','regex_settings'],
    quickReply:['快速回复','qr_container','qr--settings'],
    caption:['图片描述','caption_container','caption_settings'],
    chromadb:['ChromaDB','chromadb_container','chromadb_settings'],
    speech:['语音识别','stt_container','stt_settings'],
};
const byId=new Map(Object.entries(builtinDrawers).flatMap(([kind,[, ...ids]])=>ids.map(id=>[id,kind])));

export function builtinDrawerKind(el,owner) {
    if(el.parentElement!==owner || owner.id!=='extensions_settings' ||
        el.matches('[data-extension-type="global"],[data-extension-type="local"],[data-extension-path^="third-party/"]') ||
        el.querySelector('#extensions_settings2,[data-extension-path^="third-party/"]')) return '';
    return byId.get(el.id)||'';
}

export function stashBuiltinDrawers(root,excluded=[]) {
    const doc=root.ownerDocument;
    const group=doc.createElement('details');
    group.dataset.skiffBuiltinDrawers='';
    const summary=doc.createElement('summary');
    summary.className='inline-drawer-header';
    group.append(summary);
    const slots=new Map();
    function refresh() {
        for(const [node,anchor] of slots) if(node.parentElement!==group||anchor.parentNode!==root) {
            anchor.remove();
            slots.delete(node);
        }
        for(const node of [...root.children]) {
            const kind=builtinDrawerKind(node,root);
            if(!kind||excluded.includes(kind)||!node.firstElementChild) continue;
            const anchor=doc.createComment('skiff built-in drawer position');
            node.before(anchor);
            if(group.parentElement!==root) anchor.before(group);
            group.append(node);
            slots.set(node,anchor);
        }
        const label=`内置扩展 (${slots.size})`;
        if(summary.textContent!==label) summary.textContent=label;
        if(!slots.size) group.remove();
    }
    refresh();
    return {refresh,stop(){
        for(const [node,anchor] of slots) {
            if(node.parentElement===group&&anchor.parentNode===root) anchor.replaceWith(node);
            else anchor.remove();
        }
        slots.clear();
        group.remove();
    }};
}

export function observeBuiltinDrawers(scope,excluded,doc=document) {
    let root,current;
    const observer=new doc.defaultView.MutationObserver(()=>current?.refresh());
    function sync() {
        const next=doc.getElementById('extensions_settings');
        if(next===root) return;
        observer.disconnect();
        current?.stop();
        root=next;
        current=root?stashBuiltinDrawers(root,excluded):null;
        if(root) observer.observe(root,{childList:true,subtree:true});
    }
    scope.observe(doc.body,records=>{
        if(!root?.isConnected||records.some(r=>Array.from(r.addedNodes).some(n=>
            n.nodeType===1&&(n.id==='extensions_settings'||n.querySelector('#extensions_settings'))))) sync();
    });
    scope.add(()=>{observer.disconnect();current?.stop();});
    sync();
}
