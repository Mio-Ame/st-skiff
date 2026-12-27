import { lifetime } from './lifetime.js';
import { centerCaret } from './editor-caret.js';
import { openFocusEditor } from './focus-editor.js';

const popupSelector = '#completion_prompt_manager_popup,#character_popup,dialog,[role="dialog"],.popup';
const editorArea = popupSelector+',#WorldInfo,#world_popup,#right-nav-panel,.world_entry_edit';
const presetField = '#completion_prompt_manager_popup_entry_form_prompt';
const excluded = '#send_textarea,#chat,#send_form,.CodeMirror,.cm-editor,[data-skiff-editor-ignore],.skiff-editor-proxy';
const actions = 'button,a,[role="button"],[role="toolbar"],.menu_button,.popup-controls,' +
    '[data-result],[id*="save" i],[id*="close" i],#character_cross';
const metadataInputs = 'select,input:not([type="hidden"],[type="button"],[type="submit"])';

function closest(field, selector) {
    try { return selector ? field.closest(selector) : null; }
    catch { return null; }
}

function eligible(field, prefs) {
    if (!field?.matches('textarea') || field.disabled || field.readOnly || field.closest(excluded)) return false;
    if (closest(field,prefs.editorDeny)) return false;
    if (prefs.editorAllow) return !!closest(field,prefs.editorAllow);
    return field.matches(presetField) || !!field.closest(editorArea) || field.rows>=3 || field.clientHeight>=64;
}

function mark(scope, node, key, value='') {
    const old = node.getAttribute(key);
    node.setAttribute(key,value);
    scope.add(()=>{
        if (old === null) node.removeAttribute(key);
        else node.setAttribute(key,old);
    });
}

function variable(scope, node, key) {
    const previous = node.style.getPropertyValue(key);
    const priority = node.style.getPropertyPriority(key);
    const hadStyle = node.hasAttribute('style');
    scope.add(()=>{
        if (previous) node.style.setProperty(key,previous,priority);
        else node.style.removeProperty(key);
        if (!hadStyle && !node.style.length) node.removeAttribute('style');
    });
    return value=>{
        const pixels=value+'px';
        if(node.style.getPropertyValue(key)!==pixels) node.style.setProperty(key,pixels);
    };
}

function preserveStyle(scope,node) {
    const raw=node.getAttribute('style');
    const normalized=node.style.cssText;
    scope.add(()=>{
        // Restore original serialization only if the host did not change its inline declarations.
        if (node.style.cssText!==normalized) return;
        if (raw===null) node.removeAttribute('style');
        else if (node.getAttribute('style')!==raw) node.setAttribute('style',raw);
    });
}

function visible(node,win) {
    const dialog=node.closest('dialog');
    if(!node.isConnected || (dialog&&!dialog.open) ||
        node.closest('[aria-hidden="true"],[hidden],.displayNone,.hidden') ||
        !node.getClientRects().length || win.getComputedStyle(node).visibility!=='visible') return false;
    // A host's inline close operation wins even while a flex layout is applied to its popup.
    for(let el=node;el;el=el.parentElement) if(el.style.display==='none') return false;
    return true;
}

function pathTo(field, boundary) {
    const path = [];
    for (let node=field; node && node!==boundary && node.parentElement!==node.ownerDocument.body; node=node.parentElement) {
        path.push(node);
    }
    return path;
}

function metadata(path,win) {
    const result = [];
    for (const node of path) {
        for (let prev=node.previousElementSibling; prev; prev=prev.previousElementSibling) {
            if (!visible(prev,win) || prev.matches(actions) || prev.querySelector(actions+',textarea,[contenteditable]')) continue;
            if (prev.matches(metadataInputs) || prev.querySelector(metadataInputs)) result.push(prev);
        }
    }
    return result;
}

const selection = field=>[field.selectionStart,field.selectionEnd,field.selectionDirection];
const restore = (field,[start,end,direction])=>field.setSelectionRange(start,end,direction);

function emit(field) {
    const Evt = field.ownerDocument.defaultView.Event;
    field.dispatchEvent(new Evt('input',{bubbles:true}));
    field.dispatchEvent(new Evt('change',{bubbles:true}));
}

function fallbackCopy(doc, bar, source, range, text) {
    const active=doc.activeElement;
    const saved=selection(source);
    let scratch;
    let supplied=false;
    function copy(event) {
        if (!event.clipboardData) return;
        event.clipboardData.setData('text/plain',text);
        event.preventDefault();
        supplied=true;
    }
    doc.addEventListener('copy',copy,true);
    try {
        if (active===source) restore(source,range);
        else {
            scratch=doc.createElement('textarea');
            scratch.className='skiff-editor-copy-buffer';
            scratch.readOnly=true;
            scratch.tabIndex=-1;
            scratch.value=text;
            bar.append(scratch);
            scratch.focus({preventScroll:true});
            scratch.select();
        }
        return !!doc.execCommand?.('copy') || supplied;
    } finally {
        doc.removeEventListener('copy',copy,true);
        scratch?.remove();
        restore(source,saved);
        if (active && doc.activeElement!==active && active!==doc.body) active.focus({preventScroll:true});
    }
}

function toolbarButton(scope, bar, name, action) {
    const button = bar.ownerDocument.createElement('button');
    button.className = 'skiff-editor-button';
    button.type = 'button';
    button.textContent = name;
    bar.append(button);
    let touch, touchTime=-Infinity;
    scope.listen(button,'pointerdown',event=>event.preventDefault());
    // Preventing touchstart suppresses click synthesis on WebKit. Run the tap on touchend.
    scope.listen(button,'touchstart',event=>{
        event.preventDefault();
        touch=event.touches.length===1 ? event.touches[0] : null;
    },{passive:false});
    scope.listen(button,'touchend',event=>{
        const end = Array.from(event.changedTouches).find(point=>point.identifier===touch?.identifier);
        if (!end || !touch) return;
        event.preventDefault();
        touchTime=Date.now();
        if (Math.hypot(end.clientX-touch.clientX,end.clientY-touch.clientY)<12) action();
        touch=null;
    },{passive:false});
    scope.listen(button,'touchcancel',()=>{touch=null;});
    scope.listen(button,'click',event=>{
        event.preventDefault();
        if (Date.now()-touchTime>500) action();
    });
    return button;
}

export function installMobileEditor(scope,prefs,win=window) {
    const doc=win.document;
    const mobile=win.matchMedia('(pointer: coarse), (max-width: 768px)');
    const ios=/iPad|iPhone|iPod/.test(win.navigator.userAgent) ||
        (win.navigator.platform==='MacIntel' && win.navigator.maxTouchPoints>1);
    let enabled,current,touchActive=false;
    const mounted=new Map();
    const candidates=new Set();
    function finish(restoreShortcut=true) {
        const old=current;
        current=null;
        old?.stop();
        if(restoreShortcut&&old&&enabled&&!enabled.closed) syncShortcut(old.original);
    }

    function activate(field) {
        if(!eligible(field,prefs)||!visible(field,win)) return null;
        if(current?.original===field) return current;
        finish();
        mounted.get(field)?.remove();
        mounted.delete(field);
        const next=editSession(field,prefs,win,baseline,()=>touchActive,()=>{
            if(current===next) finish();
        });
        current=next;
        return next;
    }

    function syncShortcut(field) {
        const shortcut=mounted.get(field);
        if(!field.isConnected) candidates.delete(field);
        if(current?.original===field || !visible(field,win) || !eligible(field,prefs)) {
            shortcut?.remove();
            mounted.delete(field);
            return;
        }
        if(shortcut?.isConnected) return;
        const button=doc.createElement('button');
        button.type='button';
        button.className='skiff-editor-button skiff-editor-shortcut';
        button.textContent='全屏编辑';
        button.onclick=()=>activate(field)?.openFocus();
        field.before(button);
        mounted.set(field,button);
    }

    let baseline;
    function toggle() {
        if(!mobile.matches&&!ios) {
            finish(false);
            enabled?.stop();
            enabled=null;
            return;
        }
        if(enabled) return;
        enabled=lifetime();
        const link=doc.createElement('link');
        link.rel='stylesheet';
        link.href=new URL('../style.css',import.meta.url).href;
        link.dataset.skiffEditorSheet='';
        doc.head.append(link);
        enabled.add(()=>link.remove());
        let restingHeight=Math.max(win.innerHeight,doc.documentElement.clientHeight);
        let width=win.innerWidth;
        baseline=()=>{
            if(width!==win.innerWidth) {
                width=win.innerWidth;
                restingHeight=win.innerHeight;
            }
            if(!doc.activeElement?.matches('textarea,input,select,[contenteditable]')) {
                restingHeight=win.innerHeight;
            }
            return restingHeight;
        };
        enabled.listen(win,'resize',baseline);
        const passiveCapture={passive:true,capture:true};
        const touchState=event=>{touchActive=event.touches.length>0;};
        enabled.listen(doc,'touchstart',touchState,passiveCapture);
        enabled.listen(doc,'touchend',touchState,passiveCapture);
        enabled.listen(doc,'touchcancel',touchState,passiveCapture);
        enabled.add(()=>{touchActive=false;});

        function discover(node) {
            if(node.nodeType!==1||node.closest(excluded)) return;
            const visit=field=>{
                if(!field.closest(editorArea)&&!field.matches(presetField)) return;
                if(field.closest(excluded)) return;
                candidates.add(field);
                if(doc.activeElement===field) activate(field)?.focusInline();
                else syncShortcut(field);
            };
            if(node.matches('textarea')) visit(node);
            else node.querySelectorAll('textarea').forEach(visit);
        }

        discover(doc.body);
        enabled.observe(doc.body,records=>{
            const changed=new Set();
            let removed=false;
            for(const r of records) {
                if(r.type==='childList') {
                    for(const node of r.addedNodes) discover(node);
                    removed ||= r.removedNodes.length>0;
                } else {
                    if(r.target.matches('textarea,'+editorArea)) changed.add(r.target);
                    else if(candidates.size && !r.target.closest(excluded)) {
                        for(const field of candidates) {
                            if(r.target.contains(field)) {changed.add(r.target);break;}
                        }
                    }
                }
            }
            if(changed.size||removed) for(const field of candidates) {
                if(!field.isConnected || [...changed].some(node=>node.contains(field))) syncShortcut(field);
            }
        },{subtree:true,childList:true,attributes:true,
            attributeFilter:['class','style','hidden','open','aria-hidden','disabled','readonly']});
        enabled.listen(doc,'focusin',event=>{
            if(current?.owns(event)) {
                if(event.target===current.original) current.focusInline();
                return;
            }
            const field=event.target;
            if(eligible(field,prefs)) activate(field)?.focusInline();
            else finish();
        },true);
        enabled.listen(doc,'click',event=>{
            if(event.target===doc.activeElement && eligible(event.target,prefs)) activate(event.target)?.focusInline();
        },true);
        enabled.listen(win,'pagehide',()=>finish());
        enabled.add(()=>{
            for(const node of mounted.values()) node.remove();
            mounted.clear();
            candidates.clear();
        });
    }
    scope.listen(mobile,'change',toggle);
    scope.add(()=>{finish(false);enabled?.stop();});
    toggle();
}

function editSession(original,prefs,win,baseline,touchActive,finish) {
    const doc=original.ownerDocument;
    const scope=lifetime();
    const viewport=win.visualViewport;
    const popup=original.closest(popupSelector) || original.closest('.world_entry_edit') || original.closest(editorArea);
    const path=pathTo(original,popup||original.parentElement);
    const bar=doc.createElement('div');
    bar.className='skiff-editor-bar';
    bar.setAttribute('role','toolbar');
    bar.setAttribute('aria-label','长文本编辑');
    const status=doc.createElement('span');
    status.className='skiff-editor-status';
    status.setAttribute('role','status');

    let saved=selection(original),layout,fold,focus,trim,confirmFocus=false;
    let fitTop,fitHeight,fitLeft,fitWidth,popupBox,layoutFrame=false;
    let centerTimer,centerPending=false,composing=false,inlineFocused=false;
    let foldOverride;
    const foldButton=toolbarButton(scope,bar,'折叠表单',()=>{
        foldOverride=!fold;
        applyFold();
    });
    foldButton.hidden=true;
    toolbarButton(scope,bar,'全屏编辑',enterFocus);
    toolbarButton(scope,bar,'全选',()=>{original.select();saved=selection(original);cancelCenter();});
    toolbarButton(scope,bar,'复制',()=>clipboard('copy'));
    toolbarButton(scope,bar,'剪切',()=>clipboard('cut'));
    toolbarButton(scope,bar,'粘贴',()=>clipboard('paste'));
    toolbarButton(scope,bar,'删除选中',()=>{
        if(saved[0]!==saved[1]) replace('',saved);
        else status.textContent='请先选中文本';
    });
    toolbarButton(scope,bar,'跳顶',()=>jump(false));
    toolbarButton(scope,bar,'跳底',()=>jump(true));
    toolbarButton(scope,bar,'收起键盘',()=>{
        remember();
        original.blur();
        status.textContent='';
    });
    bar.append(status);
    original.before(bar);

    function remember() {
        if(doc.activeElement!==original) return;
        saved=selection(original);
        if(saved[0]!==saved[1]) cancelCenter();
    }

    function replace(text,range) {
        cancelCenter();
        original.setRangeText(text,range[0],range[1],'end');
        saved=selection(original);
        emit(original);
    }

    async function clipboard(action) {
        const value=original.value,range=[...saved];
        const stillValid=()=>!scope.closed&&!focus&&original.value===value &&
            saved[0]===range[0]&&saved[1]===range[1];
        if(action==='paste') {
            try {
                const text=await win.navigator.clipboard.readText();
                if(stillValid()&&text) replace(text,range);
            } catch {
                if(!scope.closed) status.textContent='无法读取剪贴板，请使用系统粘贴或检查浏览器权限。';
            }
            return;
        }
        if(range[0]===range[1]) {status.textContent='请先选中文本';return;}
        const text=value.slice(range[0],range[1]);
        try {
            try {await win.navigator.clipboard.writeText(text);}
            catch {
                if(!stillValid()) return;
                if(!fallbackCopy(doc,bar,original,range,text)) throw Error('copy denied');
            }
            const cut=action==='cut'&&stillValid();
            if(cut) replace('',range);
            if(!scope.closed) status.textContent=cut?'已剪切':'已复制';
        } catch {
            if(!scope.closed) status.textContent='无法写入剪贴板，请使用系统拷贝。';
        }
    }

    function jump(end) {
        cancelCenter();
        const pos=end?original.textLength:0;
        restore(original,[pos,pos,'none']);
        saved=selection(original);
        original.scrollTop=end?original.scrollHeight:0;
    }

    function applyFold() {
        if(!layout) return;
        const collapsed=foldOverride??prefs.editorMode==='fold';
        if(collapsed&&!fold) {
            const nodes=metadata(path,win);
            if(nodes.length) {
                fold=lifetime();
                for(const node of nodes) mark(fold,node,'data-skiff-editor-meta');
            }
        }
        if(!collapsed) {fold?.stop();fold=null;}
        foldButton.textContent=fold?'展开表单':'折叠表单';
        foldButton.setAttribute('aria-expanded',String(!fold));
    }

    function prepareLayout() {
        layout=lifetime();
        preserveStyle(layout,original);
        const fontSize=parseFloat(win.getComputedStyle(original).fontSize);
        variable(layout,original,'--skiff-editor-font-size')(Math.max(16,fontSize||16));
        mark(layout,original,'data-skiff-editor-field',popup?'fit':'');
        if(!popup) return;
        const meta=metadata(path,win);
        foldButton.hidden=!meta.length;
        popupBox=popup.getBoundingClientRect();
        preserveStyle(layout,popup);
        mark(layout,popup,'data-skiff-editor-fit');
        for(const node of path.slice(1)) mark(layout,node,'data-skiff-editor-branch');
        fitLeft=variable(layout,popup,'--skiff-editor-left');
        fitWidth=variable(layout,popup,'--skiff-editor-width');
        fitTop=variable(layout,popup,'--skiff-editor-top');
        fitHeight=variable(layout,popup,'--skiff-editor-height');
        applyFold();
    }

    function releaseLayout() {
        trim?.stop();
        trim=null;
        fold?.stop();
        fold=null;
        layout?.stop();
        layout=null;
        foldButton.hidden=true;
        foldOverride=undefined;
        cancelCenter();
    }

    function cancelCenter() {
        centerPending=false;
        win.clearTimeout(centerTimer);
    }

    function viewportBox() {
        return {top:viewport?.offsetTop??0,left:viewport?.offsetLeft??0,
            width:viewport?.width||win.innerWidth,height:viewport?.height||win.innerHeight};
    }

    function fit() {
        layoutFrame=false;
        const {top,left,width,height}=viewportBox();
        if(focus) {focus.fit({top,left,width,height});return;}
        const keyboard=height<Math.max(win.innerHeight,baseline())-100;
        if(doc.activeElement!==original||!keyboard) {
            if(layout) releaseLayout();
            return;
        }
        const opening=!layout;
        if(opening) prepareLayout();
        if(popup) {
            const fittedWidth=Math.min(width,popupBox.width);
            const fittedLeft=Math.max(left,Math.min(popupBox.left,left+width-fittedWidth));
            fitLeft(fittedLeft);
            fitWidth(fittedWidth);
            fitTop(top);
            fitHeight(height);
            // Allow blank and decorative siblings to collapse in exceptionally short viewports.
            if(!trim&&original.clientHeight<40) {
                trim=lifetime();
                for(const node of path.slice(1)) mark(trim,node,'data-skiff-editor-tight');
                mark(trim,popup,'data-skiff-editor-tight');
            }
        }
        if(opening&&centerPending) centerTimer=win.setTimeout(()=>{
            if(centerPending&&layout&&!touchActive()&&!composing&&doc.activeElement===original
                &&original.selectionStart===original.selectionEnd) centerCaret(original);
            cancelCenter();
        },110);
    }

    function viewportChanged() {
        if(layoutFrame) return;
        layoutFrame=true;
        scope.frame(fit);
    }

    function focusInline() {
        if(focus||confirmFocus) return;
        if(!inlineFocused) {
            inlineFocused=true;
            saved=selection(original);
            centerPending=saved[0]===saved[1];
            baseline();
        }
        fit();
    }

    function enterFocus() {
        if(scope.closed||focus||composing||!visible(original,win)) return;
        remember();
        cancelCenter();
        releaseLayout();
        confirmFocus=true;
        focus=openFocusEditor(original,viewportBox(),saved,({value,range,scrollTop}={})=>{
            focus=null;
            if(value===undefined) return;
            const changed=original.value!==value;
            original.value=value;
            restore(original,range);
            saved=selection(original);
            original.scrollTop=scrollTop;
            if(changed) emit(original);
        });
        confirmFocus=false;
    }

    if(viewport) {
        scope.listen(viewport,'resize',viewportChanged);
        scope.listen(viewport,'scroll',viewportChanged);
    }
    scope.listen(win,'resize',viewportChanged);
    scope.listen(doc,'selectionchange',remember);
    scope.listen(original,'select',remember);
    scope.listen(original,'pointerdown',cancelCenter);
    scope.listen(original,'touchstart',cancelCenter,{passive:true});
    scope.listen(original,'contextmenu',cancelCenter);
    scope.listen(original,'input',()=>{cancelCenter();remember();});
    scope.listen(original,'blur',()=>{
        inlineFocused=false;
        composing=false;
        releaseLayout();
    });
    scope.listen(original,'compositionstart',()=>{composing=true;cancelCenter();});
    scope.listen(original,'compositionend',()=>{composing=false;remember();});
    scope.listen(doc,'pointerdown',event=>{
        if(focus||event.target===original||bar.contains(event.target)) return;
        if(!popup?.contains(event.target)) finish();
    },true);
    const living=()=>{
        if(!visible(original,win)||original.disabled||original.readOnly) finish();
    };
    const observer=new win.MutationObserver(living);
    scope.add(()=>observer.disconnect());
    const attributeFilter=['open','hidden','style','class','aria-hidden','disabled','readonly'];
    for(let node=original;node;node=node.parentElement) {
        observer.observe(node,{attributes:true,attributeFilter,childList:true});
        if(node===doc.body) break;
    }
    scope.add(()=>{
        focus?.stop();
        releaseLayout();
        bar.remove();
    });
    return {original,owns:event=>event.target===original||bar.contains(event.target)||
        confirmFocus||focus?.owns(event),focusInline,openFocus:enterFocus,stop:scope.stop};
}
