import test from 'node:test';
import assert from 'node:assert/strict';
import {derive,contrast,palettes} from '../src/theme.js';
import {clean,serialize,parseRecipe,recipe,storage} from '../src/settings.js';
import {ring,previous,track} from '../src/blackbox.js';
import {detect,radius,formatReport} from '../src/diagnostics.js';
import {assign,targets,organize,checkVersions} from '../src/ext-manager.js';
import {decide,identify,sanitizeLedger} from '../src/update-notice-guard.js';
import {lifetime} from '../src/lifetime.js';
import {greetingLineTitle,greetingTitleMap} from '../src/greeting-titles.js';
import {builtinDrawerKind} from '../src/builtin-drawers.js';
import {actionableExtensions,createExtensionAdmin,createExtensionRequest,gitUrl,resolveExtensionRemote} from '../src/extension-admin.js';
import {matchUpdateFailure} from '../src/reinstall-prompt.js';
import {configSignals,backupConfig,cleanSelectedConfig,estimateEntryBytes,formatConfigBytes,scanConfig} from '../src/config-cleanup.js';

test('全色板与极端色对比度，色相通道次序一致',()=>{
    for(const hex of [...Object.values(palettes),'#000000','#ffffff','#ff0000','#ffff00','#00ffff','#0000ff','#00ff00','#ff00ff'])
        for(const dark of [true,false]) {
            const {accent,ink,base,card,on}=derive(hex,dark);
            for(const bg of [base,card]) for(const fg of [ink,accent]) assert.ok(contrast(bg,fg)>=4.5);
            assert.ok(contrast(on,accent)>=4.5);
            for(const c of [base,card,ink]) for(let i=0;i<3;i++)
                assert.ok((c[i]-c[0])*(accent[i]-accent[0])>=0);
        }
});
test('严格配方清洗与回环',()=>{
    const data=clean({box:'true',mode:'deep',blurGuard:true,color:'red',x:1,
        groups:[{name:'a'},{name:'a'},null,{}], entries:[{id:'ok',group:'b',policy:'bad'},{id:'<div>'}],
        rules:[{keyword:'test',policy:'3',excess:true},{keyword:'://'}]});
    assert.equal(data.box,false);
    assert.equal(data.blurGuard,'off');
    assert.equal(data.groups.length,1);
    assert.deepEqual(data.entries,[{id:'ok',group:'',policy:'normal'}]);
    assert.deepEqual(data.rules,[{keyword:'test',policy:'3'}]);
    assert.ok(!('x' in data));
    assert.deepEqual(parseRecipe(serialize(data)),data);
    for(const bad of ['[]','{}','null','{"schema":2}','?']) assert.throws(()=>parseRecipe(bad));
    assert.equal(recipe('ios-low-mem').blurGuard,'cap');
    assert.equal(recipe('diag-only').reduceMotion,false);
    assert.equal(recipe('balanced').reduceMotion,true);
});
test('TT 存储、设置和本地日志回退',async()=>{
    const local=new Map();
    const adapter={getItem:k=>local.get(k),setItem:(k,v)=>local.set(k,v)};
    const ctx={extensionSettings:{},saveSettingsDebounced(){}};
    let data;
    const store={tryGetJson:async()=>({found:true,value:data}),setJson:async x=>{data=x.value;}};
    const db=storage(store,ctx,adapter);
    await db.write('prefs',1);
    assert.equal(await db.read('prefs'),1);
    assert.deepEqual(ctx.extensionSettings,{});
    const fallback=storage(null,ctx,adapter);
    await fallback.write('prefs',2);
    await fallback.write('log',[3]);
    assert.equal(await fallback.read('prefs'),2);
    assert.deepEqual(await fallback.read('log'),[3]);
    assert.equal(local.size,1);
});
test('分组排序、搜索、优先与跳过冲突',()=>{
    const p=clean();
    p.groups[0].policy='first';p.groups[3].policy='skip';
    const ids=['a','b','c','d','e'];
    assign(p,'b',{group:'优先更新'});
    assign(p,'c',{group:'暂不更新',policy:'first'});
    assign(p,'d',{group:'优先更新',policy:'skip'});
    assign(p,'e',{policy:'first'});
    assert.deepEqual(targets(ids,p,true),['b','e']);
    assert.deepEqual(targets(ids,p,false),['b','e','a']);
    assert.equal(organize(ids,p,'更新')[0].items.length,2);
    assign(p,'b',{group:'日常常用'});
    assert.deepEqual(targets(ids,p,true),['e']);
});
test('检查仅请求目标的只读版本端点，可中断',async t=>{
    const controller=new AbortController(),results=[];
    t.mock.method(globalThis,'fetch',async(path,opt)=>{
        assert.equal(path,'/api/extensions/version');
        assert.deepEqual(JSON.parse(opt.body),{extensionName:'/x',global:true});
        return {ok:true,json:async()=>({isUpToDate:false})};
    });
    await checkVersions(['x','y'],new Map([['x',{type:'global'}]]),{getRequestHeaders:()=>({})},controller.signal,
        (id,r)=>{results.push([id,r]);controller.abort();});
    assert.deepEqual(results,[['x','可更新']]);
});
test('更新判定拒绝删除、保存错误和 TT 授权，并支持酒馆助手脚本更新',()=>{
    const names=['ABC','酒馆助手脚本'];
    for(const msg of ['确认删除 ABC 有新版本','保存失败 ABC 有新版本','授权 ABC 有新版本','ABC 有新版本，是否信任','ABC update available grant permission','XYZ 有新版本','删除脚本「测试」有新版本'])
        assert.equal(identify(msg,names),undefined);
    assert.equal(identify('插件 ABC 有新版本 v2.5.1',names),'ABC');
    assert.equal(identify('ABC update available',names),'ABC');
    assert.equal(identify('酒馆助手 脚本「状态栏」有新版本 v1.2.0',names),'酒馆助手脚本');
    assert.equal(identify('全局脚本「美化」有可用更新',names),'酒馆助手脚本');
    assert.equal(identify('酒馆助手 有新版本 v3.1.0',names),'酒馆助手脚本');
});
test('直接选择的扩展通知策略优先于旧关键词规则',()=>{
    const broader={keyword:'demo',policy:'mute'};
    const exact={keyword:'Demo Tool',policy:'normal'};
    assert.equal(decide('Demo Tool',[broader,exact],sanitizeLedger(null),1),'show');
    assert.equal(decide('Demo Extra',[broader,exact],sanitizeLedger(null),1),'mute');
});
for(const policy of ['3','7','30','mute','inbox','normal']) test('更新频率 '+policy,()=>{
    const ledger=sanitizeLedger(null);
    const run=now=>decide('ABC',[{keyword:'ab',policy}],ledger,now);
    assert.equal(run(1),policy==='mute'?'mute':policy==='inbox'?'inbox':'show');
    assert.equal(run(2),policy==='mute'?'mute':policy==='normal'?'show':'inbox');
    if(+policy) assert.equal(run(+policy*86400000+1),'show');
    if(policy==='mute') assert.equal(ledger.inbox.length,0);
});
test('宿主分代与同类优化插件避让，禁用状态优先且不包含无关插件',()=>{
    assert.equal(detect({}).tier,'ST');
    for(const [version,tier] of [['2.3','<2.4'],['2.4.1','2.4'],['2.5.1','≥2.5'],['2.10.0','≥2.5']])
        assert.equal(detect({__TAURITAVERN__:{version}}).tier,tier);
    const ids=['third-party/ST-BaiBai-Tools','cocktail','baibaitt','cocktail-plus','omnic-core-engine','st-mate','snapshot','wbo'];
    const env=detect({__TAURITAVERN__:{version:'2.5.1'}},ids,['st-mate']);
    assert.equal(env.plugins.length,6);
    assert.deepEqual(detect({},[],['st-mate']).plugins,[]);
    assert.ok(env.hints.preventZoom.includes('柏宝箱'));
    assert.ok(env.hints.iosTileWake.includes('鸡尾酒'));
    assert.ok(!env.hints.blurGuard.includes('砚台'));
    assert.ok(!env.plugins.some(p=>['wbo','snapshot'].includes(p.id)));
    assert.equal(radius('saturate(2) blur(22px)'),22);
});
test('AI 脱敏诊断报告包含区域分布、重模糊与长任务且无敏感内容',()=>{
    const report=formatReport({
        version:'0.1.0',
        environment:{host:'TT',version:'2.4.0',tier:'2.4',plugins:[],hints:{}},
        stats:{
            nodes:12578,filters:94,heavy:1,largeText:1,images:0,score:'🔴 高',
            detail:{
                scanMs:18,hiddenNodes:2400,willChange:6,animated:3,
                regions:[{label:'聊天消息区',target:'#chat',nodes:6400,pct:50.9}],
                filterHotspots:[{label:'扩展设置区 › .drawer',target:'.drawer',count:42,maxBlur:10}],
                topPanels:[{label:'扩展面板 › #sk-private',target:'#sk-private',nodes:200,pct:1.6}],
                heavyItems:[{label:'页面浮层/顶层 › .overlay',target:'div.overlay.sk-private',blurPx:25,visible:true,count:1}],
                largeTextItems:[{label:'其他开场白编辑区',target:'.alternate_greetings_list',chars:24000}],
                imageItems:[],
            },
        },
        events:[{type:'long',at:100,value:240},{type:'growth',at:200,value:620,url:'https://secret.example'}],
    });
    assert.ok(report.includes('页面元素分布'));
    assert.ok(report.includes('聊天消息区（#chat）：6400 个元素'));
    assert.ok(report.includes('页面浮层/顶层 › div.overlay × 1：blur(25px)'));
    assert.ok(report.includes('主线程卡顿（>100ms）：1 次，最长 240ms'));
    assert.ok(report.includes('其他开场白编辑区（.alternate_greetings_list）'));
    assert.ok(report.includes('单批最高 +620'));
    assert.ok(report.includes('扩展面板 › 元素：200 个元素'));
    assert.ok(!report.includes('sk-private'));
    assert.ok(!report.includes('secret.example'));
    assert.ok(report.includes('```json'));
});
test('日志只接受固定字段，环形上限与疑似闪退',()=>{
    const secret='聊天内容 sk-secret 人设 世界书 https://key';
    const events=ring(Array.from({length:500},(_,i)=>({type:'error',at:i*1000,kind:secret,stack:secret,url:secret})));
    assert.equal(events.length,30);
    assert.ok(Buffer.byteLength(JSON.stringify(events))<10000);
    assert.ok(!JSON.stringify(events).includes('secret'));
    assert.equal(previous(events).length,16);
    assert.deepEqual(previous([...events,{type:'exit',at:500000}]),[]);
    assert.equal(previous([{type:'start',at:1}]).length,1);
});
test('异常对象不落盘，退出后释放监听与定时器',()=>{
    globalThis.window=new EventTarget();
    globalThis.document=new EventTarget();
    const scope=lifetime(),saved=[];
    const read=track(scope,{write:(k,value)=>saved.push(value)},[],false);
    window.dispatchEvent(Object.assign(new Event('error'),{error:new TypeError('secret')}));
    window.dispatchEvent(Object.assign(new Event('unhandledrejection'),{reason:{name:'secret'}}));
    scope.stop();scope.stop();
    window.dispatchEvent(new Event('pageshow'));
    assert.deepEqual(read().map(r=>r.type),['start','error','rejection','exit']);
    assert.equal(saved.length,2);
    assert.ok(!JSON.stringify(saved).includes('secret'));
});
test('释放过程中一个模块报错不影响其他清理',()=>{
    const scope=lifetime(),seen=[];
    scope.add(()=>seen.push('one'));
    scope.add(()=>{throw Error();});
    scope.add(()=>seen.push('two'));
    scope.stop();
    scope.add(()=>seen.push('late'));
    assert.deepEqual(seen,['two','one','late']);
});
test('恶意日志、负数与大数仍有严格体积边界',()=>{
    const dirty=ring([{type:'unknown',at:1},{type:'start',at:-1},
        ...Array.from({length:30},()=>({type:'long',at:Number.MAX_SAFE_INTEGER,value:1e100}))]);
    assert.equal(dirty.length,30);
    assert.ok(Buffer.byteLength(JSON.stringify(dirty))<10000);
    assert.ok(dirty.every(e=>e.value<=9999999));
});


test('配置清理按 UTF-8 序列化估算 B、KB 和 MB',()=>{
    assert.equal(estimateEntryBytes('名',{值:'中文🧪'}),Buffer.byteLength('"名":{"值":"中文🧪"}'));
    assert.equal(formatConfigBytes(255),'255 B');
    assert.equal(formatConfigBytes(1536),'1.50 KB');
    assert.equal(formatConfigBytes(1024**2),'1.00 MB');
});

test('配置扫描保护内置及已安装扩展，仅返回元数据',()=>{
    const keys=['disabledExtensions','api','memory','regex','tts','translate','variables','vectors',
        'caption','expressions','gallery','quickReply','sd','chromadb','summarize','tauritavern-guard',
        'tauritavern-guard.prefs','api_key','regex_presets','note'];
    const settings=Object.fromEntries(keys.map(key=>[key,'secret-config-contents']));
    Object.assign(settings,{demoTools_settings:{private:'secret-config-contents'},'st-extra.cache':{},demoToolsConfig:{},
        orphanSmall:1,orphanLarge:'long'.repeat(100)});
    Object.defineProperty(settings,'unsafeGetter',{enumerable:true,get(){throw Error('不应读取访问器');}});
    const installed=['third-party/Demo-Tools','St-Extra'];
    const snapshot=scanConfig({extensionSettings:settings,saveSettingsDebounced(){}},installed);
    const {rows}=snapshot;
    assert.deepEqual(rows.slice(0,2).map(row=>row.key),['orphanLarge','orphanSmall']);
    for(const key of keys) assert.equal(rows.find(row=>row.key===key).kind,'core',key);
    assert.equal(rows.find(row=>row.key==='demoTools_settings').kind,'installed');
    assert.equal(rows.find(row=>row.key==='st-extra.cache').kind,'installed');
    assert.equal(rows.find(row=>row.key==='demoToolsConfig').kind,'installed');
    assert.deepEqual(rows.filter(row=>row.selectable).map(row=>row.key),['orphanLarge','orphanSmall']);
    assert.ok(!JSON.stringify(rows).includes('secret-config-contents'));
    assert.ok(scanConfig({extensionSettings:settings},installed).reason);
    assert.ok(scanConfig({extensionSettings:settings,saveSettingsDebounced(){}},null).reason);
    assert.ok(scanConfig({extensionSettings:Object.freeze({a:1}),saveSettingsDebounced(){}},installed).reason);
});

test('备份及清理只处理手动选择的键，且提交前重新验证保护状态',async()=>{
    const settings={orphanA:{private:1},orphanB:['keep'],disabledExtensions:[]};
    let saves=0;
    const ctx={extensionSettings:settings,saveSettingsDebounced(){saves++;assert.equal(this,ctx);}};
    assert.deepEqual(JSON.parse(backupConfig(ctx,[],['orphanA'],settings)),{orphanA:{private:1}});
    await assert.rejects(cleanSelectedConfig(ctx,['Orphan-A'],['orphanA'],settings),/受保护/);
    await assert.rejects(cleanSelectedConfig(ctx,[],['orphanA','disabledExtensions'],settings),/受保护/);
    await assert.rejects(cleanSelectedConfig(ctx,[],['orphanA'],{}),/重新扫描/);
    assert.equal(saves,0);
    const bytes=estimateEntryBytes('orphanA',settings.orphanA);
    assert.deepEqual(await cleanSelectedConfig(ctx,[],['orphanA','orphanA'],settings),{count:1,bytes});
    assert.deepEqual(settings,{orphanB:['keep'],disabledExtensions:[]});
    assert.equal(saves,1);
});

test('宿主保存失败时恢复已删除配置',async()=>{
    const settings={old:{a:true},preserved:'other'};
    const before=Object.getOwnPropertyDescriptor(settings,'old');
    await assert.rejects(cleanSelectedConfig({extensionSettings:settings,saveSettingsDebounced(){throw Error('private');}},
        [],['old'],settings),/保存请求失败/);
    assert.deepEqual(Object.getOwnPropertyDescriptor(settings,'old'),before);
    assert.equal(settings.preserved,'other');
});

test('开场白标题优先只读映射，支持显式首行并拒绝无意义正文',()=>{
    const markup=`<div><button onclick="setSwipeId(0)">初始</button><a data-index="2">雪夜</a>
        <a onclick="switchGreeting(3)">午夜</a><a href="/swipes 5">晨光</a></div>`;
    const scripts={scripts:[{code:`const greetingTitles = {5: '归途', 6: '重逢'};`}]};
    const mapped=greetingTitleMap(markup,scripts,6);
    assert.equal(mapped.get(0),'初始');
    assert.equal(mapped.get(2),'雪夜');
    assert.equal(mapped.get(3),'午夜');
    assert.equal(mapped.get(4),'晨光');
    assert.equal(mapped.get(5),'归途');
    assert.equal(greetingTitleMap('',{greetingTitles:['第一条','第二条']},2).get(1),'第一条');
    assert.equal(greetingTitleMap('<ul data-index-base="1"><li data-index="2">窗边</li></ul>',null,2).get(1),'窗边');
    assert.equal(greetingLineTitle('<style>body{color:red}</style>\n# 初见雪夜\n正文。'),'初见雪夜');
    assert.equal(greetingLineTitle('<script>setSwipeId(0)</script><summary>归途</summary>'),'归途');
    assert.equal(greetingLineTitle('【海风】他说……'),'海风');
    assert.equal(greetingLineTitle('这是一段普通叙述，不应被识别为作者设置的标题。'.repeat(2)),'');
    assert.equal(greetingLineTitle('<style>foo</style><script>bar</script>'),'');
});

test('内置扩展识别只允许宿主左栏已知 ID，排除第三方及冒名嵌套',()=>{
    const owner={id:'extensions_settings'};
    const el={id:'tts_container',parentElement:owner,matches:()=>false,querySelector:()=>null};
    assert.equal(builtinDrawerKind(el,owner),'tts');
    assert.equal(builtinDrawerKind({...el,id:'third-party-tts'},owner),'');
    assert.equal(builtinDrawerKind({...el,matches:()=>true},owner),'');
    assert.equal(builtinDrawerKind({...el,querySelector:()=>true},owner),'');
    const other={id:'extensions_settings2'};
    assert.equal(builtinDrawerKind({...el,parentElement:other},other),'');
});

test('配置检测保护酒馆助手的已安装别名和运行时前缀，未识别与已卸载分层',()=>{
    const settings={tavern_helper:{},TavernHelper:{},js_slash_runner:{},th_local:{},worldbook_organizer:{},
        'sillytavern-My_Display_Name':{},snapshot:{},folio:{},old_demo:{},unknown_key:{}};
    const host={getExtensionManifest:name=>name==='third-party/plugin-directory'?{display_name:'My Display Name'}:null};
    const win={TavernHelper:{},document:{querySelectorAll:()=>[],querySelector:()=>null}};
    const installed=configSignals(win,host,new Set(['third-party/JS-Slash-Runner','WBO','curio','ST-Folio','third-party/plugin-directory']));
    const rows=scanConfig({extensionSettings:settings,saveSettingsDebounced(){}},installed,['old-demo']).rows;
    for(const key of Object.keys(settings).slice(0,8)) assert.equal(rows.find(r=>r.key===key).kind,'installed',key);
    assert.deepEqual(rows.slice(0,2).map(r=>[r.key,r.kind]),[['old_demo','residual'],['unknown_key','unknown']]);
});

test('重装先解析版本、缓存、清单，缺失或无效地址时拒绝删除',async()=>{
    const row={name:'Test',global:true};
    const url='https://github.com/team/live.git';
    const cached={remoteUrl:'https://github.com/team/cache.git',branch:'stable'};
    const manifest={homePage:'https://github.com/team/manifest'};
    const failed=async()=>{throw Error('shallow failed');};
    assert.equal((await resolveExtensionRemote(row,{request:async()=>({remoteUrl:url,currentBranchName:'main'}),cached,manifest})).remoteUrl,url);
    assert.equal((await resolveExtensionRemote(row,{request:failed,cached,manifest})).remoteUrl,cached.remoteUrl);
    assert.equal((await resolveExtensionRemote(row,{request:failed,manifest:async()=>manifest})).remoteUrl,manifest.homePage);
    assert.equal((await resolveExtensionRemote(row,{request:failed})).remoteUrl,'');
    for(const invalid of ['javascript:alert(1)','file:///tmp/a','https://name:key@github.com/user/repo','https://github.com/user/repo/tree/main','https://github.com/user/repo?token=secret']) assert.equal(gitUrl(invalid),'');
    const scope=lifetime(),calls=[];
    const admin=createExtensionAdmin(scope,{request:async route=>{calls.push(route);throw Error();}});
    await assert.rejects(admin.reinstall('global:Test','not-a-url','main'),/有效的 Git/);
    assert.deepEqual(calls,[]);
    scope.stop();
});

test('批量删除串行且单项失败继续，重装失败后只重试安装',async()=>{
    const scope=lifetime(),calls=[];
    const names=new Set(['A','B','C','R','st-skiff','system-test']);
    let active=0,peak=0,first=true;
    const admin=createExtensionAdmin(scope,{request:async(route,body)=>{
        if(route==='discover') return [...names].map(name=>({name:'third-party/'+name,
            type:name==='system-test'?'system':name==='R'?'global':'local'}));
        calls.push([route,body]);
        active++;peak=Math.max(peak,active);
        await new Promise(resolve=>setTimeout(resolve,2));
        active--;
        if(route==='delete') {
            if(body.extensionName==='B') throw Error('失败');
            names.delete(body.extensionName);
        }
        if(route==='install'&&first) {first=false;throw Error('离线');}
        return true;
    }});
    await admin.deleteSelected(['local:A','local:B','local:st-skiff','local:C','local:system-test']);
    assert.deepEqual(calls.map(([,b])=>b.extensionName),['A','B','C']);
    assert.equal(peak,1);
    assert.equal(admin.pending,2);
    assert.equal(admin.results.get('local:B'),'失败');
    await assert.rejects(admin.reinstall('global:R','https://github.com/team/R.git','stable'),/离线/);
    assert.equal(admin.pending,3);
    assert.equal(admin.recovery.get('global:R').branch,'stable');
    await admin.retry('global:R');
    assert.deepEqual(calls.slice(-3),[
        ['delete',{extensionName:'R',global:true}],
        ['install',{url:'https://github.com/team/R.git',branch:'stable',global:true}],
        ['install',{url:'https://github.com/team/R.git',branch:'stable',global:true}],
    ]);
    assert.equal(admin.pending,3);
    assert.equal(admin.recovery.size,0);
    scope.stop();
});

test('失败提示必须精确匹配已装扩展，安全模式取消在途请求',async()=>{
    const rows=actionableExtensions([{name:'third-party/Repair',type:'local'},{name:'third-party/st-skiff',type:'global'}]);
    assert.equal(matchUpdateFailure('Repair','更新失败，删掉这个扩展再重装',rows)?.id,'local:Repair');
    assert.equal(matchUpdateFailure('Repair','更新成功',rows),null);
    assert.equal(matchUpdateFailure('unknown','Failed to update extension',rows),null);
    assert.equal(matchUpdateFailure('st-skiff','Failed to update extension',rows),null);
    const scope=lifetime();
    let signal;
    const request=createExtensionRequest(scope,()=>({}),(_url,opts)=>{signal=opts.signal;return new Promise(()=>{});},25);
    const running=request('version',{extensionName:'Repair'},true);
    scope.stop();
    assert.ok(signal.aborted);
    await assert.rejects(running,/已取消/);
});

test('扩展 API 超时、逻辑失败及安全模式后拒绝继续请求',async()=>{
    const scope=lifetime();
    const request=createExtensionRequest(scope,()=>({'Content-Type':'application/json'}),
        async()=>Response.json({ok:false}),30);
    await assert.rejects(request('delete',{extensionName:'A',global:false}),/未确认变更成功/);
    scope.stop();
    await assert.rejects(request('discover',undefined,true),/已取消/);
    const timed=lifetime();
    const timeout=createExtensionRequest(timed,()=>({}),()=>new Promise(()=>{}),5);
    await assert.rejects(timeout('version',{extensionName:'A'},true),/超时/);
    timed.stop();
});

test('缓存分支与作用域恢复，版本查询自动保存恢复地址且不写入配置正文',async()=>{
    const memory=new Map();
    const local={getItem:k=>memory.get(k),setItem:(k,v)=>memory.set(k,v)};
    const scope=lifetime();
    const admin=createExtensionAdmin(scope,{
        local,request:async route=>route==='discover'?[{name:'third-party/A',type:'global'}]:{
            remoteUrl:'https://github.com/team/A.git',currentBranchName:'release/test'},
    });
    await admin.refresh();
    await admin.readBranch('global:A');
    assert.equal(admin.cache.get('global:A').branch,'release/test');
    const second=createExtensionAdmin(lifetime(),{local,request:async()=>{}});
    assert.equal(second.cache.get('global:A').global,true);
    assert.equal(second.cache.get('global:A').remoteUrl,'https://github.com/team/A.git');
    scope.stop();
});
