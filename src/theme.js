export const palettes={'冰川雾蓝':'#4e6882','松针青':'#24766c','雨后藤':'#796294','赤陶棕':'#95533c'};
function hue(hex) {
    const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
    const max=Math.max(r,g,b), span=max-Math.min(r,g,b);
    if(!span) return 210;
    return ((max===r?(g-b)/span:max===g?2+(b-r)/span:4+(r-g)/span)*60+360)%360;
}
function rgb(h,s,l) {
    const a=s*Math.min(l,1-l);
    return [0,8,4].map(n=>{
        const k=(n+h/30)%12;
        return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))));
    });
}
export function luminance(c) {
    return c.reduce((sum,x,i)=>{
        const t=x/255;
        return sum+[.2126,.7152,.0722][i]*(t<=.04045?t/12.92:((t+.055)/1.055)**2.4);
    },0);
}
export function contrast(a,b) {
    const x=luminance(a)+.05,y=luminance(b)+.05;
    return Math.max(x,y)/Math.min(x,y);
}
export function derive(color,dark=false) {
    const h=hue(color), tint=(l,s=.32)=>rgb(h,s,l);
    const base=tint(dark?.08:.948,dark?.10:.14);
    const card=tint(dark?.13:.985,dark?.08:.06);
    const on=tint(dark?.04:1,dark?.08:0);
    let l=dark?.63:.42;
    let accent=tint(l,.51);
    while([base,card,on].some(c=>contrast(c,accent)<4.8)) {
        l+=dark?.01:-.01;
        accent=tint(l,.51);
    }
    return {base,card,on,accent,ink:tint(dark?.93:.15,dark?.06:.12),line:tint(dark?.26:.84,dark?.10:.12)};
}
export function paint(root,prefs) {
    const sample=getComputedStyle(root.host).color.match(/\d+/g)?.slice(0,3);
    const dark=prefs.mode==='auto' ? (sample?.length===3 ? luminance(sample)>.32 :
        matchMedia('(prefers-color-scheme: dark)').matches) : prefs.mode==='dark';
    for(const [key,value] of Object.entries(derive(prefs.color,dark)))
        root.host.style.setProperty('--'+key,value.join(','));
    root.host.style.colorScheme=dark?'dark':'light';
    root.host.setAttribute('data-theme',dark?'dark':'light');
}
