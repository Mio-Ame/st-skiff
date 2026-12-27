import {paint,palettes} from './theme.js';
import {assign,organize,nativeTarget} from './ext-manager.js';
import {label,recipe,parseRecipe,serialize} from './settings.js';

const css=`
:host{display:block;min-width:0;width:100%;max-width:860px;margin:8px auto;container-type:inline-size}
*{box-sizing:border-box}
section{color:rgb(var(--ink));font:14px/1.55 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;
background:rgba(var(--base),.985);border:1px solid rgb(var(--line));border-radius:20px;
box-shadow:0 6px 22px rgba(var(--ink),.06);padding:14px;overflow-wrap:anywhere}
header,footer,nav,main,.row,.wrap,.toolbar{background:transparent}
header,footer,nav,.row,.toolbar{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
header{justify-content:space-between}
strong{font-size:17px;letter-spacing:.03em}
small,summary,b{color:rgb(var(--accent))}
small{display:block;font-size:12px;line-height:1.6}
summary{cursor:pointer;font-weight:600;padding:6px}
article{margin-top:10px;padding:12px;border-radius:15px;background:rgb(var(--card));border:1px solid rgb(var(--line))}
nav{margin-top:12px}
button,select,input,textarea{font:inherit;min-width:0;max-width:100%;color:inherit;background:rgb(var(--card));padding:6px 10px;
border:1px solid rgb(var(--line));border-radius:11px;min-height:36px;accent-color:rgb(var(--accent))}
button,select,input[type=color]{cursor:pointer}
button:hover,button:focus-visible,input:focus-visible{border-color:rgb(var(--accent));outline:1px solid rgb(var(--accent))}
button.primary{color:rgb(var(--on));background:rgb(var(--accent));border-color:transparent}
input[type=checkbox]{width:20px;height:20px;min-height:20px}
input[type=color]{width:46px;padding:3px}
textarea{width:100%;min-height:110px;resize:vertical}
.row{padding:9px 0;border-bottom:1px solid rgb(var(--line))}
.row:last-child{border:0}
.grow{flex:1 1 120px;min-width:0}
nav button{flex:1 0 auto}
footer{margin-top:10px;justify-content:space-between}
output{font-size:13px}
.badge{padding:3px 7px;border:1px solid rgb(var(--line));border-radius:8px;margin-top:5px}
@supports (backdrop-filter:blur(2px)){section{backdrop-filter:blur(6px)}}
@supports (-webkit-touch-callout:none){section{background:rgb(var(--base));backdrop-filter:none}}
@media (prefers-reduced-transparency:reduce){section{background:rgb(var(--base));backdrop-filter:none}}
@media (pointer:coarse){select,input,textarea{font-size:16px}button{min-height:40px}}
@media(max-height:500px){section{padding:7px}article{margin-top:5px;padding:7px}main{max-height:52vh;overflow:auto;overscroll-behavior:contain}}
@media(min-width:600px) and (max-width:1024px){section{padding:12px}}
@media(min-width:1280px){section{font-size:15px;padding:18px}}
@container(max-width:430px){section{padding:9px}article{padding:8px}nav{gap:4px}nav button{padding:6px}}
@container(max-width:375px){.row .grow{flex-basis:100%}nav button{flex-basis:30%}button,select{padding:5px}}
`;
function tag(parent,name,text='',cls='') {
    const n=document.createElement(name);
    n.textContent=text;
    n.className=cls;
    parent.append(n);
    return n;
}
const row=p=>tag(p,'div','','row');
const card=(p,title)=>{const c=tag(p,'article');tag(c,'b',title);return c;};
function button(p,name,action,primary=false) {
    const b=tag(p,'button',name,primary?'primary':'');
    b.type='button';
    b.onclick=action;
    return b;
}
function input(p,placeholder,value='') {
    const i=tag(p,'input','','grow');
    i.placeholder=placeholder;
    i.setAttribute('aria-label',placeholder);
    i.value=value;
    return i;
}
function choice(p,name,options,current,change) {
    const s=tag(p,'select');
    s.setAttribute('aria-label',name);
    for(const [value,title] of Object.entries(options)) tag(s,'option',title).value=value;
    s.value=current;
    s.onchange=()=>change(s.value);
    return s;
}
function switcher(p,state,k,name,desc,options) {
    const r=row(p), info=tag(r,'div',name,'grow');
    tag(info,'small',desc);
    const hints=state.env.hints[k];
    if(hints) tag(info,'small','已检测到宿主/插件支持或相关能力 · '+hints.join('、')+'。建议保持关闭以避让。','badge');
    if(options) choice(r,name,options,state.p[k],v=>state.set(k,v));
    else {
        const i=tag(r,'input');
        i.type='checkbox';
        i.checked=state.p[k];
        i.setAttribute('aria-label',name);
        i.onchange=()=>state.set(k,i.checked);
    }
}
function health(main,s) {
    const {host,version,tier,plugins}=s.env;
    const env=card(main,'宿主 · '+host+' '+version+(host==='TT'?'  /  '+tier:''));
    tag(env,'div',plugins.map(e=>e.name+'（'+e.status+'）').join(' · ')||'暂未发现相关扩展');
    tag(env,'small','按安装标识与界面特征判断，无法确定插件内各项开关。');
    const c=card(main,'性能体检');
    tag(c,'small','仅这次扫描页面，节点很多时可能短暂停顿。');
    button(c,'开始体检',s.scan,true);
    button(c,'复制脱敏报告',s.copy);
    if(s.stats) {
        const a=s.stats;
        tag(c,'div',a.score+'风险 · '+a.nodes+' 节点 · '+a.filters+' 背景滤镜 · '+a.heavy+' 重模糊 · '+a.largeText+' 超长文本框 · '+a.images+' 超大原图');
        if(a.heavy) button(c,'限制重模糊',()=>s.set('blurGuard','cap'));
        if(a.largeText) button(c,'折叠其他开场',()=>s.set('altGreetingsGuard',true));
        if(a.nodes>6000) button(c,'减少动效',()=>s.set('reduceMotion',true));
        if(a.images) tag(c,'small','建议缩小原图后再导入。');
    }
    const log=card(main,'闪退黑匣子');
    switcher(log,s,'box','记录会话','最多 30 条，仅保留事件类别、时间与计数。');
    switcher(log,s,'spikes','记录 DOM 突增','需开启会话记录。单批新增 ≥ 500 个节点。');
}
function guards(main,s) {
    const c=card(main,'渲染与触控');
    switcher(c,s,'blurGuard','重模糊降级','处理浮层中超过 12px 的背景模糊，排除 WBO 与时匣。',{off:'关闭',cap:'限制至 10px',disable:'禁用重模糊'});
    switcher(c,s,'iosTileWake','瓦片唤醒','大遮罩关闭后短暂提示聊天层重新合成，适合 iOS 白块。');
    switcher(c,s,'altGreetingsGuard','折叠其他开场','逐条展开，限制列表滚动传递，不改内容。');
    switcher(c,s,'preventZoom','防输入放大','触屏聚焦小字号输入框时调整至 16px。');
    switcher(c,s,'reduceMotion','低功耗动效','缩短按钮、抽屉图标和提示的动画。');
}
const priority={normal:'常规',first:'优先检查',skip:'跳过检查'};
function manager(main,s,native) {
    const p=s.p;
    const c=card(main,'扩展管理');
    if(!native) {
        switcher(c,s,'groupsOn','分组与折叠','在管理扩展窗口附加独立分组视图。');
        switcher(c,s,'checks','选择性检查','只查询版本，不会自动安装。');
    }
    if(!p.groupsOn&&!p.checks) return;
    if(p.checks) {
        tag(c,'small','仅作用于下方操作，跳过优先于其他标记。宿主的全部检查不变。接口不可用时请在原生面板手动检查。');
        const r=row(c);
        button(r,'仅检查优先组',()=>s.check(true),true);
        button(r,'跳过忽略组检查',()=>s.check(false));
        if(s.busy) button(r,'停止',s.cancel);
    }
    if(p.groupsOn) {
        const add=row(c),field=input(add,'新分组名称');
        button(add,'创建',()=>{
            const name=label(field.value);
            if(!name||p.groups.some(g=>g.name===name)||p.groups.length>=64) return s.tell('名称无效、重复或已达 64 组');
            p.groups.push({name,policy:'normal',folded:false});
            s.save();
        });
    }
    const search=input(c,'搜索扩展或分组',s.query);
    const area=tag(c,'div');
    search.oninput=()=>{s.query=search.value;draw();};
    function draw() {
        area.replaceChildren();
        if(!s.list.size) tag(area,'small','请打开宿主的管理扩展窗口以识别第三方扩展。');
        const view=s.view();
        const choices=Object.fromEntries([['','未分组'],...view.groups.map(g=>[g.name,g.name])]);
        organize(s.list.keys(),view,s.query).forEach(({name,items,folded,policy},i)=>{
            const g=p.groups[i];
            const bar=row(area);
            const title=(name||'未分组')+' · '+items.length;
            if(name) {
                button(bar,(folded?'▸ ':'▾ ')+title,()=>{g.folded=!folded;s.save();});
                if(p.checks) choice(bar,'组检查策略',priority,policy,v=>{g.policy=v;s.save();});
                for(const d of [-1,1]) if(p.groups[i+d])
                    button(bar,d===1?'下移':'上移',()=>{p.groups.splice(i+d,0,...p.groups.splice(i,1));s.save();});
                button(bar,'解散',()=>{
                    p.groups.splice(i,1);
                    for(const e of p.entries) if(e.group===name) e.group='';
                    s.save();
                });
            } else tag(bar,'b',title);
            if(!folded||s.query) for(const {id,policy,effective} of items) {
                const r=row(area),title=tag(r,'div',id,'grow');
                if(s.results.get(id)?.includes('原生面板')) {
                    const native=nativeTarget(id);
                    if(native) {
                        const action=native.querySelector('.btn_update');
                        if(action) button(r,'打开原生更新操作',()=>action.click());
                        button(r,'定位原生操作',()=>{
                        native.scrollIntoView({block:'center',behavior:'instant'});
                        const control=native.querySelector('.btn_update,button,input');
                        control?.focus({preventScroll:true});
                        s.tell('已定位 '+id+'，请在原生面板检查或确认更新。');
                    });
                    }
                }
                tag(title,'small',[p.checks?priority[effective]:'',s.results.get(id)].filter(Boolean).join(' · '));
                function update(patch){assign(p,id,patch);s.save();}
                if(p.groupsOn) choice(r,id+' 分组',choices,name,v=>update({group:v}));
                if(p.checks) choice(r,id+' 检查策略',priority,policy,v=>update({policy:v}));
            }
        });
    }
    draw();
}
const modes={normal:'正常显示',3:'每 3 天',7:'每 7 天',30:'每 30 天',inbox:'仅收件箱',mute:'完全静音'};
function notices(main,s) {
    const c=card(main,'通知策略');
    switcher(c,s,'notices','更新提示频控','仅匹配已识别扩展的明确更新提示。关键词按顺序首次命中生效。');
    const rules=s.p.rules;
    rules.forEach((rule,i)=>{
        const r=row(c);
        tag(r,'span',rule.keyword,'grow');
        choice(r,'策略',modes,rule.policy,v=>{rule.policy=v;s.save();});
        button(r,'移除',()=>{rules.splice(i,1);s.save();});
    });
    const r=row(c),key=input(r,'扩展名或关键词');
    button(r,'添加规则',()=>{
        const keyword=label(key.value);
        if(!keyword||rules.length>=128||rules.some(x=>x.keyword===keyword)) return s.tell('关键词无效、重复或已达上限');
        rules.push({keyword,policy:'normal'});
        s.save();
    });
    const box=card(main,'更新收件箱 · '+s.ledger.inbox.length);
    for(const item of s.ledger.inbox.slice().reverse()) {
        const r=row(box);
        tag(r,'span',item.id+' · '+new Date(item.at).toLocaleString(),'grow');
        button(r,'放行提示',()=>s.release(item.id));
    }
}
function settings(main,s) {
    const c=card(main,'外观');
    const bar=row(c);
    choice(bar,'明暗模式',{auto:'跟随酒馆',light:'浅色',dark:'深色'},s.p.mode,v=>s.set('mode',v));
    const color=input(bar,'自定义颜色');
    color.type='color';color.value=s.p.color;color.onchange=()=>s.set('color',color.value);
    const tones=row(c);
    for(const [name,value] of Object.entries(palettes)) button(tones,name,()=>s.set('color',value),s.p.color===value);
    const plans=card(main,'优化配方');
    tag(plans,'small','套用会重置功能开关，保留外观、分组与规则。部分选项可能与宿主重叠，请在护航页核对。');
    const r=row(plans);
    for(const [key,name] of Object.entries({'diag-only':'仅诊断与管理',balanced:'日常轻护','ios-low-mem':'低内存 iOS'}))
        button(r,name,()=>{Object.assign(s.p,recipe(key));s.save();});
    const field=tag(plans,'textarea');
    field.placeholder='在这里粘贴 JSON。导入将替换当前配方、分组与规则。';
    button(plans,'导出 JSON',()=>{field.value=serialize(s.p);field.select();});
    button(plans,'导入并替换',()=>{
        try {s.p=parseRecipe(field.value);s.save();} catch {s.tell('配方格式或版本不正确');}
    });
}
export function panel(host,s,native=false) {
    const root=host.shadowRoot||host.attachShadow({mode:'open'});
    const open=root.querySelector('details')?.open??false;
    root.replaceChildren();
    tag(root,'style',css);
    paint(root,s.p);
    const shell=tag(root,'section');
    const details=tag(shell,'details');
    details.open=open;
    tag(details,'summary',native?'轻舟 · 分组与检查':'轻舟   /   TauriTavern Guard    ·    0.1.0'+(s.crash.length?'   ⚠ 疑似闪退':''));
    if(!native&&s.crash.length) {
        const c=card(details,'检测到上次疑似闪退');
        tag(c,'small','最后记录前 15 秒 · '+s.crash.map(e=>e.type+(e.value?' '+e.value:'')).join(' / '));
        button(c,'复制脱敏诊断 JSON',s.copy);
    }
    if(native) manager(details,s,true);
    else {
        const nav=tag(details,'nav');
        const pages={体检:health,护航:guards,扩展:manager,通知:notices,配方:settings};
        for(const title of Object.keys(pages)) button(nav,title,()=>{s.page=title;s.draw();},s.page===title);
        pages[s.page](tag(details,'main'),s);
    }
    const footer=tag(details,'footer');
    tag(footer,'output',s.message,'grow');
    if(!native) button(footer,'关闭轻舟 · 安全模式',s.stop);
}
