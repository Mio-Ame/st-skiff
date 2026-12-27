export function bindModalViewport(scope,host,win) {
    const root=host.shadowRoot;
    const viewport=win.visualViewport;
    const fields='input,textarea,select';
    let layoutFrame=false;
    let focusFrame=false;
    let settling;
    function reveal(field) {
        if(field===root.activeElement && field.matches(fields)) {
            field.scrollIntoView({block:'center',behavior:'smooth'});
        }
    }
    function scheduleReveal(field) {
        if(!field?.matches(fields)) return;
        clearTimeout(settling);
        settling=setTimeout(()=>reveal(field),120);
    }
    function layout() {
        layoutFrame=false;
        const height=viewport?.height||win.innerHeight;
        host.style.setProperty('--skiff-viewport-top',(viewport?.offsetTop??0)+'px');
        host.style.setProperty('--skiff-viewport-height',height+'px');
        host.toggleAttribute('data-skiff-compact',height<=500);
    }
    function viewportChanged() {
        if(!layoutFrame) {
            layoutFrame=true;
            scope.frame(layout);
        }
        scheduleReveal(root.activeElement);
    }
    scope.listen(root,'focusin',event=>{
        if(!event.target.matches(fields)) return;
        if(!focusFrame) {
            focusFrame=true;
            scope.frame(()=>{
                focusFrame=false;
                reveal(root.activeElement);
            });
        }
        scheduleReveal(event.target);
    });
    if(viewport) {
        scope.listen(viewport,'resize',viewportChanged);
        scope.listen(viewport,'scroll',viewportChanged);
    } else scope.listen(win,'resize',viewportChanged);
    scope.add(()=>{
        clearTimeout(settling);
        host.style.removeProperty('--skiff-viewport-top');
        host.style.removeProperty('--skiff-viewport-height');
        host.removeAttribute('data-skiff-compact');
    });
    layout();
}
