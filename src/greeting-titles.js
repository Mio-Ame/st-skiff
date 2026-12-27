import { watchAdded, mountStyle } from './lifetime.js';

const textLimit=120000;

function plain(raw) {
    return raw.replace(/<[^>]*>/g,' ').replace(/&(nbsp|amp|lt|gt|quot|#39);/gi,(_,name)=>
        ({nbsp:' ',amp:'&',lt:'<',gt:'>',quot:'"','#39':"'"})[name.toLowerCase()])
        .replace(/\s+/g,' ').trim();
}

function shortTitle(raw) {
    const title=plain(raw).replace(/^[\s#·:：–—-]+/,'').trim();
    return title.length<=36 && /[\p{L}\p{N}]/u.test(title) &&
        !/[{};<>]|https?:\/\/|^\d+$|^\s*(?:跳转|切换|switch|goto)\s*[#\d]/i.test(title) ? title : '';
}

export function greetingLineTitle(value) {
    const html=String(value??'').slice(0,textLimit)
        .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
        .replace(/<!--[^]*?-->/g,'');
    const summary=html.match(/<summary\b[^>]*>([^]*?)<\/summary>/i);
    if(summary) {
        const title=shortTitle(summary[1]);
        if(title) return title;
    }
    const first=html.replace(/<br\s*\/?\s*>|<\/(?:div|p|h[1-6]|li)>/gi,'\n').split(/\r?\n/).find(line=>plain(line));
    if(!first) return '';
    const line=plain(first);
    const marked=line.match(/^#{1,6}\s+(.+)$|^[【「]([^】」]+)[】」]/u);
    if(marked) return shortTitle(marked[1]||marked[2]);
    return /[。！？!?，,；;]$|^[<>{}\[\]]|^\//.test(line) ? '' : shortTitle(line);
}

function scalarJSON(raw) {
    try { return JSON.parse(raw); } catch { return undefined; }
}

export function greetingTitleMap(firstMessage,scripts,count) {
    const titles=new Map();
    const visited=new WeakSet();
    const queue=[firstMessage,scripts];
    let budget=96;
    function add(n,text) {
        const title=shortTitle(text);
        if(Number.isSafeInteger(n)&&n>=0&&n<=count&&title&&!titles.has(n)) titles.set(n,title);
    }
    while(queue.length&&budget-->0) {
        const source=queue.shift();
        if(source&&typeof source==='object') {
            if(visited.has(source)) continue;
            visited.add(source);
            for(const key of Object.keys(source).slice(0,96)) {
                const value=source[key];
                if(/^(?:alternate_)?(?:greeting|swipe)[_-]?titles$/i.test(key)) {
                    if(Array.isArray(value)) {
                        if(value.length!==count&&value.length!==count+1) continue;
                        const delta=value.length===count?1:0;
                        value.slice(0,count+1).forEach((text,n)=>{if(typeof text==='string') add(n+delta,text);});
                    } else if(value&&typeof value==='object') {
                        for(const [n,text] of Object.entries(value)) if(/^\d+$/.test(n)&&typeof text==='string') add(Number(n),text);
                    }
                }
                if(queue.length<96) queue.push(value);
            }
            continue;
        }
        if(typeof source!=='string') continue;
        const content=source.slice(0,textLimit).replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi,'');
        const base=Number(content.match(/\bdata-index-base\s*=\s*["']?([01])\b/i)?.[1]||0);
        const element=/<(button|a|li|option|label|div|span)\b([^<>]*)>/gi;
        for(const match of content.matchAll(element)) {
            const attrs=match[2];
            const call=attrs.match(/\b(setSwipeId|switchGreeting)\s*\(\s*(\d+)\s*\)/i);
            const slash=attrs.match(/\/swipes\s+(\d+)\b/i);
            const index=attrs.match(/\bdata-(?:swipe|index)\s*=\s*["']?(\d+)\b/i);
            if(!call&&!slash&&!index) continue;
            const tail=content.slice(match.index+match[0].length,match.index+match[0].length+500);
            const end=tail.toLowerCase().indexOf('</'+match[1].toLowerCase());
            if(end<0) continue;
            const label=tail.slice(0,end);
            if(call) add(Number(call[2]),label);
            else if(slash) add(Number(slash[1])-1,label);
            else add(Number(index[1])-base,label);
        }
        // Recognize static array/object literals only. Quoted values are text, never executable code.
        for(const match of content.matchAll(/\b(?:alternate_)?(?:greeting|swipe)[_-]?titles\s*[:=]\s*(\[[^\]]{0,8000}\]|\{[^}]{0,8000}\})/gi)) {
            const literal=match[1];
            const parsed=scalarJSON(literal);
            if(parsed&&typeof parsed==='object') {queue.push({greetingTitles:parsed});continue;}
            if(literal.startsWith('[')) {
                const entries=Array.from(literal.matchAll(/(["'])([^"'\r\n]*)\1/g),item=>item[2]);
                const stripped=literal.replace(/(["'])([^"'\r\n]*)\1/g,'');
                if(entries.length&&/^[\[\],\s]*$/.test(stripped)) queue.push({greetingTitles:entries});
            } else {
                const pairs=[];
                const cleanLiteral=literal.replace(/["']?\b(\d+)["']?\s*:\s*(["'])([^"'\r\n]*)\2/g,(_,n,q,text)=>{
                    pairs.push([Number(n),text]);
                    return '';
                });
                // A nonliteral expression does not provide an array index to guess from.
                if(/^[{},\s]*$/.test(cleanLiteral)) for(const [n,text] of pairs) add(n,text);
            }
        }
    }
    return titles;
}

export function installGreetings(scope,character,doc=document) {
    const selector='.alternate_greetings_list textarea,textarea.alternate_greeting_text';
    const excluded='#alternate_greetings_template,#alternate_greeting_template,#alternate_greeting_form_template,#chat';
    mountStyle(scope,`
[data-skiff-greeting] > summary {list-style:none;cursor:pointer}
[data-skiff-greeting] > summary::-webkit-details-marker {display:none}
[data-skiff-greeting] > summary > .title_restorable {display:flex;flex-wrap:nowrap;align-items:center;gap:4px}
[data-skiff-greeting] > summary .title_restorable > .flex-container {display:flex;flex:1 1 auto;min-width:0;align-items:center;gap:4px}
[data-skiff-greeting] > summary strong {white-space:nowrap;flex-shrink:0}
[data-skiff-greeting] > summary .menu_button,
[data-skiff-greeting] > summary .editor_maximize {flex-shrink:0}
[data-skiff-greeting] > summary .title_restorable .expander {flex:0 1 8px}
[data-skiff-greeting] > summary .greeting_index {white-space:nowrap}
[data-skiff-greeting-title] {opacity:.64;font-size:.83em;flex:0 1 auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;max-width:24ch}
[data-skiff-greeting-chevron] {display:inline-block;width:.43em;height:.43em;border:solid currentColor;border-width:0 1px 1px 0;transform:rotate(-45deg);margin:0 .45em 0 .1em;flex:none;transition:transform 120ms ease}
[data-skiff-greeting][open] [data-skiff-greeting-chevron] {transform:rotate(45deg)}
[data-skiff-greeting-inline] {display:inline-flex;align-items:center;gap:.25em;border:0;background:transparent;color:inherit;font:inherit;padding:0 .25em;cursor:pointer}
[data-skiff-greeting-inline][aria-expanded="true"] [data-skiff-greeting-chevron] {transform:rotate(45deg)}
textarea[data-skiff-greeting-hidden] {display:none!important}
@supports selector(details::details-content) {
  [data-skiff-greeting]::details-content {opacity:0;transition:opacity 140ms ease,content-visibility 140ms allow-discrete}
  [data-skiff-greeting][open]::details-content {opacity:1}
}
@media(prefers-reduced-motion:reduce){[data-skiff-greeting-chevron]{transition:none}}
`);
    const entries=new Map();
    let queued=false;
    function update() {
        queued=false;
        for(const [field,row] of entries) if(!field.isConnected||!row.title.isConnected) {
            row.stop();entries.delete(field);
        }
        if(!entries.size) return;
        const current=character();
        const card=current?.data||current||{};
        const max=Math.max(entries.size,Array.isArray(card.alternate_greetings)?card.alternate_greetings.length:0);
        const first=doc.getElementById('firstmessage_textarea')?.value||card.first_mes;
        const map=greetingTitleMap(first,card.extensions,max);
        for(const [field,row] of entries) {
            const index=Number(row.number?.textContent)||Number(field.closest('.alternate_greeting')?.dataset.index)+1||row.index;
            const short=map.get(index)||greetingLineTitle(field.value);
            const title=short?' · '+short:'';
            if(row.title.textContent!==title) row.title.textContent=title;
            if(row.title.hidden===!!title) row.title.hidden=!title;
        }
    }
    function request() {
        if(queued) return;
        queued=true;
        scope.frame(update);
    }
    watchAdded(scope,selector,field=>{
        if(entries.has(field)||field.closest(excluded)) return;
        const details=field.closest('details');
        const summary=details?.querySelector(':scope > summary');
        const number=(summary||field.closest('.alternate_greeting'))?.querySelector('.greeting_index');
        const title=doc.createElement('span');title.dataset.skiffGreetingTitle='';
        const chevron=doc.createElement('span');chevron.dataset.skiffGreetingChevron='';chevron.setAttribute('aria-hidden','true');
        const index=entries.size+1;
        let stop;
        if(summary) {
            const wasOpen=details.open;
            details.dataset.skiffGreeting='';
            if(field!==doc.activeElement) details.open=false;
            const titleNode=number?.closest('strong');
            if(titleNode) {titleNode.prepend(chevron);titleNode.after(title);}
            else {summary.prepend(chevron,title);}
            stop=()=>{details.removeAttribute('data-skiff-greeting');details.open=wasOpen;title.remove();chevron.remove();};
        } else {
            const trigger=doc.createElement('button');
            trigger.type='button';trigger.dataset.skiffGreetingInline='';
            trigger.append(chevron,doc.createTextNode(number?'':`额外问候语 #${index}`),title);
            function setFold(fold) {
                trigger.setAttribute('aria-expanded',String(!fold));
                field.toggleAttribute('data-skiff-greeting-hidden',fold);
            }
            trigger.onclick=()=>setFold(!field.hasAttribute('data-skiff-greeting-hidden'));
            setFold(field!==doc.activeElement);
            if(number) {
                trigger.setAttribute('aria-label','展开或收起额外问候语');
                number.before(trigger);
            } else field.before(trigger);
            stop=()=>{trigger.onclick=null;trigger.remove();field.removeAttribute('data-skiff-greeting-hidden');};
        }
        entries.set(field,{title,index,number,stop});
        request();
    });
    scope.listen(doc,'input',event=>{
        if(entries.has(event.target)||event.target.id==='firstmessage_textarea') request();
    });
    scope.observe(doc.body,records=>{
        if(records.some(r=>r.target.parentElement?.closest('.alternate_greetings_list')||
            r.target.matches?.('.alternate_greetings_list')||[...r.removedNodes].some(n=>
                n.nodeType===1&&(n.matches(selector+',.alternate_greetings_list,.alternate_greeting')||n.querySelector(selector))))) request();
    },{subtree:true,childList:true,characterData:true});
    scope.add(()=>{for(const row of entries.values()) row.stop();entries.clear();});
}
