import { lifetime } from './lifetime.js';

const style=`
.skiff-focus-dialog {
    position: fixed;
    inset: auto;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    box-sizing: border-box;
    overflow: visible;
    overflow: clip;
    background: Canvas;
    color: CanvasText;
    box-shadow: inset 0 1px 0 color-mix(in srgb, CanvasText 14%, transparent);
    z-index: 2147483000;
    font: 14px/1.4 system-ui, sans-serif;
}
.skiff-focus-dialog[open] {display:flex;flex-direction:column}
.skiff-focus-dialog::backdrop {background:transparent}
.skiff-focus-tools {
    flex: 0 0 40px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    padding-inline: max(8px,env(safe-area-inset-left)) max(8px,env(safe-area-inset-right));
    border-bottom: 1px solid color-mix(in srgb, CanvasText 16%, transparent);
}
.skiff-focus-count {flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.skiff-focus-button {
    appearance: none;
    font: inherit;
    color: inherit;
    padding: 3px 10px;
    min-height: 36px;
    border: 1px solid color-mix(in srgb, CanvasText 20%, transparent);
    border-radius: 999px;
    background: transparent;
}
.skiff-editor-proxy {
    display: block;
    flex: 1 1 auto;
    min-height: 0;
    box-sizing: border-box;
    width: 100%;
    margin: 0;
    padding: 10px max(12px,env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));
    border: 0;
    outline: 0;
    border-radius: 0;
    resize: none;
    overflow: auto;
    overscroll-behavior: contain;
    overflow-anchor: none;
    color: inherit;
    background: inherit;
    font: 16px/1.5 system-ui, sans-serif;
}
`;

function append(parent,tag,className,text='') {
    const child=parent.ownerDocument.createElement(tag);
    child.className=className;
    child.textContent=text;
    parent.append(child);
    return child;
}

export function openFocusEditor(source,rect,range,onExit) {
    const doc=source.ownerDocument;
    const scope=lifetime();
    const start=source.value;
    const startScroll=source.scrollTop;
    const host=doc.createElement('div');
    host.dataset.skiffFocusEditor='';
    host.dataset.skiffEditorIgnore='';
    const shadow=host.attachShadow({mode:'open'});
    append(shadow,'style','',style);
    const dialog=append(shadow,'dialog','skiff-focus-dialog');
    dialog.setAttribute('aria-label','全屏编辑');
    const tools=append(dialog,'div','skiff-focus-tools');
    const count=append(tools,'span','skiff-focus-count');
    count.setAttribute('aria-live','off');
    const cancel=append(tools,'button','skiff-focus-button','撤回');
    const done=append(tools,'button','skiff-focus-button','完成');
    cancel.type=done.type='button';
    const field=append(dialog,'textarea','skiff-editor-proxy');
    field.setAttribute('aria-label','专注编辑正文');
    field.autofocus=true;
    field.value=start;
    for(const attr of ['wrap','dir','lang','maxlength','inputmode','spellcheck','autocapitalize','autocorrect']) {
        if(source.hasAttribute(attr)) field.setAttribute(attr,source.getAttribute(attr));
    }
    field.setSelectionRange(...range);

    function fit({top,left,width,height}) {
        for(const [key,value] of Object.entries({top,left,width,height})) {
            const pixels=value+'px';
            if(dialog.style[key]!==pixels) dialog.style[key]=pixels;
        }
    }

    function updateCount() {
        count.textContent=field.textLength+' 字';
        count.removeAttribute('title');
    }

    function exit(apply) {
        if(scope.closed) return;
        if(apply && source.value!==start && source.value!==field.value && field.value!==start) {
            count.textContent='原文已变化，请先复制草稿';
            count.title=count.textContent;
            return;
        }
        const result=apply && field.value!==start && source.isConnected ? {
            value:field.value,range:[field.selectionStart,field.selectionEnd,field.selectionDirection],scrollTop:field.scrollTop,
        } : undefined;
        scope.stop();
        onExit(result);
    }

    scope.add(()=>{
        if(dialog.open && typeof dialog.close==='function') dialog.close();
        host.remove();
    });
    scope.listen(cancel,'click',()=>exit(false));
    scope.listen(done,'click',()=>exit(true));
    scope.listen(dialog,'cancel',event=>{event.preventDefault();exit(false);});
    scope.listen(dialog,'close',()=>exit(false));
    scope.listen(field,'input',updateCount);
    fit(rect);
    updateCount();
    source.blur();
    doc.body.append(host);
    try {
        dialog.showModal();
    } catch {
        // Keep a fallback inside a native modal so existing top-layer inertness does not block it.
        const parent=source.closest('dialog[open]');
        if(parent) parent.append(host);
        dialog.open=true;
    }
    field.focus({preventScroll:true});
    field.scrollTop=startScroll;
    return {fit,owns:event=>event.composedPath().includes(host),stop:scope.stop};
}
