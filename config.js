// QMS PKPJ V32 – URL Worker sahaja. Logik kritikal tidak akan jatuh balik ke GAS.
window.QMS_LEGACY_API = "https://script.google.com/macros/s/AKfycbwhxYpOknphZlhsKywe7BIkJGdARWIjNgJic94cW8zd9G43Zo5evPNsMTgrUuZtEzAU-A/exec";
window.API = "https://qms-pkpj-v32.GANTI-SUBDOMAIN.workers.dev"; // Tukar URL sebenar Worker di sini sahaja.
window.QMS_READY = /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/?$/i.test(window.API) && !/GANTI-SUBDOMAIN/i.test(window.API);
window.QMS_FIREBASE = {
  apiKey: "AIzaSyCMqr7syMBgtAwA6PxZL8-vme5VErNuNxY",
  authDomain: "qms-pkpj.firebaseapp.com",
  projectId: "qms-pkpj",
  storageBucket: "qms-pkpj.firebasestorage.app",
  messagingSenderId: "100239842404",
  appId: "1:100239842404:web:92df91434421a29b9f1371",
  measurementId: "G-4XBDXQPJ3D"
};
// SDK dimuat hanya oleh TV dan pemohon bertiket. Tiada Analytics / akaun awam.
window.QMS31 = (() => {
  let sdk;
  const enabled = true; // Fallback bacaan kekal kepada Worker, bukan GAS.
  function load(){
    if(!sdk)sdk=Promise.all([
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js")
    ]).then(([a,f])=>({f,db:f.getFirestore(a.initializeApp(window.QMS_FIREBASE))})).catch(e=>{sdk=null;throw e});
    return sdk;
  }
  function watch(path,onData,onDown){
    let stopped=false,unsub;
    if(!enabled||!window.QMS_READY){onDown?.();return ()=>{};}
    load().then(({f,db})=>{
      if(stopped)return;
      unsub=f.onSnapshot(f.doc(db,...path),{includeMetadataChanges:true},snap=>{
        if(stopped)return;
        // Cache/offline tidak boleh dianggap status semasa.
        if(snap.metadata.fromCache||!snap.exists()){onDown?.();return;}
        try{const raw=snap.data(),payload=JSON.parse(raw.payload);
          if(!raw.date||!Number.isFinite(raw.time)||!Number.isFinite(raw.seq)||!payload)throw Error("Mirror invalid");
          onData({...raw,payload});
        }catch(e){onDown?.();}
      },()=>{if(!stopped)onDown?.();});
    }).catch(()=>{if(!stopped)onDown?.();});
    return ()=>{stopped=true;unsub?.();};
  }
  async function hash(x){const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(x));return [...new Uint8Array(raw)].map(b=>b.toString(16).padStart(2,"0")).join("");}
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  // Ulang semula dengan request/id yang sama. Jangan auto retry login/save
  // yang tidak mempunyai idempotency. Scan bersifat pengesahan sahaja. Tidak mengulang ralat validation.
  const retryable=p=>(["issue","next","manual","recall","done","absent","transfer","pause"].includes(p.op)&&!!p.request)||p.op==="scan"&&!!p.id&&!!p.qr;
  const transient=e=>! /daily|per day|harian|one day/i.test(String(e))&&/too many|quota|rate limit|service invoked too many|lock|try again later|timed out|time out|timeout|temporar|server busy|pelayan tidak tersedia|sambungan terganggu|networkerror|failed to fetch|load failed/i.test(String(e));
  async function post(p,onRetry){
    if(!window.QMS_READY)return {error:"Konfigurasi V32 belum lengkap. Tetapkan URL Cloudflare Worker dalam config.js."};
    const retry=retryable(p),max=retry?(p.op==="scan"?4:12):1;
    const deadline=Date.now()+(p.op==="scan"?15000:p.op==="issue"?120000:90000);
    const backoff=i=>Math.min(12000,800*2**Math.min(i,4))+Math.random()*1600;
    // Spread simultaneous applicant submissions, not staff calls.
    if(p.op==="issue")await sleep(30+Math.random()*200);
    for(let i=0;i<max;i++){
      try{
        const res=await fetch(window.API,{method:"POST",body:JSON.stringify(p),credentials:"omit",signal:AbortSignal.timeout(Math.max(1,Math.min(30000,deadline-Date.now())))});
        if(!res.ok){if([408,429,500,502,503,504].includes(res.status))throw Error("Pelayan tidak tersedia ("+res.status+")");return {error:"Pelayan menolak permintaan ("+res.status+"). Semak status."};}
        const x=await res.json();
        if(x.error&&retry&&transient(x.error)&&i<max-1&&Date.now()+2000<deadline){onRetry?.(i+1);await sleep(Math.min(backoff(i),Math.max(0,deadline-Date.now()-1000)));continue;}
        return x;
      }catch(e){
        if(!retry||i===max-1||Date.now()+2000>=deadline||!(e instanceof TypeError||e.name==="TimeoutError"||e.name==="AbortError"||e instanceof SyntaxError||transient(e.message)))throw e;
        onRetry?.(i+1);await sleep(Math.min(backoff(i),Math.max(0,deadline-Date.now()-1000)));
      }
    }
  }
  return {watch,hash,post,enabled};
})();
